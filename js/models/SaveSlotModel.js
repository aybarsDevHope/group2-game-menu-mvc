/**
 * @file SaveSlotModel.js
 * @module models/SaveSlotModel
 * @description Manages 4 persistent save slots (CRUD), JSON export/import with
 * strict schema validation, demo seed initialization, and localStorage persistence.
 * Emits "saves:updated" via EventEmitter without any DOM dependency (Aybars).
 */

import {
  CorruptedSaveError,
  TOTAL_SAVE_SLOTS,
  ValidationError,
  validateDifficulty,
  validateHeroClass,
  validatePlayerName,
  validateSaveSchema,
  validateSlotId,
} from "./validators.js";
import {
  STORAGE_KEYS,
  cloneData,
  createSeedSaveSlots,
  resolveStorage,
} from "./seedData.js";

export class SaveSlotModel {
  /**
   * @param {import("../core/EventEmitter.js").EventEmitter} bus Shared Observer event bus.
   * @param {Storage|ReturnType<import("./seedData.js").createMemoryStorage>} [storage] Storage adapter.
   */
  constructor(bus, storage = resolveStorage()) {
    if (!bus || typeof bus.emit !== "function" || typeof bus.trace !== "function") {
      throw new TypeError("SaveSlotModel requires a valid EventEmitter instance.");
    }

    /** @type {import("../core/EventEmitter.js").EventEmitter} */
    this.bus = bus;

    /** @type {Storage|ReturnType<import("./seedData.js").createMemoryStorage>} */
    this.storage = storage;

    /** @private @type {Array<object|null>} */
    this._slots = this._hydrate();
  }

  /**
   * Load persisted save slots from storage or seed 2 sample saves on first launch.
   * @private
   * @returns {Array<object|null>}
   */
  _hydrate() {
    const raw = this.storage.getItem(STORAGE_KEYS.SAVE_SLOTS);
    if (!raw) {
      const seeded = createSeedSaveSlots();
      this._writeStorage(seeded);
      return seeded;
    }

    try {
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed) || parsed.length !== TOTAL_SAVE_SLOTS) {
        throw new CorruptedSaveError("Persisted slot container has invalid length.");
      }

      return parsed.map((entry, idx) => {
        if (entry === null) {
          return null;
        }
        const validated = validateSaveSchema(entry);
        if (validated.slotId !== idx + 1) {
          throw new CorruptedSaveError(
            `Slot index mismatch at position ${idx + 1}.`
          );
        }
        return validated;
      });
    } catch {
      const seeded = createSeedSaveSlots();
      this._writeStorage(seeded);
      return seeded;
    }
  }

  /**
   * Persist slots array to the configured storage adapter.
   * @private
   * @param {Array<object|null>} slots
   */
  _writeStorage(slots) {
    this.storage.setItem(STORAGE_KEYS.SAVE_SLOTS, JSON.stringify(slots));
  }

  /**
   * Persist current slots, record MVC trace, and emit "saves:updated".
   * @private
   * @param {string} traceMessage
   * @returns {Array<object|null>}
   */
  _commit(traceMessage) {
    this._writeStorage(this._slots);
    const snapshot = this.getAllSlots();
    this.bus.trace("MODEL", traceMessage);
    this.bus.emit("saves:updated", snapshot);
    return snapshot;
  }

  /**
   * Return an immutable deep-cloned 4-element array of all save slots (object or null).
   * @returns {Array<object|null>}
   */
  getAllSlots() {
    return cloneData(this._slots);
  }

  /**
   * Snapshot alias matching GameStateModel / SettingsModel naming convention.
   * @returns {Array<object|null>}
   */
  getSnapshot() {
    return this.getAllSlots();
  }

  /**
   * Return a cloned save record for a single slot, or null if empty.
   * @param {number} slotId Integer 1..4.
   * @returns {object|null}
   * @throws {ValidationError}
   */
  getSlot(slotId) {
    const validId = validateSlotId(slotId);
    const slot = this._slots[validId - 1];
    return slot ? cloneData(slot) : null;
  }

  /**
   * Return the most recently saved non-empty slot (used by "Continue"), or null if all empty.
   * @returns {object|null}
   */
  getLatest() {
    const populated = this._slots.filter((slot) => slot !== null);
    if (populated.length === 0) {
      return null;
    }

    populated.sort((a, b) => {
      const timeDiff = Date.parse(b.savedAt) - Date.parse(a.savedAt);
      return timeDiff !== 0 ? timeDiff : a.slotId - b.slotId;
    });

    return cloneData(populated[0]);
  }

  /**
   * Create or overwrite a save slot after validating all domain rules.
   * Leaves existing slots and storage untouched if validation fails.
   * @param {object} dto
   * @param {number} dto.slotId Target slot 1..4.
   * @param {string} dto.playerName Player name matching ^[a-zA-Z0-9_]{3,20}$.
   * @param {"Easy"|"Normal"|"Hard"} [dto.difficulty="Normal"]
   * @param {"Warrior"|"Mage"|"Rogue"} [dto.heroClass="Warrior"]
   * @param {number} [dto.level=1]
   * @param {number} [dto.playTimeMinutes=0]
   * @param {string} [dto.location="Starting Village"]
   * @returns {object} Cloned created save record.
   * @throws {ValidationError}
   */
  createSave(dto) {
    if (!dto || typeof dto !== "object" || Array.isArray(dto)) {
      throw new ValidationError("Save payload must be an object.", "save");
    }

    const slotId = validateSlotId(dto.slotId);
    const playerName = validatePlayerName(dto.playerName);
    const difficulty = validateDifficulty(dto.difficulty ?? "Normal");
    const heroClass = validateHeroClass(dto.heroClass ?? "Warrior");

    const level = dto.level === undefined ? 1 : dto.level;
    if (!Number.isInteger(level) || level < 1 || level > 999) {
      throw new ValidationError(
        "Level must be an integer between 1 and 999.",
        "level"
      );
    }

    const playTimeMinutes =
      dto.playTimeMinutes === undefined ? 0 : dto.playTimeMinutes;
    if (
      typeof playTimeMinutes !== "number" ||
      !Number.isFinite(playTimeMinutes) ||
      playTimeMinutes < 0
    ) {
      throw new ValidationError(
        "Play time must be a non-negative finite number.",
        "playTimeMinutes"
      );
    }

    const location =
      dto.location === undefined ? "Starting Village" : dto.location;
    if (
      typeof location !== "string" ||
      location.trim().length === 0 ||
      location.trim().length > 60
    ) {
      throw new ValidationError(
        "Location must be a non-empty string (max 60 chars).",
        "location"
      );
    }

    const record = {
      schemaVersion: 1,
      slotId,
      playerName,
      difficulty,
      heroClass,
      level,
      playTimeMinutes,
      location: location.trim(),
      savedAt: new Date().toISOString(),
    };

    this._slots[slotId - 1] = record;
    this._commit(
      `SaveSlotModel.createSave(): Slot ${slotId} -> "${playerName}" (${difficulty} ${heroClass})`
    );

    return cloneData(record);
  }

  /**
   * Update timestamp and optional progress fields of an existing populated slot (Quick Save).
   * @param {number} slotId Integer 1..4.
   * @param {{level?: number, playTimeMinutes?: number, location?: string}} [patch={}]
   * @returns {object} Cloned updated save record.
   * @throws {ValidationError|CorruptedSaveError}
   */
  quickSave(slotId, patch = {}) {
    const validId = validateSlotId(slotId);
    const existing = this._slots[validId - 1];
    if (!existing) {
      throw new CorruptedSaveError(
        `Slot ${validId} is empty and cannot be quick-saved.`,
        { slotId: validId }
      );
    }

    const candidate = {
      ...existing,
      level: patch.level ?? existing.level,
      location: patch.location ?? existing.location,
      playTimeMinutes:
        patch.playTimeMinutes !== undefined
          ? patch.playTimeMinutes
          : existing.playTimeMinutes + 1,
      savedAt: new Date().toISOString(),
    };

    const validated = validateSaveSchema(candidate);
    this._slots[validId - 1] = validated;
    this._commit(
      `SaveSlotModel.quickSave(): Updated Slot ${validId} ("${validated.playerName}")`
    );

    return cloneData(validated);
  }

  /**
   * Load and validate an existing populated save slot.
   * Throws CorruptedSaveError if the requested slot is empty or fails schema verification.
   * @param {number} slotId Integer 1..4.
   * @returns {object} Cloned save record.
   * @throws {ValidationError|CorruptedSaveError}
   */
  loadSlot(slotId) {
    const validId = validateSlotId(slotId);
    const slot = this._slots[validId - 1];

    if (!slot) {
      throw new CorruptedSaveError(
        `Slot ${validId} is empty and cannot be loaded.`,
        { slotId: validId }
      );
    }

    const validated = validateSaveSchema(slot);
    this.bus.trace(
      "MODEL",
      `SaveSlotModel.loadSlot(): Loaded Slot ${validId} ("${validated.playerName}")`
    );
    return cloneData(validated);
  }

  /**
   * Permanently delete a populated save slot from memory and localStorage.
   * @param {number} slotId Integer 1..4.
   * @returns {boolean} True when deleted.
   * @throws {ValidationError|CorruptedSaveError}
   */
  deleteSlot(slotId) {
    const validId = validateSlotId(slotId);
    if (!this._slots[validId - 1]) {
      throw new CorruptedSaveError(
        `Slot ${validId} is already empty and cannot be deleted.`,
        { slotId: validId }
      );
    }

    this._slots[validId - 1] = null;
    this._commit(`SaveSlotModel.deleteSlot(): Permanently deleted Slot ${validId}`);
    return true;
  }

  /**
   * Serialize a populated save slot into a formatted JSON string for export.
   * @param {number} slotId Integer 1..4.
   * @returns {string} Pretty-printed JSON string.
   * @throws {ValidationError|CorruptedSaveError}
   */
  exportSlot(slotId) {
    const validId = validateSlotId(slotId);
    const slot = this._slots[validId - 1];
    if (!slot) {
      throw new CorruptedSaveError(
        `Cannot export empty Slot ${validId}.`,
        { slotId: validId }
      );
    }

    const validated = validateSaveSchema(slot);
    this.bus.trace(
      "MODEL",
      `SaveSlotModel.exportSlot(): Exported Slot ${validId} as JSON`
    );
    return JSON.stringify(validated, null, 2);
  }

  /**
   * Parse and validate a raw JSON save payload and write it into its target slot.
   * Throws CorruptedSaveError on malformed JSON or invalid schema without affecting existing slots.
   * @param {string} rawJson Raw JSON text representing a save slot.
   * @param {number|null} [targetSlotId=null] Optional slot override (1..4).
   * @returns {object} Cloned imported save record.
   * @throws {CorruptedSaveError|ValidationError}
   */
  importJson(rawJson, targetSlotId = null) {
    if (typeof rawJson !== "string" || rawJson.trim().length === 0) {
      throw new CorruptedSaveError("Save JSON import input cannot be empty.");
    }

    let parsed;
    try {
      parsed = JSON.parse(rawJson);
    } catch (err) {
      throw new CorruptedSaveError("Malformed JSON in save import.", {
        cause: err.message,
      });
    }

    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new CorruptedSaveError("Imported save JSON must be an object.");
    }

    const candidate =
      targetSlotId !== null && targetSlotId !== undefined
        ? { ...parsed, slotId: validateSlotId(targetSlotId) }
        : parsed;

    const validated = validateSaveSchema(candidate);

    this._slots[validated.slotId - 1] = validated;
    this._commit(
      `SaveSlotModel.importJson(): Imported "${validated.playerName}" into Slot ${validated.slotId}`
    );

    return cloneData(validated);
  }

  /**
   * Restore all 4 save slots to initial demo seed data (2 populated, 2 empty).
   * @returns {Array<object|null>} Cloned seeded slots array.
   */
  resetToSeed() {
    this._slots = createSeedSaveSlots();
    return this._commit(
      "SaveSlotModel.resetToSeed(): Restored 2 demo sample saves"
    );
  }
}
