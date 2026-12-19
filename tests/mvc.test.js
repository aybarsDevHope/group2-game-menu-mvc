/**
 * @file mvc.test.js
 * @description Automated Node.js test suite (node --test) for Group 2 Game Menu System.
 * Covers official test matrix TC-01 through TC-10, edge-case validation rules,
 * Observer decoupling, storage persistence, and strict Model-layer DOM purity.
 * Owner: Aybars (Model & Testing Lead).
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { EventEmitter } from "../js/core/EventEmitter.js";
import {
  CorruptedSaveError,
  KeybindConflictError,
  SCREENS,
  ValidationError,
} from "../js/models/validators.js";
import {
  STORAGE_KEYS,
  createMemoryStorage,
  seedAll,
} from "../js/models/seedData.js";
import { GameStateModel } from "../js/models/GameStateModel.js";
import { SettingsModel } from "../js/models/SettingsModel.js";
import { SaveSlotModel } from "../js/models/SaveSlotModel.js";
import { AppController } from "../js/controllers/AppController.js";
import { NewGameController } from "../js/controllers/NewGameController.js";
import { SaveLoadController } from "../js/controllers/SaveLoadController.js";
import { SettingsController } from "../js/controllers/SettingsController.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, "..");

/**
 * Helper to bootstrap a clean isolated Model triad with shared EventEmitter & storage.
 */
function createTestModels(storage = createMemoryStorage()) {
  const bus = new EventEmitter();
  const gameState = new GameStateModel(bus, storage);
  const settings = new SettingsModel(bus, storage);
  const saveSlots = new SaveSlotModel(bus, storage);
  return { bus, storage, gameState, settings, saveSlots };
}

describe("Official Test Matrix (TC-01 .. TC-10)", () => {
  it("TC-01 [Model]: First launch with empty storage loads 2 seed saves and default settings", () => {
    const storage = createMemoryStorage();
    assert.equal(storage.length, 0);

    const { gameState, settings, saveSlots } = createTestModels(storage);

    const slots = saveSlots.getAllSlots();
    assert.equal(slots.length, 4);
    assert.notEqual(slots[0], null);
    assert.notEqual(slots[1], null);
    assert.equal(slots[2], null);
    assert.equal(slots[3], null);
    assert.equal(slots[0].slotId, 1);
    assert.equal(slots[1].slotId, 2);

    const cfg = settings.getSnapshot();
    assert.equal(cfg.audio.master, 80);
    assert.equal(cfg.audio.mute, false);
    assert.equal(cfg.keybindings["Move Forward"], "W");
    assert.equal(cfg.keybindings.Jump, "Space");

    const state = gameState.getSnapshot();
    assert.equal(state.activeScreen, SCREENS.MAIN_MENU);
    assert.equal(state.activeSlotId, null);
    assert.equal(state.isPaused, false);

    // Persisted immediately into storage keys
    assert.ok(storage.getItem(STORAGE_KEYS.SAVE_SLOTS));
    assert.ok(storage.getItem(STORAGE_KEYS.SETTINGS));
    assert.ok(storage.getItem(STORAGE_KEYS.GAME_STATE));
  });

  it("TC-02 [Model/Val]: Empty, short ('ab'), or special-symbol player name throws ValidationError and creates no save", () => {
    const { saveSlots, storage } = createTestModels();
    const beforeRaw = storage.getItem(STORAGE_KEYS.SAVE_SLOTS);

    for (const badName of ["", "   ", "ab", "Hero@123", "Player Name", "a".repeat(21)]) {
      assert.throws(
        () =>
          saveSlots.createSave({
            slotId: 3,
            playerName: badName,
            difficulty: "Normal",
            heroClass: "Warrior",
          }),
        (err) => err instanceof ValidationError && err.field === "playerName"
      );
    }

    assert.equal(saveSlots.getSlot(3), null);
    assert.equal(storage.getItem(STORAGE_KEYS.SAVE_SLOTS), beforeRaw);
  });

  it("TC-03 [Model/Val]: Binding 'W' (already assigned to 'Move Forward') to 'Jump' throws KeybindConflictError and preserves old key", () => {
    const { settings, storage } = createTestModels();
    const beforeRaw = storage.getItem(STORAGE_KEYS.SETTINGS);

    assert.throws(
      () => settings.rebindKey("Jump", "W"),
      (err) =>
        err instanceof KeybindConflictError &&
        err.action === "Jump" &&
        err.key === "W" &&
        err.conflictingAction === "Move Forward"
    );

    // Case-insensitive conflict check ("w" normalizes to "W")
    assert.throws(() => settings.rebindKey("Jump", "w"), KeybindConflictError);

    const cfg = settings.getSnapshot();
    assert.equal(cfg.keybindings.Jump, "Space");
    assert.equal(cfg.keybindings["Move Forward"], "W");
    assert.equal(storage.getItem(STORAGE_KEYS.SETTINGS), beforeRaw);
  });

  it("TC-04 [Model/Val]: Out-of-range audio volume (150 or -5) throws RangeError without mutating state or storage", () => {
    const { settings, storage } = createTestModels();
    const beforeRaw = storage.getItem(STORAGE_KEYS.SETTINGS);

    for (const invalidVal of [150, -5, 101, -1, 50.5, Number.NaN, "75"]) {
      assert.throws(() => settings.updateAudio("master", invalidVal), RangeError);
    }

    assert.equal(settings.getSnapshot().audio.master, 80);
    assert.equal(storage.getItem(STORAGE_KEYS.SETTINGS), beforeRaw);
  });

  it("TC-05 [Storage/Err]: Importing corrupted JSON ('{bad_json') or invalid schema throws CorruptedSaveError and protects existing slots", () => {
    const { saveSlots, storage } = createTestModels();
    const beforeSlots = saveSlots.getAllSlots();
    const beforeRaw = storage.getItem(STORAGE_KEYS.SAVE_SLOTS);

    assert.throws(() => saveSlots.importJson("{bad_json"), CorruptedSaveError);
    assert.throws(() => saveSlots.importJson(""), CorruptedSaveError);
    assert.throws(
      () => saveSlots.importJson(JSON.stringify({ slotId: 1 })),
      CorruptedSaveError
    );
    assert.throws(
      () =>
        saveSlots.importJson(
          JSON.stringify({
            slotId: 1,
            playerName: "x",
            difficulty: "Hard",
            heroClass: "Rogue",
            level: 1,
          })
        ),
      CorruptedSaveError
    );

    assert.deepEqual(saveSlots.getAllSlots(), beforeSlots);
    assert.equal(storage.getItem(STORAGE_KEYS.SAVE_SLOTS), beforeRaw);
  });

  it("TC-06 [Observer]: SettingsModel.updateAudio('master', 65) emits 'settings:updated' with zero DOM dependency", () => {
    const { bus, settings } = createTestModels();
    const received = [];

    const unsubscribe = bus.on("settings:updated", (snapshot) => {
      received.push(snapshot);
    });

    settings.updateAudio("master", 65);

    assert.equal(received.length, 1);
    assert.equal(received[0].audio.master, 65);

    unsubscribe();
    settings.updateAudio("master", 70);
    assert.equal(received.length, 1);
  });

  it("TC-07 [Flow/Model]: Creating New Game ('Knight01', Hard, Slot 3) persists Slot 3 and starts active in-game session", () => {
    const { bus, gameState, saveSlots } = createTestModels();
    const events = [];

    bus.on("saves:updated", () => events.push("saves:updated"));
    bus.on("state:changed", () => events.push("state:changed"));

    const createdSave = saveSlots.createSave({
      slotId: 3,
      playerName: "Knight01",
      difficulty: "Hard",
      heroClass: "Warrior",
    });

    const state = gameState.startSession(createdSave);

    assert.equal(saveSlots.getSlot(3).playerName, "Knight01");
    assert.equal(saveSlots.getSlot(3).difficulty, "Hard");
    assert.equal(state.activeScreen, SCREENS.IN_GAME);
    assert.equal(state.activeSlotId, 3);
    assert.equal(state.isPaused, false);
    assert.equal(state.sessionMeta.playerName, "Knight01");
    assert.deepEqual(events, ["saves:updated", "state:changed"]);
  });

  it("TC-08 [Flow/Model]: Loading Slot 1 activates session; deleting Slot 2 removes it permanently from storage", () => {
    const { gameState, saveSlots, storage } = createTestModels();

    const slot1 = saveSlots.loadSlot(1);
    const state = gameState.startSession(slot1);
    assert.equal(state.activeSlotId, 1);
    assert.equal(state.sessionMeta.playerName, slot1.playerName);

    const deleted = saveSlots.deleteSlot(2);
    assert.equal(deleted, true);
    assert.equal(saveSlots.getSlot(2), null);

    // Reloading from storage confirms permanent deletion
    const persistedSlots = JSON.parse(storage.getItem(STORAGE_KEYS.SAVE_SLOTS));
    assert.equal(persistedSlots[1], null);

    // Attempting to load deleted empty Slot 2 throws CorruptedSaveError
    assert.throws(() => saveSlots.loadSlot(2), CorruptedSaveError);
  });

  it("TC-09 [Observer/Inspector]: EventEmitter trace emits ordered [VIEW] -> [CONTROLLER] -> [MODEL] -> [VIEW] pipeline and enforces RingBuffer(30)", () => {
    const { bus, settings } = createTestModels();
    const traceLog = [];

    bus.on("mvc:trace", (entry) => traceLog.push(entry));
    bus.on("settings:updated", () => {
      bus.trace("VIEW", "SettingsView.render(snapshot)");
    });

    bus.trace("VIEW", "SettingsView audio slider -> 55");
    bus.trace("CONTROLLER", "SettingsController.handleAudioChange()");
    settings.updateAudio("sfx", 55);

    assert.deepEqual(
      traceLog.map((e) => e.layer),
      ["VIEW", "CONTROLLER", "MODEL", "VIEW"]
    );

    // Verify bounded ring buffer caps at 30 entries
    for (let i = 0; i < 40; i += 1) {
      bus.trace("MODEL", `Step ${i}`);
    }
    const history = bus.getTraceHistory();
    assert.equal(history.length, 30);
    assert.equal(history[history.length - 1].message, "Step 39");
  });

  it("TC-10 [Persistence/Reload]: New game + audio/keybind changes survive simulated page refresh (F5) via storage", () => {
    const sharedStorage = createMemoryStorage();
    const firstBoot = createTestModels(sharedStorage);

    const newSave = firstBoot.saveSlots.createSave({
      slotId: 4,
      playerName: "Ranger_99",
      difficulty: "Normal",
      heroClass: "Rogue",
    });
    firstBoot.gameState.startSession(newSave);
    firstBoot.settings.updateAudio("music", 42);
    firstBoot.settings.rebindKey("Jump", "F");
    firstBoot.settings.updateGraphics({ quality: "Ultra", fps: 120 });

    // Simulate full browser reload (F5): brand-new model instances against same storage
    const secondBoot = createTestModels(sharedStorage);

    const restoredSlot4 = secondBoot.saveSlots.getSlot(4);
    assert.equal(restoredSlot4.playerName, "Ranger_99");
    assert.equal(restoredSlot4.heroClass, "Rogue");

    const restoredSettings = secondBoot.settings.getSnapshot();
    assert.equal(restoredSettings.audio.music, 42);
    assert.equal(restoredSettings.keybindings.Jump, "F");
    assert.equal(restoredSettings.graphics.quality, "Ultra");
    assert.equal(restoredSettings.graphics.fps, 120);

    const restoredState = secondBoot.gameState.getSnapshot();
    assert.equal(restoredState.activeScreen, SCREENS.IN_GAME);
    assert.equal(restoredState.activeSlotId, 4);
    assert.equal(restoredState.sessionMeta.playerName, "Ranger_99");
  });
});

describe("Domain Rules, Edge Cases & Round-Trip Operations", () => {
  it("GameStateModel blocks invalid screen names, in-game without session, and pause without session", () => {
    const { gameState, saveSlots } = createTestModels();

    assert.throws(() => gameState.setScreen("non-existent"), ValidationError);
    assert.throws(() => gameState.setScreen(SCREENS.IN_GAME), ValidationError);
    assert.throws(() => gameState.togglePause(), ValidationError);

    gameState.setScreen(SCREENS.SETTINGS);
    assert.equal(gameState.getSnapshot().activeScreen, SCREENS.SETTINGS);
    assert.equal(gameState.getSnapshot().previousScreen, SCREENS.MAIN_MENU);

    // With active session, pause toggle succeeds and leaving to main-menu clears pause
    const save = saveSlots.loadSlot(1);
    gameState.startSession(save);
    assert.equal(gameState.togglePause().isPaused, true);
    assert.equal(gameState.togglePause().isPaused, false);

    gameState.endSession();
    assert.equal(gameState.getSnapshot().activeSlotId, null);
    assert.throws(() => gameState.togglePause(), ValidationError);
  });

  it("SettingsModel supports mute toggle, graphics alias 'res', valid rebind, and resetDefaults/reset", () => {
    const { settings } = createTestModels();

    assert.equal(settings.toggleMute().audio.mute, true);
    assert.equal(settings.toggleMute(false).audio.mute, false);

    const updatedGfx = settings.updateGraphics({ res: "2560x1440", fps: 144 });
    assert.equal(updatedGfx.graphics.resolution, "2560x1440");
    assert.equal(updatedGfx.graphics.fps, 144);
    assert.throws(() => settings.updateGraphics({ quality: "Potato" }), ValidationError);

    const rebound = settings.rebindKey("Jump", "v");
    assert.equal(rebound.keybindings.Jump, "V");

    // Rebinding an action to its own current key is allowed (no self-conflict)
    assert.equal(settings.rebindKey("Jump", "V").keybindings.Jump, "V");

    const afterReset = settings.reset();
    assert.equal(afterReset.keybindings.Jump, "Space");
    assert.equal(afterReset.graphics.resolution, "1920x1080");
  });

  it("SaveSlotModel supports JSON export/import round-trip, quickSave, getLatest, and seedAll reset", () => {
    const { gameState, settings, saveSlots } = createTestModels();

    const exported = saveSlots.exportSlot(2);
    const importedInto4 = saveSlots.importJson(exported, 4);
    assert.equal(importedInto4.slotId, 4);
    assert.equal(importedInto4.playerName, "Lyra_Mage");

    const quickSaved = saveSlots.quickSave(4, { location: "Obsidian Gate" });
    assert.equal(quickSaved.location, "Obsidian Gate");
    assert.equal(quickSaved.playTimeMinutes, 311);

    const latest = saveSlots.getLatest();
    assert.equal(latest.slotId, 4);

    // Mutating returned snapshot must NOT corrupt internal model state
    latest.playerName = "HackedName";
    assert.equal(saveSlots.getSlot(4).playerName, "Lyra_Mage");

    // seedAll restores all 3 models cleanly
    gameState.startSession(saveSlots.loadSlot(4));
    settings.updateAudio("master", 15);
    seedAll({ gameState, settings, saveSlots });

    assert.equal(gameState.getSnapshot().activeScreen, SCREENS.MAIN_MENU);
    assert.equal(settings.getSnapshot().audio.master, 80);
    assert.equal(saveSlots.getSlot(4), null);
    assert.notEqual(saveSlots.getSlot(1), null);
    assert.notEqual(saveSlots.getSlot(2), null);
  });

  it("EventEmitter supports once(), clearTrace(), and safe unsubscribe during emit()", () => {
    const bus = new EventEmitter();
    let calls = 0;

    bus.once("ping", () => {
      calls += 1;
    });
    bus.emit("ping");
    bus.emit("ping");
    assert.equal(calls, 1);

    const order = [];
    const offA = bus.on("seq", () => {
      order.push("A");
      offA();
    });
    bus.on("seq", () => order.push("B"));

    bus.emit("seq");
    bus.emit("seq");
    assert.deepEqual(order, ["A", "B", "B"]);

    bus.trace("MODEL", "before clear");
    assert.equal(bus.getTraceHistory().length, 1);
    bus.clearTrace();
    assert.equal(bus.getTraceHistory().length, 0);
  });

  it("All three models recover gracefully to valid defaults when persisted storage is corrupted", () => {
    const poisonedStorage = createMemoryStorage();
    poisonedStorage.setItem(STORAGE_KEYS.GAME_STATE, "{broken_state_json");
    poisonedStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify({ audio: { master: 999 } }));
    poisonedStorage.setItem(STORAGE_KEYS.SAVE_SLOTS, JSON.stringify(["not-4-slots"]));

    const { gameState, settings, saveSlots } = createTestModels(poisonedStorage);

    assert.equal(gameState.getSnapshot().activeScreen, SCREENS.MAIN_MENU);
    assert.equal(gameState.getSnapshot().isPaused, false);
    assert.equal(settings.getSnapshot().audio.master, 80);
    assert.equal(settings.getSnapshot().keybindings.Jump, "Space");
    assert.equal(saveSlots.getAllSlots().length, 4);
    assert.notEqual(saveSlots.getSlot(1), null);
    assert.notEqual(saveSlots.getSlot(2), null);
    assert.equal(saveSlots.getSlot(3), null);
  });

  it("Enforces strict guards on pause setters, active-slot metadata updates, channels, actions, and slot overwrites", () => {
    const { gameState, settings, saveSlots } = createTestModels();

    // GameStateModel.setPaused() and updateSessionMeta() guards
    assert.throws(() => gameState.setPaused("yes"), ValidationError);
    assert.throws(() => gameState.setPaused(true), ValidationError);

    const slot1 = saveSlots.loadSlot(1);
    const slot2 = saveSlots.loadSlot(2);
    gameState.startSession(slot1);
    assert.equal(gameState.setPaused(true).isPaused, true);
    assert.equal(gameState.setPaused(false).isPaused, false);
    assert.throws(() => gameState.updateSessionMeta(slot2), ValidationError);

    // SettingsModel invalid channel, unknown action, and empty key
    assert.throws(() => settings.updateAudio("ambient", 50), ValidationError);
    assert.throws(() => settings.rebindKey("Fly", "G"), ValidationError);
    assert.throws(() => settings.rebindKey("Jump", "   "), ValidationError);

    // SaveSlotModel invalid slotId/difficulty/heroClass, empty slot operations, and safe overwrite
    assert.throws(
      () =>
        saveSlots.createSave({
          slotId: 5,
          playerName: "Hero_01",
          difficulty: "Normal",
          heroClass: "Warrior",
        }),
      ValidationError
    );
    assert.throws(
      () =>
        saveSlots.createSave({
          slotId: 3,
          playerName: "Hero_01",
          difficulty: "Impossible",
          heroClass: "Warrior",
        }),
      ValidationError
    );
    assert.throws(
      () =>
        saveSlots.createSave({
          slotId: 3,
          playerName: "Hero_01",
          difficulty: "Normal",
          heroClass: "Paladin",
        }),
      ValidationError
    );
    assert.throws(() => saveSlots.deleteSlot(3), CorruptedSaveError);
    assert.throws(() => saveSlots.exportSlot(3), CorruptedSaveError);
    assert.throws(() => saveSlots.quickSave(3), CorruptedSaveError);

    // Overwriting Slot 1 updates Slot 1 while preserving Slot 2 intact
    const overwritten = saveSlots.createSave({
      slotId: 1,
      playerName: "Valkyrie_7",
      difficulty: "Hard",
      heroClass: "Rogue",
    });
    assert.equal(overwritten.slotId, 1);
    assert.equal(saveSlots.getSlot(1).playerName, "Valkyrie_7");
    assert.equal(saveSlots.getSlot(2).playerName, "Lyra_Mage");
  });
});

/**
 * Strip block and line comments from JS source before static purity checks.
 * @param {string} source
 * @returns {string}
 */
function stripComments(source) {
  return source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
}

/**
 * Return relative paths of all .js files directly inside a project directory.
 * @param {string} relDir
 * @returns {string[]}
 */
function listJsFiles(relDir) {
  const fullDir = path.join(PROJECT_ROOT, relDir);
  if (!fs.existsSync(fullDir)) {
    return [];
  }
  return fs
    .readdirSync(fullDir)
    .filter((name) => name.endsWith(".js"))
    .map((name) => path.posix.join(relDir, name));
}

/**
 * Helper to bootstrap a full Model + Controller triad wired to pure-JS mock Views
 * (zero DOM dependency, mirroring js/app.js dependency injection order).
 */
function createIntegratedApp(storage = createMemoryStorage()) {
  const { bus, gameState, settings, saveSlots } = createTestModels(storage);
  const models = { gameState, settings, saveSlots };

  const handlers = {};
  const views = {
    router: {
      renders: [],
      render(state) {
        this.renders.push(state);
      },
    },
    mainMenu: {
      renders: [],
      render(data) {
        this.renders.push(data);
      },
      bindNavigate(cb) {
        handlers.navigate = cb;
      },
      bindContinue(cb) {
        handlers.continue = cb;
      },
      bindExitRequest(cb) {
        handlers.exit = cb;
      },
      bindResetDemo(cb) {
        handlers.resetDemo = cb;
      },
    },
    newGame: {
      renders: [],
      highlightedFields: [],
      render(data) {
        this.renders.push(data);
      },
      highlightFieldError(field) {
        this.highlightedFields.push(field);
      },
      bindStartGame(cb) {
        handlers.startGame = cb;
      },
      bindBack(cb) {
        handlers.newGameBack = cb;
      },
    },
    saveLoad: {
      renders: [],
      exports: [],
      render(slots) {
        this.renders.push(slots);
      },
      showExport(slotId, json) {
        this.exports.push({ slotId, json });
      },
      bindBack(cb) {
        handlers.saveLoadBack = cb;
      },
      bindLoad(cb) {
        handlers.loadSlot = cb;
      },
      bindDelete(cb) {
        handlers.deleteSlot = cb;
      },
      bindExport(cb) {
        handlers.exportSlot = cb;
      },
      bindImport(cb) {
        handlers.importJson = cb;
      },
    },
    settings: {
      renders: [],
      render(cfg) {
        this.renders.push(cfg);
      },
      bindBack(cb) {
        handlers.settingsBack = cb;
      },
      bindAudioChange(cb) {
        handlers.audioChange = cb;
      },
      bindGraphicsChange(cb) {
        handlers.graphicsChange = cb;
      },
      bindKeyRebind(cb) {
        handlers.keyRebind = cb;
      },
      bindReset(cb) {
        handlers.resetSettings = cb;
      },
    },
    pause: {
      renders: [],
      render(payload) {
        this.renders.push(payload);
      },
      bindTogglePause(cb) {
        handlers.togglePause = cb;
      },
      bindOpenSettings(cb) {
        handlers.openSettingsFromPause = cb;
      },
      bindReturnMain(cb) {
        handlers.returnMain = cb;
      },
      bindQuickSave(cb) {
        handlers.quickSave = cb;
      },
    },
    inspector: {
      entries: [],
      clearCount: 0,
      append(entry) {
        this.entries.push(entry);
      },
      clear() {
        this.entries = [];
        this.clearCount += 1;
      },
      bindClearLog(cb) {
        handlers.clearLog = cb;
      },
    },
    notify: {
      successes: [],
      errors: [],
      confirmations: [],
      showSuccess(msg) {
        this.successes.push(msg);
      },
      showError(msg) {
        this.errors.push(msg);
      },
      confirmAction(message, onConfirm) {
        this.confirmations.push({ message, onConfirm });
      },
      confirmLast() {
        const pending = this.confirmations[this.confirmations.length - 1];
        assert.ok(pending, "Expected a pending confirmation dialog");
        pending.onConfirm();
      },
    },
  };

  const newGameController = new NewGameController({
    bus,
    gameState,
    saveSlots,
    notifyView: views.notify,
    newGameView: views.newGame,
  });
  const saveLoadController = new SaveLoadController({
    bus,
    gameState,
    saveSlots,
    notifyView: views.notify,
    saveLoadView: views.saveLoad,
    pauseView: views.pause,
  });
  const settingsController = new SettingsController({
    bus,
    settingsModel: settings,
    notifyView: views.notify,
    settingsView: views.settings,
  });
  const appController = new AppController({ bus, models, views });

  [newGameController, saveLoadController, settingsController, appController].forEach(
    (controller) => controller.init()
  );

  return {
    bus,
    storage,
    models,
    views,
    handlers,
    controllers: {
      appController,
      newGameController,
      saveLoadController,
      settingsController,
    },
  };
}

describe("Controller + Model + Observer Integration Tests (Mock Views)", () => {
  it("AppController initializes all views, routes screens, manages pause/session, and confirms demo reset", () => {
    const { models, views, handlers } = createIntegratedApp();

    // Initial startup render draws Main Menu with 2 seeded saves
    assert.equal(views.router.renders.at(-1).activeScreen, SCREENS.MAIN_MENU);
    assert.equal(views.mainMenu.renders.at(-1).latestSave.slotId, 2);

    // Navigation & Back flow
    handlers.navigate("settings");
    assert.equal(models.gameState.getSnapshot().activeScreen, SCREENS.SETTINGS);
    handlers.settingsBack();
    assert.equal(models.gameState.getSnapshot().activeScreen, SCREENS.MAIN_MENU);

    // Invalid screen navigation is safely caught and routed to NotificationView
    handlers.navigate("unknown-screen");
    assert.equal(views.notify.errors.length, 1);
    assert.equal(views.inspector.entries.at(-1).layer, "ERROR");

    // Continue -> Pause -> Settings -> Back (preserves active session) -> Return Main
    handlers.continue();
    assert.equal(models.gameState.getSnapshot().activeScreen, SCREENS.IN_GAME);
    assert.equal(models.gameState.getSnapshot().activeSlotId, 2);

    handlers.togglePause();
    assert.equal(models.gameState.getSnapshot().isPaused, true);
    handlers.openSettingsFromPause();
    assert.equal(models.gameState.getSnapshot().activeScreen, SCREENS.SETTINGS);
    handlers.settingsBack();
    assert.equal(models.gameState.getSnapshot().activeScreen, SCREENS.IN_GAME);

    handlers.returnMain();
    assert.equal(models.gameState.getSnapshot().activeScreen, SCREENS.MAIN_MENU);
    assert.equal(models.gameState.getSnapshot().activeSlotId, null);

    // Demo reset asks confirmation before mutating models
    models.settings.updateAudio("master", 25);
    handlers.resetDemo();
    assert.equal(models.settings.getSnapshot().audio.master, 25);
    views.notify.confirmLast();
    assert.equal(models.settings.getSnapshot().audio.master, 80);
    assert.match(views.notify.successes.at(-1), /Demo data restored/i);
  });

  it("NewGameController handles TC-02 validation/field highlight, TC-07 creation, and overwrite confirmation", () => {
    const { models, views, handlers } = createIntegratedApp();

    // TC-02 via Controller: short playerName -> error toast + highlightFieldError("playerName")
    handlers.startGame({
      playerName: "ab",
      difficulty: "Normal",
      heroClass: "Warrior",
      slotId: "3",
    });
    assert.equal(models.saveSlots.getSlot(3), null);
    assert.equal(views.notify.errors.length, 1);
    assert.deepEqual(views.newGame.highlightedFields, ["playerName"]);

    // TC-07 via Controller: string slotId "3" coerced to number, saved, and session started
    handlers.startGame({
      playerName: "Knight01",
      difficulty: "Hard",
      heroClass: "Warrior",
      slotId: "3",
    });
    assert.equal(models.saveSlots.getSlot(3).playerName, "Knight01");
    assert.equal(models.gameState.getSnapshot().activeScreen, SCREENS.IN_GAME);
    assert.equal(models.gameState.getSnapshot().activeSlotId, 3);
    assert.equal(views.router.renders.at(-1).activeScreen, SCREENS.IN_GAME);
    assert.match(views.notify.successes.at(-1), /Welcome, Knight01/i);

    // Occupied Slot 1 prompts overwrite confirmation before mutating
    handlers.startGame({
      playerName: "Paladin_01",
      difficulty: "Easy",
      heroClass: "Mage",
      slotId: "1",
    });
    assert.equal(models.saveSlots.getSlot(1).playerName, "Aldric_01");
    views.notify.confirmLast();
    assert.equal(models.saveSlots.getSlot(1).playerName, "Paladin_01");
    assert.equal(models.gameState.getSnapshot().activeSlotId, 1);
  });

  it("SaveLoadController handles TC-05 corrupted JSON import, TC-08 load/delete, quick save, and export", () => {
    const { models, views, handlers } = createIntegratedApp();

    // TC-08 via Controller: load Slot 1 -> quick save -> delete Slot 2
    handlers.loadSlot("1");
    assert.equal(models.gameState.getSnapshot().activeSlotId, 1);
    assert.equal(models.gameState.getSnapshot().activeScreen, SCREENS.IN_GAME);

    const prevMinutes = models.saveSlots.getSlot(1).playTimeMinutes;
    handlers.quickSave();
    assert.equal(models.saveSlots.getSlot(1).playTimeMinutes, prevMinutes + 1);
    assert.equal(models.gameState.getSnapshot().sessionMeta.playTimeMinutes, prevMinutes + 1);

    // Export Slot 1 passes valid JSON to SaveLoadView.showExport()
    handlers.exportSlot("1");
    assert.equal(views.saveLoad.exports.length, 1);
    assert.equal(views.saveLoad.exports[0].slotId, 1);

    // Delete Slot 2 requires confirmation
    handlers.deleteSlot("2");
    assert.notEqual(models.saveSlots.getSlot(2), null);
    views.notify.confirmLast();
    assert.equal(models.saveSlots.getSlot(2), null);

    // TC-05 via Controller: malformed JSON shows error toast and keeps slots safe
    const beforeSlots = models.saveSlots.getAllSlots();
    handlers.importJson({ json: "{bad_json" });
    assert.equal(views.notify.errors.length, 1);
    assert.deepEqual(models.saveSlots.getAllSlots(), beforeSlots);

    // Valid import into empty Slot 4 succeeds without overwrite prompt
    handlers.importJson({ json: views.saveLoad.exports[0].json, slotId: "4" });
    assert.equal(models.saveSlots.getSlot(4).playerName, "Aldric_01");

    // Deleting active Slot 1 automatically ends the active session
    handlers.deleteSlot("1");
    views.notify.confirmLast();
    assert.equal(models.saveSlots.getSlot(1), null);
    assert.equal(models.gameState.getSnapshot().activeSlotId, null);
    assert.equal(models.gameState.getSnapshot().activeScreen, SCREENS.MAIN_MENU);
  });

  it("SettingsController enforces TC-03/TC-04 error rollback, TC-06/TC-09 live V->C->M->V trace, and reset", () => {
    const { models, views, handlers } = createIntegratedApp();

    // Clear initial trace and trigger audio slider update (TC-06 & TC-09)
    handlers.clearLog();
    assert.equal(views.inspector.clearCount, 1);

    handlers.audioChange({ channel: "master", value: "65" });
    assert.equal(models.settings.getSnapshot().audio.master, 65);
    assert.equal(views.settings.renders.at(-1).audio.master, 65);
    assert.equal(views.pause.renders.at(-1).settings.audio.master, 65);
    assert.deepEqual(
      views.inspector.entries.map((entry) => entry.layer),
      ["VIEW", "CONTROLLER", "MODEL", "VIEW"]
    );

    // Mute toggle and graphics string-to-number fps coercion
    handlers.audioChange({ channel: "mute", value: true });
    assert.equal(models.settings.getSnapshot().audio.mute, true);
    handlers.graphicsChange({ resolution: "2560x1440", fps: "144" });
    assert.equal(models.settings.getSnapshot().graphics.fps, 144);

    // TC-04 via Controller: out-of-range volume triggers error toast & rolls SettingsView back
    const rendersBeforeErr = views.settings.renders.length;
    handlers.audioChange({ channel: "master", value: "150" });
    assert.equal(models.settings.getSnapshot().audio.master, 65);
    assert.equal(views.notify.errors.length, 1);
    assert.equal(views.settings.renders.length, rendersBeforeErr + 1);
    assert.equal(views.settings.renders.at(-1).audio.master, 65);

    // TC-03 via Controller: keybind conflict triggers error toast & preserves Jump = Space
    handlers.keyRebind({ action: "Jump", newKey: "W" });
    assert.equal(models.settings.getSnapshot().keybindings.Jump, "Space");
    assert.equal(views.notify.errors.length, 2);
    assert.equal(views.settings.renders.at(-1).keybindings.Jump, "Space");

    // Valid keybind & reset defaults
    handlers.keyRebind({ action: "Jump", newKey: "F" });
    assert.equal(models.settings.getSnapshot().keybindings.Jump, "F");
    handlers.resetSettings();
    assert.equal(models.settings.getSnapshot().keybindings.Jump, "Space");
    assert.equal(models.settings.getSnapshot().audio.master, 80);
  });
});

describe("Strict MVC Architectural Purity Verification", () => {
  it("Model and Core files contain ZERO browser DOM API references", () => {
    const modelFiles = [...listJsFiles("js/core"), ...listJsFiles("js/models")];
    assert.ok(modelFiles.length >= 6, "Expected all Model and Core files to exist");

    const forbiddenPatterns = [
      /\bdocument\./,
      /\bwindow\./,
      /\bgetElementById\b/,
      /\bquerySelector(?:All)?\b/,
      /\binnerHTML\b/,
      /\baddEventListener\b/,
      /\bcreateElement\b/,
      /\bHTMLElement\b/,
    ];

    for (const relPath of modelFiles) {
      const source = fs.readFileSync(path.join(PROJECT_ROOT, relPath), "utf8");
      const executableCode = stripComments(source);

      for (const pattern of forbiddenPatterns) {
        assert.equal(
          pattern.test(executableCode),
          false,
          `Forbidden DOM pattern ${pattern} detected in ${relPath}`
        );
      }
    }
  });

  it("View files contain ZERO localStorage, JSON.parse, or direct Model imports", () => {
    const viewFiles = listJsFiles("js/views");
    assert.ok(viewFiles.length > 0, "Expected merged View files under js/views/");

    const forbiddenViewPatterns = [
      /\blocalStorage\b/,
      /\bJSON\.parse\b/,
      /from\s+["'][^"']*models\//,
    ];

    for (const relPath of viewFiles) {
      const source = fs.readFileSync(path.join(PROJECT_ROOT, relPath), "utf8");
      const executableCode = stripComments(source);

      for (const pattern of forbiddenViewPatterns) {
        assert.equal(
          pattern.test(executableCode),
          false,
          `Forbidden Model/Storage pattern ${pattern} detected in View ${relPath}`
        );
      }
    }
  });

  it("Controller files contain ZERO direct DOM queries, HTML mutations, or localStorage access", () => {
    const controllerFiles = listJsFiles("js/controllers");
    assert.ok(
      controllerFiles.length >= 4,
      "Expected all 4 Controller files under js/controllers/"
    );

    const forbiddenControllerPatterns = [
      /\bdocument\./,
      /\bgetElementById\b/,
      /\bquerySelector(?:All)?\b/,
      /\binnerHTML\b/,
      /\bcreateElement\b/,
      /\blocalStorage\b/,
      /\bJSON\.parse\b/,
    ];

    for (const relPath of controllerFiles) {
      const source = fs.readFileSync(path.join(PROJECT_ROOT, relPath), "utf8");
      const executableCode = stripComments(source);

      for (const pattern of forbiddenControllerPatterns) {
        assert.equal(
          pattern.test(executableCode),
          false,
          `Forbidden DOM pattern ${pattern} detected in Controller ${relPath}`
        );
      }
    }
  });
});
