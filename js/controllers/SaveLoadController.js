/**
 * @file SaveLoadController.js
 * @description Load, delete, quick save and JSON import/export of save slots.
 */
export class SaveLoadController {
  constructor({ bus, gameState, saveSlots, saveLoadView, pauseView, notifyView }) {
    this.bus = bus;
    this.gameState = gameState;
    this.saveSlots = saveSlots;
    this.saveLoadView = saveLoadView;
    this.pauseView = pauseView;
    this.notifyView = notifyView;
  }

  init() {
    this.saveLoadView.bindLoad((slotId) => this.handleLoad(slotId));
    this.saveLoadView.bindDelete((slotId) => this.handleDelete(slotId));
    this.saveLoadView.bindExport((slotId) => this.handleExport(slotId));
    this.saveLoadView.bindImport((data) => this.handleImport(data));
    this.pauseView.bindQuickSave(() => this.handleQuickSave());
  }

  handleLoad(slotId) {
    this._run("handleLoad", () => {
      const save = this.saveSlots.loadSlot(Number(slotId));
      this.gameState.startSession(save);
      this.notifyView.showSuccess(`Loaded "${save.playerName}".`);
    });
  }

  handleDelete(slotId) {
    this.notifyView.confirmAction(`Delete Slot ${slotId}?`, () =>
      this._run("handleDelete", () => {
        this.saveSlots.deleteSlot(Number(slotId));
        // The running game must not point to a deleted slot.
        if (this.gameState.getSnapshot().activeSlotId === Number(slotId)) {
          this.gameState.endSession();
        }
        this.notifyView.showSuccess(`Slot ${slotId} deleted.`);
      })
    );
  }

  handleExport(slotId) {
    this._run("handleExport", () => {
      const json = this.saveSlots.exportSlot(Number(slotId));
      this.saveLoadView.showExport(Number(slotId), json);
    });
  }

  handleImport({ json, slotId = null }) {
    const target = slotId ? Number(slotId) : null;
    const doImport = () =>
      this._run("handleImport", () => {
        const save = this.saveSlots.importJson(json, target);
        this.notifyView.showSuccess(`Imported into Slot ${save.slotId}.`);
      });

    if (target && this.saveSlots.getSlot(target)) {
      this.notifyView.confirmAction(`Overwrite Slot ${target}?`, doImport);
    } else {
      doImport();
    }
  }

  handleQuickSave() {
    this._run("handleQuickSave", () => {
      const { activeSlotId } = this.gameState.getSnapshot();
      if (activeSlotId === null) throw new Error("There is no active game to save.");

      const save = this.saveSlots.quickSave(activeSlotId);
      this.gameState.updateSessionMeta(save);
      this.notifyView.showSuccess("Game saved.");
    });
  }

  _run(name, action) {
    this.bus.trace("VIEW", `User action -> ${name}`);
    this.bus.trace("CONTROLLER", `SaveLoadController.${name}()`);
    try {
      action();
    } catch (err) {
      this.bus.trace("ERROR", err.message);
      this.notifyView.showError(err.message);
    }
  }
}
