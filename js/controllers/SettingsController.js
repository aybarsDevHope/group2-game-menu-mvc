/**
 * @file SettingsController.js
 * @description Connects SettingsView user actions to SettingsModel.
 */
export class SettingsController {
  constructor({ bus, settingsModel, settingsView, notifyView }) {
    this.bus = bus;
    this.settingsModel = settingsModel;
    this.settingsView = settingsView;
    this.notifyView = notifyView;
  }

  init() {
    this.settingsView.bindAudioChange((data) => this.handleAudioChange(data));
    this.settingsView.bindGraphicsChange((patch) => this.handleGraphicsChange(patch));
    this.settingsView.bindKeyRebind((data) => this.handleKeyRebind(data));
    this.settingsView.bindReset(() => this.handleReset());
  }

  handleAudioChange({ channel, value }) {
    this._run(`handleAudioChange(${channel}, ${value})`, () => {
      if (channel === "mute") {
        this.settingsModel.toggleMute(value);
      } else {
        this.settingsModel.updateAudio(channel, Number(value));
      }
    });
  }

  handleGraphicsChange(patch) {
    this._run("handleGraphicsChange()", () => {
      const fps = patch.fps === undefined ? {} : { fps: Number(patch.fps) };
      this.settingsModel.updateGraphics({ ...patch, ...fps });
    });
  }

  handleKeyRebind({ action, newKey }) {
    this._run(`handleKeyRebind(${action}, ${newKey})`, () => {
      this.settingsModel.rebindKey(action, newKey);
      this.notifyView.showSuccess(`"${action}" is now bound to [${newKey}].`);
    });
  }

  handleReset() {
    this._run("handleReset()", () => {
      this.settingsModel.resetDefaults();
      this.notifyView.showSuccess("Settings restored to defaults.");
    });
  }

  /** Shared trace + error handling for every user action. */
  _run(label, action) {
    this.bus.trace("VIEW", `SettingsView -> ${label}`);
    this.bus.trace("CONTROLLER", `SettingsController.${label}`);
    try {
      action();
    } catch (err) {
      this.bus.trace("ERROR", err.message);
      this.notifyView.showError(err.message);
      // Put the screen back to the last valid values.
      this.settingsView.render(this.settingsModel.getSnapshot());
    }
  }
}
