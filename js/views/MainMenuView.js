/**
 * @file MainMenuView.js
 * @module views/MainMenuView
 * @description Pure View component for the Main Menu screen. Renders the active/latest
 * save summary and forwards navigation, continue, exit, and demo reset actions to
 * AppController via bound callbacks.
 * Component I — View Layer (Owner: Alperen).
 */

export class MainMenuView {
  /**
   * @param {HTMLElement} rootEl Main menu section element (#view-main-menu).
   */
  constructor(rootEl) {
    this.root = rootEl;
    this.continueBtn = this.root.querySelector("#btn-continue");
    this.continueSummaryEl = this.root.querySelector("#continue-summary");
    this.slotCountEl = this.root.querySelector("#main-slot-count");
    this.latestSaveBoxEl = this.root.querySelector("#main-latest-save");
    this.exitBtn = this.root.querySelector("#btn-exit");
    this.resetDemoBtn = this.root.querySelector("#btn-reset-demo");
  }

  /**
   * Bind Controller handler for menu navigation buttons ("new-game", "save-load", "settings").
   * @param {Function} handler Receives target screen name string.
   */
  bindNavigate(handler) {
    this.root.addEventListener("click", (event) => {
      const navBtn = event.target.closest("[data-nav]");
      if (!navBtn || !this.root.contains(navBtn)) return;
      handler(navBtn.dataset.nav);
    });
  }

  /**
   * Bind Controller handler for the Continue button.
   * @param {Function} handler
   */
  bindContinue(handler) {
    this.continueBtn?.addEventListener("click", () => {
      handler();
    });
  }

  /**
   * Bind Controller handler for the Exit Game button.
   * @param {Function} handler
   */
  bindExitRequest(handler) {
    this.exitBtn?.addEventListener("click", () => {
      handler();
    });
  }

  /**
   * Bind Controller handler for the Reset Demo Data button.
   * @param {Function} handler
   */
  bindResetDemo(handler) {
    this.resetDemoBtn?.addEventListener("click", () => {
      handler();
    });
  }

  /**
   * Render Main Menu save slot summary from either a saves array or combined state object.
   * @param {Array<object|null>|{ slots?: Array<object|null>, latestSave?: object|null }} data
   */
  render(data) {
    const slots = Array.isArray(data)
      ? data
      : Array.isArray(data?.slots)
        ? data.slots
        : null;

    if (!slots && !data?.latestSave) {
      return;
    }

    const occupied = slots ? slots.filter(Boolean) : [];
    const totalSlots = slots ? slots.length : 4;
    const latestSave = data?.latestSave !== undefined
      ? data.latestSave
      : this._pickLatestForDisplay(occupied);

    if (this.slotCountEl && slots) {
      this.slotCountEl.textContent = `${occupied.length} / ${totalSlots} Slots`;
    }

    if (this.continueBtn) {
      this.continueBtn.disabled = !latestSave;
    }

    if (this.continueSummaryEl) {
      this.continueSummaryEl.textContent = latestSave
        ? `${latestSave.playerName} \u00b7 Lv. ${latestSave.level} ${latestSave.heroClass} (Slot ${latestSave.slotId})`
        : "No saved games available \u2014 start a New Game";
    }

    this._renderLatestSaveCard(latestSave);
  }

  /** @private */
  _pickLatestForDisplay(occupied) {
    if (occupied.length === 0) return null;
    return occupied.reduce((best, current) => {
      const bestTime = Date.parse(best.savedAt ?? "") || 0;
      const curTime = Date.parse(current.savedAt ?? "") || 0;
      return curTime >= bestTime ? current : best;
    });
  }

  /** @private */
  _renderLatestSaveCard(save) {
    if (!this.latestSaveBoxEl) return;
    const doc = this.root.ownerDocument;
    this.latestSaveBoxEl.replaceChildren();

    if (!save) {
      const empty = doc.createElement("p");
      empty.className = "muted-text";
      empty.textContent = "All save slots are empty. Create a hero or reset demo data.";
      this.latestSaveBoxEl.appendChild(empty);
      return;
    }

    const name = doc.createElement("p");
    name.className = "save-summary-name";
    name.textContent = save.playerName;

    const meta = doc.createElement("div");
    meta.className = "save-summary-meta";

    const badges = [
      `Slot ${save.slotId}`,
      save.heroClass,
      save.difficulty,
      `Lv. ${save.level}`,
    ];
    for (const label of badges) {
      const badge = doc.createElement("span");
      badge.className = "badge badge-neutral";
      badge.textContent = label;
      meta.appendChild(badge);
    }

    const loc = doc.createElement("p");
    loc.className = "save-summary-loc";
    loc.textContent = `${save.location} \u00b7 ${save.playTimeMinutes} min played`;

    this.latestSaveBoxEl.append(name, meta, loc);
  }
}
