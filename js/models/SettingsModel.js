/**
 * @file SettingsModel.js
 * @module models/SettingsModel
 * @description Manages audio levels (0-100 + mute), graphics presets, and
 * unique keyboard keybindings with duplicate-key conflict prevention and
 * localStorage persistence. Emits "settings:updated" via EventEmitter (Aybars).
 */

import {
  AUDIO_CHANNELS,
  ValidationError,
  validateAudioChannel,
  validateGraphics,
  validateKeybind,
  validateVolume,
} from "./validators.js";
import {
  STORAGE_KEYS,
  cloneData,
  createDefaultSettings,
  resolveStorage,
} from "./seedData.js";

export class SettingsModel {
  /**
   * @param {import("../core/EventEmitter.js").EventEmitter} bus Shared Observer event bus.
   * @param {Storage|ReturnType<import("./seedData.js").createMemoryStorage>} [storage] Storage adapter.
   */
  constructor(bus, storage = resolveStorage()) {
    if (!bus || typeof bus.emit !== "function" || typeof bus.trace !== "function") {
      throw new TypeError("SettingsModel requires a valid EventEmitter instance.");
    }

    /** @type {import("../core/EventEmitter.js").EventEmitter} */
    this.bus = bus;

    /** @type {Storage|ReturnType<import("./seedData.js").createMemoryStorage>} */
    this.storage = storage;

    /** @private */
    this._settings = this._hydrate();
  }

  /**
   * Load persisted settings from storage or initialize defaults on first launch.
   * @private
   * @returns {object}
   */
  _hydrate() {
    const raw = this.storage.getItem(STORAGE_KEYS.SETTINGS);
    if (!raw) {
      const defaults = createDefaultSettings();
      this._writeStorage(defaults);
      return defaults;
    }

    try {
      const parsed = JSON.parse(raw);
      const defaults = createDefaultSettings();

      const audio = {};
      for (const ch of AUDIO_CHANNELS) {
        audio[ch] = validateVolume(parsed.audio?.[ch]);
      }
      audio.mute = Boolean(parsed.audio?.mute);

      const graphics = {
        ...defaults.graphics,
        ...validateGraphics(parsed.graphics),
      };

      const keybindings = {};
      const defaultActions = Object.keys(defaults.keybindings);
      for (const action of defaultActions) {
        const rawKey = parsed.keybindings?.[action];
        const normalized = validateKeybind(action, rawKey, {
          ...keybindings,
          [action]: "",
        });
        keybindings[action] = normalized;
      }

      return { audio, graphics, keybindings };
    } catch {
      const defaults = createDefaultSettings();
      this._writeStorage(defaults);
      return defaults;
    }
  }

  /**
   * Persist settings payload to the configured storage adapter.
   * @private
   * @param {object} settings
   */
  _writeStorage(settings) {
    this.storage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(settings));
  }

  /**
   * Persist current settings, log an MVC trace entry, and emit "settings:updated".
   * @private
   * @param {string} traceMessage
   * @returns {object}
   */
  _commit(traceMessage) {
    this._writeStorage(this._settings);
    const snapshot = this.getSnapshot();
    this.bus.trace("MODEL", traceMessage);
    this.bus.emit("settings:updated", snapshot);
    return snapshot;
  }

  /**
   * Return an immutable deep-cloned snapshot of the current settings.
   * @returns {{
   *   audio: {master: number, music: number, sfx: number, mute: boolean},
   *   graphics: {resolution: string, quality: string, fps: number},
   *   keybindings: Record<string, string>
   * }}
   */
  getSnapshot() {
    return cloneData(this._settings);
  }

  /**
   * Update a single audio channel volume (integer 0..100).
   * Throws RangeError if out of range without mutating state or writing storage.
   * @param {"master"|"music"|"sfx"} channel Audio channel name.
   * @param {number} value Integer volume between 0 and 100.
   * @returns {object} Updated settings snapshot.
   * @throws {ValidationError|RangeError}
   */
  updateAudio(channel, value) {
    const validChannel = validateAudioChannel(channel);
    const validVolume = validateVolume(value);

    this._settings.audio[validChannel] = validVolume;
    return this._commit(
      `SettingsModel.updateAudio(): ${validChannel} -> ${validVolume}%`
    );
  }

  /**
   * Toggle or explicitly set the global audio mute state.
   * @param {boolean} [explicitValue] Optional explicit mute boolean.
   * @returns {object} Updated settings snapshot.
   * @throws {ValidationError}
   */
  toggleMute(explicitValue) {
    if (explicitValue !== undefined && typeof explicitValue !== "boolean") {
      throw new ValidationError("Mute value must be a boolean.", "mute");
    }

    this._settings.audio.mute =
      explicitValue !== undefined ? explicitValue : !this._settings.audio.mute;

    return this._commit(
      `SettingsModel.toggleMute(): mute=${this._settings.audio.mute}`
    );
  }

  /**
   * Update one or more graphics settings (resolution, quality, fps).
   * @param {{resolution?: string, res?: string, quality?: string, fps?: number}} graphicsPatch
   * @returns {object} Updated settings snapshot.
   * @throws {ValidationError}
   */
  updateGraphics(graphicsPatch) {
    const validated = validateGraphics(graphicsPatch);
    this._settings.graphics = {
      ...this._settings.graphics,
      ...validated,
    };

    const summary = Object.entries(validated)
      .map(([k, v]) => `${k}=${v}`)
      .join(", ");

    return this._commit(`SettingsModel.updateGraphics(): ${summary}`);
  }

  /**
   * Reassign a keyboard key to an action after verifying uniqueness across all bindings.
   * Throws KeybindConflictError if the requested key is already assigned to another action,
   * preserving the previous key and leaving storage untouched.
   * @param {string} action Target action name (e.g. "Jump").
   * @param {string} newKey Candidate key (e.g. "F", "Space").
   * @returns {object} Updated settings snapshot.
   * @throws {ValidationError|import("./validators.js").KeybindConflictError}
   */
  rebindKey(action, newKey) {
    const normalizedKey = validateKeybind(
      action,
      newKey,
      this._settings.keybindings
    );

    this._settings.keybindings[action] = normalizedKey;

    this._writeStorage(this._settings);
    const snapshot = this.getSnapshot();
    this.bus.trace(
      "MODEL",
      `SettingsModel.rebindKey(): "${action}" -> [${normalizedKey}]`
    );
    this.bus.emit("settings:updated", snapshot);
    return snapshot;
  }

  /**
   * Restore all audio, graphics, and keybinding settings to default seed values.
   * @returns {object} Updated settings snapshot.
   */
  resetDefaults() {
    this._settings = createDefaultSettings();
    return this._commit("SettingsModel.resetDefaults(): Restored default settings");
  }

  /**
   * Convenience alias for resetDefaults() to support SettingsController.reset().
   * @returns {object} Updated settings snapshot.
   */
  reset() {
    return this.resetDefaults();
  }
}
