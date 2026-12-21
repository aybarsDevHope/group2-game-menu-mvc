/**
 * @file validators.js
 * @module models/validators
 * @description Centralized domain validation rules, constants, and custom error
 * classes for the Group 2 Game Menu System Model layer.
 * Strictly DOM-independent (Model layer — Aybars).
 */

export const SCREENS = Object.freeze({
  MAIN_MENU: "main-menu",
  NEW_GAME: "new-game",
  SAVE_LOAD: "save-load",
  SETTINGS: "settings",
  IN_GAME: "in-game",
});

export const VALID_SCREEN_LIST = Object.freeze(Object.values(SCREENS));
export const DIFFICULTIES = Object.freeze(["Easy", "Normal", "Hard"]);
export const HERO_CLASSES = Object.freeze(["Warrior", "Mage", "Rogue"]);
export const AUDIO_CHANNELS = Object.freeze(["master", "music", "sfx"]);
export const RESOLUTIONS = Object.freeze([
  "1280x720",
  "1920x1080",
  "2560x1440",
  "3840x2160",
]);
export const QUALITY_PRESETS = Object.freeze(["Low", "Medium", "High", "Ultra"]);
export const FPS_LIMITS = Object.freeze([30, 60, 120, 144]);
export const TOTAL_SAVE_SLOTS = 4;
export const PLAYER_NAME_REGEX = /^[a-zA-Z0-9_]{3,20}$/;

const CANONICAL_KEY_MAP = Object.freeze({
  " ": "Space",
  space: "Space",
  spacebar: "Space",
  esc: "Escape",
  escape: "Escape",
  shift: "Shift",
  ctrl: "Control",
  control: "Control",
  alt: "Alt",
  tab: "Tab",
  enter: "Enter",
  return: "Enter",
  backspace: "Backspace",
  arrowup: "ArrowUp",
  arrowdown: "ArrowDown",
  arrowleft: "ArrowLeft",
  arrowright: "ArrowRight",
});

/**
 * Thrown when user-provided form inputs or state transitions violate domain rules.
 */
export class ValidationError extends Error {
  /**
   * @param {string} message Human-readable error explanation.
   * @param {string|null} [field=null] Related input field identifier for UI highlighting.
   */
  constructor(message, field = null) {
    super(message);
    this.name = "ValidationError";
    this.field = field;
  }
}

/**
 * Thrown when attempting to bind a keyboard key already assigned to another action.
 */
export class KeybindConflictError extends Error {
  /**
   * @param {string} message Human-readable conflict explanation.
   * @param {object} [context]
   * @param {string|null} [context.action=null] Action requested for rebinding.
   * @param {string|null} [context.key=null] Normalized key causing the conflict.
   * @param {string|null} [context.conflictingAction=null] Existing action that owns the key.
   */
  constructor(
    message,
    { action = null, key = null, conflictingAction = null } = {}
  ) {
    super(message);
    this.name = "KeybindConflictError";
    this.action = action;
    this.key = key;
    this.conflictingAction = conflictingAction;
  }
}

/**
 * Thrown when save slot data is missing, malformed JSON, or fails schema verification.
 */
export class CorruptedSaveError extends Error {
  /**
   * @param {string} message Human-readable error explanation.
   * @param {*} [details=null] Optional diagnostic detail.
   */
  constructor(message, details = null) {
    super(message);
    this.name = "CorruptedSaveError";
    this.details = details;
  }
}

/**
 * Check whether a value is a plain non-null object (not an array).
 * @param {*} value
 * @returns {boolean}
 */
function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/**
 * Validate a player profile name against ^[a-zA-Z0-9_]{3,20}$.
 * @param {string} name Candidate player name.
 * @returns {string} Validated player name.
 * @throws {ValidationError}
 */
export function validatePlayerName(name) {
  if (typeof name !== "string" || name.trim().length === 0) {
    throw new ValidationError("Player name cannot be empty.", "playerName");
  }
  if (name.length < 3 || name.length > 20) {
    throw new ValidationError(
      "Player name must be between 3 and 20 characters.",
      "playerName"
    );
  }
  if (!PLAYER_NAME_REGEX.test(name)) {
    throw new ValidationError(
      "Player name may only contain letters, numbers, and underscores (_).",
      "playerName"
    );
  }
  return name;
}

/**
 * Validate an audio channel identifier.
 * @param {string} channel Audio channel ("master" | "music" | "sfx").
 * @returns {string}
 * @throws {ValidationError}
 */
export function validateAudioChannel(channel) {
  if (typeof channel !== "string" || !AUDIO_CHANNELS.includes(channel)) {
    throw new ValidationError(
      `Invalid audio channel "${channel}". Expected one of: ${AUDIO_CHANNELS.join(", ")}.`,
      "audioChannel"
    );
  }
  return channel;
}

/**
 * Validate an audio volume level (integer in [0, 100]).
 * Throws standard RangeError on out-of-range or invalid numeric values.
 * @param {number} value Candidate volume value.
 * @returns {number}
 * @throws {RangeError}
 */
export function validateVolume(value) {
  if (typeof value !== "number" || !Number.isFinite(value) || !Number.isInteger(value)) {
    throw new RangeError("Volume must be an integer between 0 and 100.");
  }
  if (value < 0 || value > 100) {
    throw new RangeError(
      `Volume (${value}) is out of range. Allowed range is 0 to 100.`
    );
  }
  return value;
}

/**
 * Normalize a keyboard key string into canonical representation.
 * @param {string} rawKey Raw key string (e.g. "w", " ", "space", "ArrowUp").
 * @returns {string}
 * @throws {ValidationError}
 */
export function normalizeKey(rawKey) {
  if (typeof rawKey !== "string") {
    throw new ValidationError("Key binding must be a non-empty string.", "keybindings");
  }

  if (rawKey === " ") {
    return "Space";
  }

  const trimmed = rawKey.trim();
  if (trimmed.length === 0 || trimmed.length > 20) {
    throw new ValidationError(
      "Key binding must be between 1 and 20 characters.",
      "keybindings"
    );
  }

  const lower = trimmed.toLowerCase();
  if (Object.prototype.hasOwnProperty.call(CANONICAL_KEY_MAP, lower)) {
    return CANONICAL_KEY_MAP[lower];
  }

  if (trimmed.length === 1) {
    return trimmed.toUpperCase();
  }

  return trimmed;
}

/**
 * Validate a key rebind request and check for conflicts against existing bindings.
 * @param {string} action Target action name (e.g. "Jump").
 * @param {string} rawKey Candidate key (e.g. "W", "Space").
 * @param {Record<string, string>|null} [currentKeybindings=null] Existing action-to-key map.
 * @returns {string} Normalized key ready to assign.
 * @throws {ValidationError|KeybindConflictError}
 */
export function validateKeybind(action, rawKey, currentKeybindings = null) {
  if (typeof action !== "string" || action.trim().length === 0) {
    throw new ValidationError("Keybind action name cannot be empty.", "keybindings");
  }

  if (
    currentKeybindings !== null &&
    (!isPlainObject(currentKeybindings) ||
      !Object.prototype.hasOwnProperty.call(currentKeybindings, action))
  ) {
    throw new ValidationError(`Unknown keybind action "${action}".`, "keybindings");
  }

  const normalized = normalizeKey(rawKey);

  if (isPlainObject(currentKeybindings)) {
    const normalizedLower = normalized.toLowerCase();
    for (const [existingAction, assignedKey] of Object.entries(currentKeybindings)) {
      if (existingAction === action) {
        continue;
      }
      if (
        typeof assignedKey === "string" &&
        normalizeKey(assignedKey).toLowerCase() === normalizedLower
      ) {
        throw new KeybindConflictError(
          `Key [${normalized}] is already assigned to "${existingAction}".`,
          {
            action,
            key: normalized,
            conflictingAction: existingAction,
          }
        );
      }
    }
  }

  return normalized;
}

/**
 * Validate a partial or full graphics settings update object.
 * Supports "resolution" (or alias "res"), "quality", and "fps".
 * @param {object} patch Candidate graphics update object.
 * @returns {{resolution?: string, quality?: string, fps?: number}}
 * @throws {ValidationError}
 */
export function validateGraphics(patch) {
  if (!isPlainObject(patch)) {
    throw new ValidationError("Graphics settings must be an object.", "graphics");
  }

  const validated = {};
  const resolution = patch.resolution ?? patch.res;

  if (resolution !== undefined) {
    if (typeof resolution !== "string" || !RESOLUTIONS.includes(resolution)) {
      throw new ValidationError(
        `Invalid resolution "${resolution}". Allowed: ${RESOLUTIONS.join(", ")}.`,
        "resolution"
      );
    }
    validated.resolution = resolution;
  }

  if (patch.quality !== undefined) {
    if (typeof patch.quality !== "string" || !QUALITY_PRESETS.includes(patch.quality)) {
      throw new ValidationError(
        `Invalid graphics quality "${patch.quality}". Allowed: ${QUALITY_PRESETS.join(", ")}.`,
        "quality"
      );
    }
    validated.quality = patch.quality;
  }

  if (patch.fps !== undefined) {
    if (typeof patch.fps !== "number" || !FPS_LIMITS.includes(patch.fps)) {
      throw new ValidationError(
        `Invalid FPS limit "${patch.fps}". Allowed: ${FPS_LIMITS.join(", ")}.`,
        "fps"
      );
    }
    validated.fps = patch.fps;
  }

  if (Object.keys(validated).length === 0) {
    throw new ValidationError(
      "Graphics update must include at least one of: resolution, quality, fps.",
      "graphics"
    );
  }

  return validated;
}

/**
 * Validate a target screen name against the 5 defined screens.
 * @param {string} screenName
 * @returns {string}
 * @throws {ValidationError}
 */
export function validateScreen(screenName) {
  if (typeof screenName !== "string" || !VALID_SCREEN_LIST.includes(screenName)) {
    throw new ValidationError(
      `Invalid screen "${screenName}". Allowed screens: ${VALID_SCREEN_LIST.join(", ")}.`,
      "activeScreen"
    );
  }
  return screenName;
}

/**
 * Validate a save slot ID (integer 1..4).
 * @param {number} slotId
 * @returns {number}
 * @throws {ValidationError}
 */
export function validateSlotId(slotId) {
  if (!Number.isInteger(slotId) || slotId < 1 || slotId > TOTAL_SAVE_SLOTS) {
    throw new ValidationError(
      `Invalid save slot ID "${slotId}". Must be an integer between 1 and ${TOTAL_SAVE_SLOTS}.`,
      "slotId"
    );
  }
  return slotId;
}

/**
 * Validate game difficulty preset.
 * @param {string} difficulty
 * @returns {string}
 * @throws {ValidationError}
 */
export function validateDifficulty(difficulty) {
  if (typeof difficulty !== "string" || !DIFFICULTIES.includes(difficulty)) {
    throw new ValidationError(
      `Invalid difficulty "${difficulty}". Allowed: ${DIFFICULTIES.join(", ")}.`,
      "difficulty"
    );
  }
  return difficulty;
}

/**
 * Validate hero character class.
 * @param {string} heroClass
 * @returns {string}
 * @throws {ValidationError}
 */
export function validateHeroClass(heroClass) {
  if (typeof heroClass !== "string" || !HERO_CLASSES.includes(heroClass)) {
    throw new ValidationError(
      `Invalid hero class "${heroClass}". Allowed: ${HERO_CLASSES.join(", ")}.`,
      "heroClass"
    );
  }
  return heroClass;
}

/**
 * Validate a save slot object schema (used for JSON import, loading, and session start).
 * Throws CorruptedSaveError if any mandatory field is missing or invalid.
 * @param {object} data Candidate save record.
 * @returns {{
 *   schemaVersion: number,
 *   slotId: number,
 *   playerName: string,
 *   difficulty: string,
 *   heroClass: string,
 *   level: number,
 *   playTimeMinutes: number,
 *   location: string,
 *   savedAt: string
 * }}
 * @throws {CorruptedSaveError}
 */
export function validateSaveSchema(data) {
  if (!isPlainObject(data)) {
    throw new CorruptedSaveError("Save payload must be a valid JSON object.");
  }

  try {
    const slotId = validateSlotId(data.slotId);
    const playerName = validatePlayerName(data.playerName);
    const difficulty = validateDifficulty(data.difficulty);
    const heroClass = validateHeroClass(data.heroClass);

    if (!Number.isInteger(data.level) || data.level < 1 || data.level > 999) {
      throw new ValidationError("Save level must be an integer between 1 and 999.", "level");
    }

    const playTimeMinutes =
      data.playTimeMinutes === undefined ? 0 : data.playTimeMinutes;
    if (
      typeof playTimeMinutes !== "number" ||
      !Number.isFinite(playTimeMinutes) ||
      playTimeMinutes < 0
    ) {
      throw new ValidationError(
        "playTimeMinutes must be a non-negative finite number.",
        "playTimeMinutes"
      );
    }

    const location =
      data.location === undefined ? "Starting Village" : data.location;
    if (
      typeof location !== "string" ||
      location.trim().length === 0 ||
      location.trim().length > 60
    ) {
      throw new ValidationError(
        "location must be a non-empty string (max 60 chars).",
        "location"
      );
    }

    const schemaVersion =
      data.schemaVersion === undefined ? 1 : data.schemaVersion;
    if (!Number.isInteger(schemaVersion) || schemaVersion < 1) {
      throw new ValidationError(
        "schemaVersion must be a positive integer.",
        "schemaVersion"
      );
    }

    let savedAt;
    if (data.savedAt === undefined) {
      savedAt = new Date().toISOString();
    } else if (
      typeof data.savedAt === "string" &&
      !Number.isNaN(Date.parse(data.savedAt))
    ) {
      savedAt = new Date(data.savedAt).toISOString();
    } else {
      throw new ValidationError("savedAt must be a valid ISO timestamp string.", "savedAt");
    }

    return {
      schemaVersion,
      slotId,
      playerName,
      difficulty,
      heroClass,
      level: data.level,
      playTimeMinutes,
      location: location.trim(),
      savedAt,
    };
  } catch (err) {
    if (err instanceof CorruptedSaveError) {
      throw err;
    }
    throw new CorruptedSaveError(
      `Corrupted save schema: ${err.message}`,
      { field: err.field ?? null }
    );
  }
}
