/**
 * @file SettingsView.js
 * @module views/SettingsView
 * @description Pure View component for Audio, Graphics, and Keybindings settings tabs.
 * Emits raw user intents to SettingsController and renders read-only SettingsModel
 * snapshots with zero domain validation or storage logic.
 * Component I — View Layer (Owner: Alperen).
 */

export class SettingsView {
  /**
   * @param {HTMLElement} rootEl Settings section element (#view-settings).
   */
  constructor(rootEl) {
    this.root = rootEl;
    this.keybindingsListEl = this.root.querySelector("#keybindings-list");

    /** @private @type {Function|null} */
    this._activeKeyListener = null;
    /** @private @type {HTMLElement|null} */
    this._listeningBtn = null;

    this._initTabSwitching();
  }

  /**
   * Bind Controller handler for audio sliders, mute switch, and exact numeric inputs.
   * Forwards { channel, value } without enforcing range rules in the View.
   * @param {Function} handler Receives { channel: "master"|"music"|"sfx"|"mute", value: number|boolean }.
   */
  bindAudioChange(handler) {
    this.root.addEventListener("input", (event) => {
      const target = event.target;
      if (!target.matches('[data-audio-channel]:not([type="checkbox"])')) return;
      handler({
        channel: target.dataset.audioChannel,
        value: Number(target.value),
      });
    });

    this.root.addEventListener("change", (event) => {
      const target = event.target;

      if (target.matches('[data-audio-channel="mute"]')) {
        handler({
          channel: "mute",
          value: Boolean(target.checked),
        });
        return;
      }

      if (target.matches("[data-audio-number]")) {
        handler({
          channel: target.dataset.audioNumber,
          value: Number(target.value),
        });
      }
    });
  }

  /**
   * Bind Controller handler for graphics dropdown updates (resolution, quality, fps).
   * @param {Function} handler Receives partial graphics object patch.
   */
  bindGraphicsChange(handler) {
    this.root.addEventListener("change", (event) => {
      const target = event.target;
      if (!target.matches("[data-graphics-field]")) return;

      const field = target.dataset.graphicsField;
      const value = field === "fps" ? Number(target.value) : target.value;
      handler({ [field]: value });
    });
  }

  /**
   * Bind Controller handler for interactive keyboard key rebinding.
   * Captures the next pressed key and forwards raw { action, newKey } to Controller.
   * @param {Function} handler Receives { action: string, newKey: string }.
   */
  bindKeyRebind(handler) {
    this.keybindingsListEl?.addEventListener("click", (event) => {
      const btn = event.target.closest("[data-keybind-action]");
      if (!btn || !this.keybindingsListEl.contains(btn)) return;

      this._cancelKeyCapture();

      const action = btn.dataset.keybindAction;
      const previousLabel = btn.textContent;
      this._listeningBtn = btn;
      btn.classList.add("is-listening");
      btn.textContent = "Press a key...";

      const doc = this.root.ownerDocument;
      this._activeKeyListener = (keyEvent) => {
        keyEvent.preventDefault();
        keyEvent.stopPropagation();

        const capturedKey = keyEvent.key;
        this._cancelKeyCapture(previousLabel);
        handler({ action, newKey: capturedKey });
      };

      doc.addEventListener("keydown", this._activeKeyListener, { capture: true });
    });
  }

  /**
   * Bind Controller handler for restoring default settings.
   * @param {Function} handler
   */
  bindReset(handler) {
    this.root.addEventListener("click", (event) => {
      const resetBtn = event.target.closest('[data-action="reset-settings"]');
      if (!resetBtn || !this.root.contains(resetBtn)) return;
      this._cancelKeyCapture();
      handler();
    });
  }

  /**
   * Bind Controller handler for navigating back from Settings.
   * @param {Function} handler
   */
  bindBack(handler) {
    this.root.addEventListener("click", (event) => {
      const backBtn = event.target.closest('[data-action="back"]');
      if (!backBtn || !this.root.contains(backBtn)) return;
      this._cancelKeyCapture();
      handler();
    });
  }

  /**
   * Render a read-only SettingsModel snapshot across Audio, Graphics, and Keybindings tabs.
   * @param {{ audio: object, graphics: object, keybindings: Record<string, string> }} settings
   */
  render(settings) {
    if (!settings) return;
    this._cancelKeyCapture();

    const { audio, graphics, keybindings } = settings;

    if (audio) {
      for (const channel of ["master", "music", "sfx"]) {
        const value = audio[channel];
        const labelEl = this.root.querySelector(`#${channel}-val`);
        const sliderEl = this.root.querySelector(`#${channel}-slider`);
        const numberEl = this.root.querySelector(`#${channel}-number`);

        if (labelEl) labelEl.textContent = `${value}%`;
        if (sliderEl) sliderEl.value = String(value);
        if (numberEl) numberEl.value = String(value);
      }

      const muteToggle = this.root.querySelector("#mute-toggle");
      if (muteToggle) {
        muteToggle.checked = Boolean(audio.mute);
      }
    }

    if (graphics) {
      const resEl = this.root.querySelector("#resolution-select");
      const qualityEl = this.root.querySelector("#quality-select");
      const fpsEl = this.root.querySelector("#fps-select");

      if (resEl) resEl.value = String(graphics.resolution);
      if (qualityEl) qualityEl.value = String(graphics.quality);
      if (fpsEl) fpsEl.value = String(graphics.fps);
    }

    if (keybindings) {
      this.renderKeybindings(keybindings);
    }
  }

  /**
   * Render the interactive action-to-key list inside the Keybindings tab.
   * @param {Record<string, string>} keybindings
   */
  renderKeybindings(keybindings) {
    if (!this.keybindingsListEl || !keybindings) return;
    const doc = this.root.ownerDocument;
    this.keybindingsListEl.replaceChildren();

    for (const [action, key] of Object.entries(keybindings)) {
      const row = doc.createElement("div");
      row.className = "keybind-row";

      const actionLabel = doc.createElement("span");
      actionLabel.className = "keybind-action";
      actionLabel.textContent = action;

      const keyBtn = doc.createElement("button");
      keyBtn.type = "button";
      keyBtn.className = "keybind-btn";
      keyBtn.dataset.keybindAction = action;
      keyBtn.textContent = key;

      row.append(actionLabel, keyBtn);
      this.keybindingsListEl.appendChild(row);
    }
  }

  /**
   * Visually highlight a specific settings field on validation error (no business logic).
   * @param {string} fieldId
   */
  highlightFieldError(fieldId) {
    if (!fieldId) return;
    const el = this.root.querySelector(`#${fieldId}`);
    if (!el) return;
    el.classList.add("input-error");
    globalThis.setTimeout(() => el.classList.remove("input-error"), 1800);
  }

  /** @private */
  _initTabSwitching() {
    this.root.addEventListener("click", (event) => {
      const tabBtn = event.target.closest("[data-settings-tab]");
      if (!tabBtn || !this.root.contains(tabBtn)) return;

      const selectedTab = tabBtn.dataset.settingsTab;
      this._cancelKeyCapture();

      for (const btn of this.root.querySelectorAll("[data-settings-tab]")) {
        const isCurrent = btn.dataset.settingsTab === selectedTab;
        btn.classList.toggle("is-active", isCurrent);
        btn.setAttribute("aria-selected", String(isCurrent));
      }

      for (const panel of this.root.querySelectorAll("[data-tab-panel]")) {
        panel.classList.toggle("is-active", panel.dataset.tabPanel === selectedTab);
      }
    });
  }

  /** @private */
  _cancelKeyCapture(restoreLabel = null) {
    if (this._activeKeyListener) {
      this.root.ownerDocument.removeEventListener("keydown", this._activeKeyListener, {
        capture: true,
      });
      this._activeKeyListener = null;
    }

    if (this._listeningBtn) {
      this._listeningBtn.classList.remove("is-listening");
      if (restoreLabel !== null) {
        this._listeningBtn.textContent = restoreLabel;
      }
      this._listeningBtn = null;
    }
  }
}
