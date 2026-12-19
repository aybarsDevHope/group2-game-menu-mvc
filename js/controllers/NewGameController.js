/**
 * @file NewGameController.js
 * @description Handles the New Game form: validate, save, start the session.
 */
export class NewGameController {
  constructor({ bus, gameState, saveSlots, newGameView, notifyView }) {
    this.bus = bus;
    this.gameState = gameState;
    this.saveSlots = saveSlots;
    this.newGameView = newGameView;
    this.notifyView = notifyView;
  }

  init() {
    this.newGameView.bindStartGame((data) => this.handleStartGame(data));
    this.newGameView.bindBack(() => this.handleBack());
  }

  handleStartGame(data) {
    this.bus.trace("VIEW", "NewGameView -> start game");
    this.bus.trace("CONTROLLER", "NewGameController.handleStartGame()");

    this._run(() => {
      // Form inputs arrive as strings, the model expects a number.
      const dto = { ...data, slotId: Number(data.slotId) };

      if (this.saveSlots.getSlot(dto.slotId)) {
        this.notifyView.confirmAction(
          `Slot ${dto.slotId} is not empty. Overwrite it?`,
          () => this._run(() => this._createAndStart(dto))
        );
        return;
      }
      this._createAndStart(dto);
    });
  }

  handleBack() {
    this.bus.trace("CONTROLLER", "NewGameController.handleBack()");
    this._run(() => this.gameState.setScreen("main-menu"));
  }

  _createAndStart(dto) {
    const save = this.saveSlots.createSave(dto);
    this.gameState.startSession(save);
    this.notifyView.showSuccess(`Welcome, ${save.playerName}!`);
  }

  _run(action) {
    try {
      action();
    } catch (err) {
      this.bus.trace("ERROR", err.message);
      this.notifyView.showError(err.message);
      if (err.field) this.newGameView.highlightFieldError?.(err.field);
    }
  }
}
