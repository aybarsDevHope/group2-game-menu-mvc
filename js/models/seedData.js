/**
 * @file seedData.js
 * @module models/seedData
 * @description Initial demo seed records, default settings, localStorage keys,
 * and a DOM-free storage resolver (browser localStorage or in-memory fallback).
 * Strictly DOM-independent (Model layer — Aybars).
 */

import { SCREENS, TOTAL_SAVE_SLOTS } from "./validators.js";

export const STORAGE_KEYS = Object.freeze({
  GAME_STATE: "g2_game_state",
  SETTINGS: "g2_settings_v1",
  SAVE_SLOTS: "g2_save_slots_v1",
});

export { TOTAL_SAVE_SLOTS };

/**
 * Deep clone a plain JSON-serializable object.
 * @template T
 * @param {T} value
 * @returns {T}
 */
export function cloneData(value) {
  return JSON.parse(JSON.stringify(value));
}

/**
 * Create an isolated Web Storage API-compatible in-memory storage adapter.
 * Used automatically in headless/Node.js test environments or injected explicitly in unit tests.
 * @returns {{
 *   getItem(key: string): string|null,
 *   setItem(key: string, value: string): void,
 *   removeItem(key: string): void,
 *   clear(): void,
 *   key(index: number): string|null,
 *   readonly length: number
 * }}
 */
export function createMemoryStorage() {
  const store = new Map();
  return {
    getItem(key) {
      const normalized = String(key);
      return store.has(normalized) ? store.get(normalized) : null;
    },
    setItem(key, value) {
      store.set(String(key), String(value));
    },
    removeItem(key) {
      store.delete(String(key));
    },
    clear() {
      store.clear();
    },
    key(index) {
      const keys = [...store.keys()];
      return index >= 0 && index < keys.length ? keys[index] : null;
    },
    get length() {
      return store.size;
    },
  };
}

let fallbackSharedStorage = null;

/**
 * Resolve the active storage engine.
 * Uses globalThis.localStorage when available and writable (browsers);
 * otherwise returns a shared in-memory storage adapter (Node.js / restricted modes).
 * @returns {Storage|ReturnType<typeof createMemoryStorage>}
 */
export function resolveStorage() {
  try {
    if (
      typeof globalThis !== "undefined" &&
      globalThis.localStorage &&
      typeof globalThis.localStorage.getItem === "function" &&
      typeof globalThis.localStorage.setItem === "function"
    ) {
      const probeKey = "__g2_storage_probe__";
      globalThis.localStorage.setItem(probeKey, "1");
      globalThis.localStorage.removeItem(probeKey);
      return globalThis.localStorage;
    }
  } catch {
    // Fall through to in-memory storage when localStorage is unavailable or blocked.
  }

  if (!fallbackSharedStorage) {
    fallbackSharedStorage = createMemoryStorage();
  }
  return fallbackSharedStorage;
}

/**
 * Build a fresh default GameState snapshot.
 * @returns {{
 *   activeScreen: string,
 *   previousScreen: string|null,
 *   activeSlotId: number|null,
 *   isPaused: boolean,
 *   sessionMeta: object|null
 * }}
 */
export function createDefaultGameState() {
  return {
    activeScreen: SCREENS.MAIN_MENU,
    previousScreen: null,
    activeSlotId: null,
    isPaused: false,
    sessionMeta: null,
  };
}

/**
 * Build a fresh default Settings snapshot.
 * @returns {{
 *   audio: {master: number, music: number, sfx: number, mute: boolean},
 *   graphics: {resolution: string, quality: string, fps: number},
 *   keybindings: Record<string, string>
 * }}
 */
export function createDefaultSettings() {
  return {
    audio: {
      master: 80,
      music: 65,
      sfx: 75,
      mute: false,
    },
    graphics: {
      resolution: "1920x1080",
      quality: "High",
      fps: 60,
    },
    keybindings: {
      "Move Forward": "W",
      "Move Backward": "S",
      "Move Left": "A",
      "Move Right": "D",
      Jump: "Space",
      Sprint: "Shift",
      Interact: "E",
      Pause: "Escape",
    },
  };
}

/**
 * Build the 4 initial demo save slots:
 * Slots 1 & 2 contain ready-to-demo sample saves; Slots 3 & 4 start empty (null).
 * @returns {Array<object|null>}
 */
export function createSeedSaveSlots() {
  return [
    {
      schemaVersion: 1,
      slotId: 1,
      playerName: "Aldric_01",
      difficulty: "Normal",
      heroClass: "Warrior",
      level: 12,
      playTimeMinutes: 145,
      location: "Ironhold Citadel",
      savedAt: "2026-12-10T18:30:00.000Z",
    },
    {
      schemaVersion: 1,
      slotId: 2,
      playerName: "Lyra_Mage",
      difficulty: "Hard",
      heroClass: "Mage",
      level: 24,
      playTimeMinutes: 310,
      location: "Astral Spire",
      savedAt: "2026-12-12T21:15:00.000Z",
    },
    null,
    null,
  ];
}

/**
 * Reset all three MVC domain models back to their initial demo seed state.
 * Intended to be invoked by AppController on the "Reset Demo Data" action.
 * @param {object} models
 * @param {import("./GameStateModel.js").GameStateModel} models.gameState
 * @param {import("./SettingsModel.js").SettingsModel} models.settings
 * @param {import("./SaveSlotModel.js").SaveSlotModel} models.saveSlots
 * @returns {{gameState: object, settings: object, saveSlots: Array<object|null>}}
 */
export function seedAll({ gameState, settings, saveSlots }) {
  const resetSettings = settings.resetDefaults();
  const resetSaves = saveSlots.resetToSeed();
  const resetState = gameState.reset();

  return {
    gameState: resetState,
    settings: resetSettings,
    saveSlots: resetSaves,
  };
}
