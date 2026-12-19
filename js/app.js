/**
 * @file app.js
 * @description Bootstrap: creates Models, Views and Controllers and connects them.
 */
import { EventEmitter } from "./core/EventEmitter.js";
import { GameStateModel } from "./models/GameStateModel.js";
import { SettingsModel } from "./models/SettingsModel.js";
import { SaveSlotModel } from "./models/SaveSlotModel.js";
import { createAllViews } from "./views/index.js";
import { AppController } from "./controllers/AppController.js";
import { NewGameController } from "./controllers/NewGameController.js";
import { SaveLoadController } from "./controllers/SaveLoadController.js";
import { SettingsController } from "./controllers/SettingsController.js";

let views;

try {
  const bus = new EventEmitter();

  // 1) Models
  const models = {
    gameState: new GameStateModel(bus),
    settings: new SettingsModel(bus),
    saveSlots: new SaveSlotModel(bus),
  };

  // 2) Views
  views = createAllViews(document);

  // 3) Controllers receive their dependencies from here
  const { gameState, settings: settingsModel, saveSlots } = models;
  const notifyView = views.notify;

  const controllers = [
    new NewGameController({
      bus, gameState, saveSlots, notifyView, newGameView: views.newGame,
    }),
    new SaveLoadController({
      bus, gameState, saveSlots, notifyView,
      saveLoadView: views.saveLoad, pauseView: views.pause,
    }),
    new SettingsController({
      bus, settingsModel, notifyView, settingsView: views.settings,
    }),
    // Last, so every handler is bound before the first render.
    new AppController({ bus, models, views }),
  ];

  controllers.forEach((controller) => controller.init());
} catch (err) {
  console.error(err);
  views?.notify.showError(`The game menu could not start: ${err.message}`);
}
