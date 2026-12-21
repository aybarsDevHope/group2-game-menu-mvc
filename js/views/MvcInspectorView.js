/**
 * @file MvcInspectorView.js
 * @module views/MvcInspectorView
 * @description Pure View component displaying the real-time MVC architectural trace
 * ([VIEW] -> [CONTROLLER] -> [MODEL] -> [VIEW] / [ERROR]) for live demonstration.
 * Component I — View Layer (Owner: Alperen).
 */

const LAYER_CHIP_CLASSES = {
  VIEW: "chip-view",
  CONTROLLER: "chip-controller",
  MODEL: "chip-model",
  ERROR: "chip-error",
};

const MAX_VISIBLE_ENTRIES = 30;

export class MvcInspectorView {
  /**
   * @param {HTMLElement} rootEl Inspector panel element (#view-mvc-inspector).
   * @param {object} [elements] Optional external toggle/workspace DOM hooks.
   * @param {HTMLElement|null} [elements.workspaceEl]
   * @param {HTMLElement|null} [elements.toggleBtnEl]
   * @param {HTMLElement|null} [elements.countBadgeEl]
   */
  constructor(rootEl, elements = {}) {
    this.root = rootEl;
    const doc = this.root.ownerDocument;

    this.workspaceEl = elements.workspaceEl ?? doc.getElementById("workspace");
    this.toggleBtnEl = elements.toggleBtnEl ?? doc.getElementById("inspector-toggle-btn");
    this.closeBtnEl = this.root.querySelector("#btn-close-inspector");
    this.clearBtnEl = this.root.querySelector("#btn-clear-trace");
    this.countBadgeEl = elements.countBadgeEl ?? doc.getElementById("inspector-count");
    this.traceListEl = this.root.querySelector("#mvc-trace-list");
    this.emptyStateEl = this.root.querySelector("#mvc-trace-empty");

    this.isOpen = true;
    /** @private @type {number} */
    this._entryCount = 0;
    /** @private @type {Function|null} */
    this._toggleHandler = null;

    this._initLocalToggle();
  }

  /**
   * Bind Controller callback for clearing the trace log.
   * @param {Function} handler
   */
  bindClearLog(handler) {
    this.clearBtnEl?.addEventListener("click", () => {
      handler();
    });
  }

  /**
   * Bind optional Controller callback invoked whenever the panel opens or collapses.
   * @param {Function} handler Receives boolean isOpen state.
   */
  bindToggle(handler) {
    this._toggleHandler = typeof handler === "function" ? handler : null;
  }

  /**
   * Toggle panel open/collapsed state purely in the DOM.
   * @param {boolean} [forceState] Optional explicit open state.
   */
  setOpen(forceState) {
    this.isOpen = typeof forceState === "boolean" ? forceState : !this.isOpen;
    this.workspaceEl?.classList.toggle("inspector-collapsed", !this.isOpen);
    this.toggleBtnEl?.setAttribute("aria-expanded", String(this.isOpen));
  }

  /**
   * Append a single MVC trace entry emitted via "mvc:trace".
   * @param {{ id?: number, timestamp?: string, layer: string, message: string }} entry
   */
  append(entry) {
    if (!entry || !this.traceListEl) return;

    if (this.emptyStateEl) {
      this.emptyStateEl.hidden = true;
    }

    const item = this._createTraceItem(entry);
    this.traceListEl.appendChild(item);

    const renderedItems = this.traceListEl.querySelectorAll(".trace-item");
    if (renderedItems.length > MAX_VISIBLE_ENTRIES) {
      renderedItems[0].remove();
    }

    this._entryCount = Math.min(this._entryCount + 1, MAX_VISIBLE_ENTRIES);
    this._updateBadge();
    this.traceListEl.scrollTop = this.traceListEl.scrollHeight;
  }

  /**
   * Replace the visible trace list with a full snapshot of trace entries.
   * @param {Array<{ id?: number, timestamp?: string, layer: string, message: string }>} entries
   */
  render(entries = []) {
    this.clear();
    if (!Array.isArray(entries) || entries.length === 0) {
      return;
    }

    const recent = entries.slice(-MAX_VISIBLE_ENTRIES);
    for (const entry of recent) {
      this.append(entry);
    }
  }

  /**
   * Clear all rendered trace entries and restore the empty state message.
   */
  clear() {
    if (!this.traceListEl) return;
    const items = this.traceListEl.querySelectorAll(".trace-item");
    for (const item of items) {
      item.remove();
    }
    if (this.emptyStateEl) {
      this.emptyStateEl.hidden = false;
    }
    this._entryCount = 0;
    this._updateBadge();
  }

  /** @private */
  _initLocalToggle() {
    const handleClick = () => {
      this.setOpen();
      this._toggleHandler?.(this.isOpen);
    };

    this.toggleBtnEl?.addEventListener("click", handleClick);
    this.closeBtnEl?.addEventListener("click", handleClick);
  }

  /** @private */
  _createTraceItem(entry) {
    const doc = this.root.ownerDocument;
    const layer = String(entry.layer ?? "MODEL").toUpperCase();
    const chipClass = LAYER_CHIP_CLASSES[layer] ?? "chip-model";

    const li = doc.createElement("li");
    li.className = "trace-item";
    li.dataset.layer = layer;

    const meta = doc.createElement("div");
    meta.className = "trace-meta";

    const chip = doc.createElement("span");
    chip.className = `layer-chip ${chipClass}`;
    chip.textContent = `[${layer}]`;

    const time = doc.createElement("span");
    time.className = "trace-time";
    time.textContent = this._formatTime(entry.timestamp);

    meta.append(chip, time);

    const msg = doc.createElement("div");
    msg.className = "trace-msg";
    msg.textContent = String(entry.message ?? "");

    li.append(meta, msg);
    return li;
  }

  /** @private */
  _formatTime(isoTimestamp) {
    if (!isoTimestamp) return "--:--:--";
    const date = new Date(isoTimestamp);
    if (Number.isNaN(date.getTime())) return String(isoTimestamp);
    const hh = String(date.getHours()).padStart(2, "0");
    const mm = String(date.getMinutes()).padStart(2, "0");
    const ss = String(date.getSeconds()).padStart(2, "0");
    const ms = String(date.getMilliseconds()).padStart(3, "0");
    return `${hh}:${mm}:${ss}.${ms}`;
  }

  /** @private */
  _updateBadge() {
    if (this.countBadgeEl) {
      this.countBadgeEl.textContent = String(this._entryCount);
    }
  }
}
