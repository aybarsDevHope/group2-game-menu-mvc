/**
 * @file AppController.js
 * @description Navigation, session flow, pause, demo reset and Model -> View wiring.
 */
import { seedAll } from "../models/seedData.js";

export class AppController {
  constructor({ bus, models, views }) {
    this.bus = bus;
    this.models = models;
    this.views = views;
  }

  init() {
    this._subscribe();
    this._bindViews();
    // Models do not emit on startup, so draw the first screen here.
    this.renderAll();
    this.bus.getTraceHistory().forEach((entry) => this.views.inspector.append(entry));
  }

  _subscribe() {
    for (const event of ["state:changed", "settings:updated", "saves:updated"]) {
      this.bus.on(event, () => {
        this.renderAll();
        this.bus.trace("VIEW", `Screens re-rendered after ${event}`);
      });
    }
    this.bus.on("mvc:trace", (entry) => this.views.inspector.append(entry));
    this.bus.on("mvc:trace:cleared", () => this.views.inspector.clear());
  }

  _bindViews() {
    const { mainMenu, pause, inspector } = this.views;

    this.views.saveLoad.bindBack(() => this.goBack());
    this.views.settings.bindBack(() => this.goBack());

    mainMenu.bindNavigate((screen) => this.navigate(screen));
    mainMenu.bindContinue(() => this.handleContinue());
    mainMenu.bindExitRequest(() => this.handleExit());
    mainMenu.bindResetDemo(() => this.handleResetDemo());

    pause.bindTogglePause(() => this.handleTogglePause());
    pause.bindOpenSettings(() => this.navigate("settings"));
    pause.bindReturnMain(() => this.handleReturnMain());

    inspector.bindClearLog(() => this.bus.clearTrace());
  }

  renderAll() {
    const state = this.models.gameState.getSnapshot();
    const settings = this.models.settings.getSnapshot();
    const saves = this.models.saveSlots.getSnapshot();
    const { router, mainMenu, newGame, saveLoad, settings: settingsView, pause } = this.views;

    router.render(state);
    mainMenu.render({ slots: saves, latestSave: this.models.saveSlots.getLatest() });
    newGame.render({ ...state, slots: saves });
    saveLoad.render(saves);
    settingsView.render(settings);
    pause.render({ state, settings });
  }

  navigate(screen) {
    this._run(`navigate(${screen})`, () => this.models.gameState.setScreen(screen));
  }

  goBack() {
    const { previousScreen } = this.models.gameState.getSnapshot();
    this.navigate(previousScreen ?? "main-menu");
  }

  handleContinue() {
    this._run("handleContinue()", () => {
      const latest = this.models.saveSlots.getLatest();
      if (!latest) throw new Error("There is no save to continue.");
      this.models.gameState.startSession(latest);
    });
  }

  handleTogglePause() {
    this._run("handleTogglePause()", () => this.models.gameState.togglePause());
  }

  handleReturnMain() {
    this._run("handleReturnMain()", () => this.models.gameState.endSession());
  }

  handleExit() {
    this.views.notify.confirmAction("Exit the game?", () =>
      this._run("handleExit()", () => {
        this.models.gameState.endSession();
        this.views.notify.showSuccess("Session closed. You can close this tab.");
      })
    );
  }

  handleResetDemo() {
    this.views.notify.confirmAction("Reset all data to the demo state?", () =>
      this._run("handleResetDemo()", () => {
        seedAll(this.models);
        this.views.notify.showSuccess("Demo data restored.");
      })
    );
  }

  _run(label, action) {
    this.bus.trace("VIEW", `User action -> ${label}`);
    this.bus.trace("CONTROLLER", `AppController.${label}`);
    try {
      action();
    } catch (err) {
      this.bus.trace("ERROR", err.message);
      this.views.notify.showError(err.message);
    }
  }
}
