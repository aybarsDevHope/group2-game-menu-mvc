/**
 * @file GameStateModel.js
 * @module models/GameStateModel
 * @description Manages active menu screen navigation, active gameplay session
 * metadata, pause state transitions, and localStorage persistence.
 * Emits "state:changed" via EventEmitter without any DOM dependency (Aybars).
 */

import {
  SCREENS,
  ValidationError,
  validateSaveSchema,
  validateScreen,
  validateSlotId,
} from "./validators.js";
import {
  STORAGE_KEYS,
  cloneData,
  createDefaultGameState,
  resolveStorage,
} from "./seedData.js";

export { SCREENS };

export class GameStateModel {
  /**
   * @param {import("../core/EventEmitter.js").EventEmitter} bus Shared Observer event bus.
   * @param {Storage|ReturnType<import("./seedData.js").createMemoryStorage>} [storage] Storage adapter.
   */
  constructor(bus, storage = resolveStorage()) {
    if (!bus || typeof bus.emit !== "function" || typeof bus.trace !== "function") {
      throw new TypeError("GameStateModel requires a valid EventEmitter instance.");
    }

    /** @type {import("../core/EventEmitter.js").EventEmitter} */
    this.bus = bus;

    /** @type {Storage|ReturnType<import("./seedData.js").createMemoryStorage>} */
    this.storage = storage;

    /** @private */
    this._state = this._hydrate();
  }

  /**
   * Load persisted game state from storage, or initialize defaults on first launch.
   * @private
   * @returns {object}
   */
  _hydrate() {
    const raw = this.storage.getItem(STORAGE_KEYS.GAME_STATE);
    if (!raw) {
      const defaults = createDefaultGameState();
      this._writeStorage(defaults);
      return defaults;
    }

    try {
      const parsed = JSON.parse(raw);
      const activeScreen = validateScreen(parsed.activeScreen);
      const previousScreen =
        parsed.previousScreen === null || parsed.previousScreen === undefined
          ? null
          : validateScreen(parsed.previousScreen);
      const isPaused = Boolean(parsed.isPaused);

      let activeSlotId = null;
      let sessionMeta = null;

      if (parsed.activeSlotId !== null && parsed.activeSlotId !== undefined && parsed.sessionMeta) {
        activeSlotId = validateSlotId(parsed.activeSlotId);
        sessionMeta = validateSaveSchema(parsed.sessionMeta);
      }

      const safeScreen =
        activeScreen === SCREENS.IN_GAME && (!sessionMeta || activeSlotId === null)
          ? SCREENS.MAIN_MENU
          : activeScreen;

      const safePaused = safeScreen === SCREENS.IN_GAME && sessionMeta !== null ? isPaused : false;

      return {
        activeScreen: safeScreen,
        previousScreen,
        activeSlotId,
        isPaused: safePaused,
        sessionMeta,
      };
    } catch {
      const defaults = createDefaultGameState();
      this._writeStorage(defaults);
      return defaults;
    }
  }

  /**
   * Persist state snapshot to the configured storage adapter.
   * @private
   * @param {object} state
   */
  _writeStorage(state) {
    this.storage.setItem(STORAGE_KEYS.GAME_STATE, JSON.stringify(state));
  }

  /**
   * Persist current state, write an MVC trace log, and publish "state:changed".
   * @private
   * @param {string} traceMessage
   * @returns {object}
   */
  _commit(traceMessage) {
    this._writeStorage(this._state);
    const snapshot = this.getSnapshot();
    this.bus.trace("MODEL", traceMessage, {
      activeScreen: snapshot.activeScreen,
      activeSlotId: snapshot.activeSlotId,
      isPaused: snapshot.isPaused,
    });
    this.bus.emit("state:changed", snapshot);
    return snapshot;
  }

  /**
   * Return an immutable deep-cloned snapshot of the current game state.
   * @returns {{
   *   activeScreen: string,
   *   previousScreen: string|null,
   *   activeSlotId: number|null,
   *   isPaused: boolean,
   *   sessionMeta: object|null
   * }}
   */
  getSnapshot() {
    return cloneData(this._state);
  }

  /**
   * Transition to one of the 5 defined application screens.
   * Rejects unknown screen names and blocks entering "in-game" without an active session.
   * @param {string} screenName Target screen name from SCREENS.
   * @returns {object} Updated state snapshot.
   * @throws {ValidationError}
   */
  setScreen(screenName) {
    const validatedScreen = validateScreen(screenName);

    if (
      validatedScreen === SCREENS.IN_GAME &&
      (this._state.activeSlotId === null || !this._state.sessionMeta)
    ) {
      throw new ValidationError(
        "Cannot navigate to the in-game screen without an active game session.",
        "activeScreen"
      );
    }

    this._state.previousScreen = this._state.activeScreen;
    this._state.activeScreen = validatedScreen;

    if (validatedScreen === SCREENS.MAIN_MENU) {
      this._state.isPaused = false;
    }

    return this._commit(`GameStateModel.setScreen(): -> "${validatedScreen}"`);
  }

  /**
   * Start an active gameplay session from a validated save record and switch to "in-game".
   * @param {object} save Validated save record from SaveSlotModel.
   * @returns {object} Updated state snapshot.
   * @throws {import("./validators.js").CorruptedSaveError}
   */
  startSession(save) {
    const validatedSave = validateSaveSchema(save);

    this._state.previousScreen = this._state.activeScreen;
    this._state.activeScreen = SCREENS.IN_GAME;
    this._state.activeSlotId = validatedSave.slotId;
    this._state.isPaused = false;
    this._state.sessionMeta = validatedSave;

    return this._commit(
      `GameStateModel.startSession(): "${validatedSave.playerName}" (Slot ${validatedSave.slotId}, ${validatedSave.difficulty})`
    );
  }

  /**
   * Synchronize active session metadata after an in-game Quick Save.
   * @param {object} save Updated save record matching activeSlotId.
   * @returns {object} Updated state snapshot.
   * @throws {ValidationError|import("./validators.js").CorruptedSaveError}
   */
  updateSessionMeta(save) {
    const validatedSave = validateSaveSchema(save);

    if (this._state.activeSlotId !== validatedSave.slotId) {
      throw new ValidationError(
        `Slot ${validatedSave.slotId} does not match the active session slot (${this._state.activeSlotId}).`,
        "slotId"
      );
    }

    this._state.sessionMeta = validatedSave;
    return this._commit(
      `GameStateModel.updateSessionMeta(): Synced Slot ${validatedSave.slotId}`
    );
  }

  /**
   * End the active gameplay session and return cleanly to the Main Menu.
   * @returns {object} Updated state snapshot.
   */
  endSession() {
    this._state.previousScreen = this._state.activeScreen;
    this._state.activeScreen = SCREENS.MAIN_MENU;
    this._state.activeSlotId = null;
    this._state.isPaused = false;
    this._state.sessionMeta = null;

    return this._commit("GameStateModel.endSession(): Returned to main-menu");
  }

  /**
   * Toggle pause state during an active in-game session.
   * Business rule: Pause is blocked when no game session is active.
   * @returns {object} Updated state snapshot.
   * @throws {ValidationError}
   */
  togglePause() {
    if (this._state.activeSlotId === null || !this._state.sessionMeta) {
      throw new ValidationError(
        "Cannot toggle pause without an active game session.",
        "session"
      );
    }
    if (this._state.activeScreen !== SCREENS.IN_GAME) {
      throw new ValidationError(
        "Pause can only be toggled while on the in-game screen.",
        "activeScreen"
      );
    }

    this._state.isPaused = !this._state.isPaused;
    return this._commit(
      `GameStateModel.togglePause(): isPaused=${this._state.isPaused}`
    );
  }

  /**
   * Explicitly set pause state during an active in-game session.
   * @param {boolean} paused Desired pause state.
   * @returns {object} Updated state snapshot.
   * @throws {ValidationError}
   */
  setPaused(paused) {
    if (typeof paused !== "boolean") {
      throw new ValidationError("Pause state must be a boolean.", "isPaused");
    }
    if (this._state.activeSlotId === null || !this._state.sessionMeta) {
      throw new ValidationError(
        "Cannot change pause state without an active game session.",
        "session"
      );
    }
    if (this._state.activeScreen !== SCREENS.IN_GAME) {
      throw new ValidationError(
        "Pause state can only be changed while on the in-game screen.",
        "activeScreen"
      );
    }

    this._state.isPaused = paused;
    return this._commit(`GameStateModel.setPaused(): isPaused=${paused}`);
  }

  /**
   * Reset game state to initial Main Menu defaults.
   * @returns {object} Updated state snapshot.
   */
  reset() {
    this._state = createDefaultGameState();
    return this._commit("GameStateModel.reset(): Restored default state");
  }
}
