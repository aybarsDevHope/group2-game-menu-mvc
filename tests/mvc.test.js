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
});

describe("Strict MVC Architectural Purity Verification", () => {
  it("Model and Core files contain ZERO browser DOM API references", () => {
    const modelFiles = [
      "js/core/EventEmitter.js",
      "js/models/validators.js",
      "js/models/seedData.js",
      "js/models/GameStateModel.js",
      "js/models/SettingsModel.js",
      "js/models/SaveSlotModel.js",
    ];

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
      const fullPath = path.join(PROJECT_ROOT, relPath);
      const source = fs.readFileSync(fullPath, "utf8");
      // Strip block and line comments before checking executable code
      const executableCode = source
        .replace(/\/\*[\s\S]*?\*\//g, "")
        .replace(/\/\/.*$/gm, "");

      for (const pattern of forbiddenPatterns) {
        assert.equal(
          pattern.test(executableCode),
          false,
          `Forbidden DOM pattern ${pattern} detected in ${relPath}`
        );
      }
    }
  });
});
