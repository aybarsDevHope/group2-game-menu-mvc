/**
 * @file NewGameView.js
 * @module views/NewGameView
 * @description Pure View component for the New Game creation form. Collects raw form
 * values without domain validation and delegates submission and navigation to
 * NewGameController.
 * Component I — View Layer (Owner: Alperen).
 */

export class NewGameView {
  /**
   * @param {HTMLElement} rootEl New game section element (#view-new-game).
   */
  constructor(rootEl) {
    this.root = rootEl;
    this.formEl = this.root.querySelector("#new-game-form");
    this.playerNameInput = this.root.querySelector("#playerName");
    this.slotsContainer = this.root.querySelector("#new-game-slots");

    /** @private @type {string|null} */
    this._userSelectedSlot = null;
    /** @private @type {string|null} */
    this._lastScreen = null;

    this._initErrorClearListeners();
    this.render([null, null, null, null]);
  }

  /**
   * Bind Controller handler for New Game form submission.
   * Forwards raw payload { playerName, difficulty, heroClass, slotId } without validating.
   * @param {Function} handler
   */
  bindStartGame(handler) {
    this.formEl?.addEventListener("submit", (event) => {
      event.preventDefault();
      this.clearFieldErrors();

      const formData = new FormData(this.formEl);
      handler({
        playerName: String(formData.get("playerName") ?? ""),
        difficulty: String(formData.get("difficulty") ?? "Normal"),
        heroClass: String(formData.get("heroClass") ?? "Warrior"),
        slotId: String(formData.get("slotId") ?? "1"),
      });
    });
  }

  /**
   * Bind Controller handler for Back / Cancel buttons.
   * @param {Function} handler
   */
  bindBack(handler) {
    this.root.addEventListener("click", (event) => {
      const backBtn = event.target.closest('[data-action="back"]');
      if (!backBtn || !this.root.contains(backBtn)) return;
      this.clearFieldErrors();
      handler();
    });
  }

  /**
   * Render save slot selection cards or handle screen entry state updates.
   * @param {Array<object|null>|{ slots?: Array<object|null>, activeScreen?: string }} data
   */
  render(data) {
    if (!data) return;

    if (Array.isArray(data)) {
      this._renderSlotChoices(data);
      return;
    }

    if (data.activeScreen) {
      if (data.activeScreen === "new-game" && this._lastScreen !== "new-game") {
        this._userSelectedSlot = null;
        this.clearFieldErrors();
      }
      this._lastScreen = data.activeScreen;
    }

    if (Array.isArray(data.slots)) {
      this._renderSlotChoices(data.slots);
    }
  }

  /**
   * Visually highlight a form field reported by Controller after a Model ValidationError.
   * @param {string} field Field identifier from ValidationError.field (e.g. "playerName").
   */
  highlightFieldError(field) {
    if (!field) return;
    this.clearFieldErrors();

    const target =
      this.root.querySelector(`[data-field="${field}"]`) ??
      this.root.querySelector(`#${field}`);

    if (target) {
      target.classList.add("input-error");
      if (typeof target.focus === "function") {
        target.focus();
      }
    }
  }

  /**
   * Remove visual error highlights across all form controls.
   */
  clearFieldErrors() {
    const highlighted = this.root.querySelectorAll(".input-error");
    for (const el of highlighted) {
      el.classList.remove("input-error");
    }
  }

  /**
   * Reset player name input and field error states.
   */
  resetForm() {
    if (this.playerNameInput) {
      this.playerNameInput.value = "";
    }
    this.clearFieldErrors();
  }

  /** @private */
  _initErrorClearListeners() {
    this.formEl?.addEventListener("input", (event) => {
      event.target.classList?.remove("input-error");
    });
    this.formEl?.addEventListener("change", (event) => {
      event.target.closest?.(".input-error")?.classList.remove("input-error");
      if (event.target.matches?.('input[name="slotId"]')) {
        this._userSelectedSlot = event.target.value;
      }
    });
  }

  /** @private */
  _renderSlotChoices(slots) {
    if (!this.slotsContainer) return;

    const firstEmptyIdx = slots.findIndex((record) => record === null);
    const defaultSlotId =
      this._userSelectedSlot ?? String(firstEmptyIdx >= 0 ? firstEmptyIdx + 1 : 1);

    const doc = this.root.ownerDocument;
    this.slotsContainer.replaceChildren();

    slots.forEach((record, index) => {
      const slotNumber = String(index + 1);

      const label = doc.createElement("label");
      label.className = "choice-card";

      const radio = doc.createElement("input");
      radio.type = "radio";
      radio.name = "slotId";
      radio.value = slotNumber;
      radio.checked = slotNumber === defaultSlotId;

      const body = doc.createElement("span");
      body.className = "choice-card-body";

      const title = doc.createElement("span");
      title.className = "choice-title";
      title.textContent = `Slot ${slotNumber}`;

      const meta = doc.createElement("span");
      meta.className = "choice-meta";
      meta.textContent = record
        ? `${record.playerName} (Overwrite)`
        : "Empty \u2014 Available";

      body.append(title, meta);
      label.append(radio, body);
      this.slotsContainer.appendChild(label);
    });
  }
}
