/**
 * @file SaveLoadView.js
 * @module views/SaveLoadView
 * @description Pure View component for managing the 4 save slots and JSON import/export
 * controls. Contains zero JSON.parse, validation, or localStorage access.
 * Component I — View Layer (Owner: Alperen).
 */

export class SaveLoadView {
  /**
   * @param {HTMLElement} rootEl Save/Load section element (#view-save-load).
   */
  constructor(rootEl) {
    this.root = rootEl;
    this.slotsGridEl = this.root.querySelector("#save-slots-grid");
    this.exportBadgeEl = this.root.querySelector("#export-slot-badge");
    this.exportOutputEl = this.root.querySelector("#export-json-output");
    this.copyExportBtn = this.root.querySelector("#btn-copy-export");
    this.downloadExportBtn = this.root.querySelector("#btn-download-export");
    this.importFormEl = this.root.querySelector("#import-json-form");
    this.importInputEl = this.root.querySelector("#import-json-input");
    this.importSlotSelectEl = this.root.querySelector("#import-slot-select");
    this.importFileInputEl = this.root.querySelector("#import-file-input");

    /** @private @type {number|null} */
    this._lastExportSlotId = null;

    this._initLocalUiHelpers();
    this.render([null, null, null, null]);
  }

  /**
   * Bind Controller handler for loading a save slot.
   * @param {Function} handler Receives slotId (number).
   */
  bindLoad(handler) {
    this.slotsGridEl?.addEventListener("click", (event) => {
      const btn = event.target.closest("[data-load-slot]");
      if (!btn || !this.slotsGridEl.contains(btn)) return;
      handler(Number(btn.dataset.loadSlot));
    });
  }

  /**
   * Bind Controller handler for deleting a save slot.
   * @param {Function} handler Receives slotId (number).
   */
  bindDelete(handler) {
    this.slotsGridEl?.addEventListener("click", (event) => {
      const btn = event.target.closest("[data-delete-slot]");
      if (!btn || !this.slotsGridEl.contains(btn)) return;
      handler(Number(btn.dataset.deleteSlot));
    });
  }

  /**
   * Bind Controller handler for exporting a save slot as JSON.
   * @param {Function} handler Receives slotId (number).
   */
  bindExport(handler) {
    this.slotsGridEl?.addEventListener("click", (event) => {
      const btn = event.target.closest("[data-export-slot]");
      if (!btn || !this.slotsGridEl.contains(btn)) return;
      handler(Number(btn.dataset.exportSlot));
    });
  }

  /**
   * Bind Controller handler for importing raw JSON save text into an optional target slot.
   * Forwards raw payload { json, slotId } without parsing or validating in the View.
   * @param {Function} handler Receives { json: string, slotId: number | null }.
   */
  bindImport(handler) {
    this.importFormEl?.addEventListener("submit", (event) => {
      event.preventDefault();
      const rawJson = String(this.importInputEl?.value ?? "");
      const rawSlot = String(this.importSlotSelectEl?.value ?? "").trim();
      const slotId = rawSlot ? Number(rawSlot) : null;
      handler({ json: rawJson, slotId });
    });
  }

  /**
   * Bind Controller handler for Back to Main Menu navigation.
   * @param {Function} handler
   */
  bindBack(handler) {
    this.root.addEventListener("click", (event) => {
      const backBtn = event.target.closest('[data-action="back"]');
      if (!backBtn || !this.root.contains(backBtn)) return;
      handler();
    });
  }

  /**
   * Display exported JSON text returned by SaveLoadController.handleExport().
   * @param {number} slotId Exported slot identifier.
   * @param {string} jsonText Pretty-printed JSON string from SaveSlotModel.
   */
  showExport(slotId, jsonText) {
    this._lastExportSlotId = slotId;
    if (this.exportBadgeEl) {
      this.exportBadgeEl.textContent = `Slot ${slotId} Exported`;
    }
    if (this.exportOutputEl) {
      this.exportOutputEl.value = String(jsonText ?? "");
    }
    if (this.copyExportBtn) {
      this.copyExportBtn.disabled = !jsonText;
    }
    if (this.downloadExportBtn) {
      this.downloadExportBtn.disabled = !jsonText;
    }
  }

  /**
   * Render the 4 save slot cards from the Model's saves snapshot.
   * @param {Array<object|null>|{ slots?: Array<object|null> }} data
   */
  render(data) {
    const slots = Array.isArray(data)
      ? data
      : Array.isArray(data?.slots)
        ? data.slots
        : null;

    if (!slots || !this.slotsGridEl) return;

    const doc = this.root.ownerDocument;
    this.slotsGridEl.replaceChildren();

    slots.forEach((record, index) => {
      const slotNumber = index + 1;
      const card = record
        ? this._buildOccupiedCard(doc, slotNumber, record)
        : this._buildEmptyCard(doc, slotNumber);
      this.slotsGridEl.appendChild(card);
    });
  }

  /** @private */
  _buildOccupiedCard(doc, slotNumber, record) {
    const card = doc.createElement("article");
    card.className = "slot-card is-occupied";
    card.dataset.slotId = String(slotNumber);

    const top = doc.createElement("div");
    top.className = "slot-card-top";

    const slotBadge = doc.createElement("span");
    slotBadge.className = "badge badge-accent";
    slotBadge.textContent = `Slot ${slotNumber}`;

    const statusBadge = doc.createElement("span");
    statusBadge.className = "badge badge-success";
    statusBadge.textContent = "Saved";

    top.append(slotBadge, statusBadge);

    const info = doc.createElement("div");

    const name = doc.createElement("h3");
    name.className = "slot-player-name";
    name.textContent = record.playerName;

    const badges = doc.createElement("div");
    badges.className = "slot-badges";
    for (const text of [record.heroClass, record.difficulty, `Lv. ${record.level}`]) {
      const chip = doc.createElement("span");
      chip.className = "badge badge-neutral";
      chip.textContent = text;
      badges.appendChild(chip);
    }

    const details = doc.createElement("p");
    details.className = "slot-details";
    details.textContent = `${record.location} \u00b7 ${record.playTimeMinutes} min \u00b7 ${this._formatDate(record.savedAt)}`;

    info.append(name, badges, details);

    const actions = doc.createElement("div");
    actions.className = "slot-card-actions";

    const loadBtn = doc.createElement("button");
    loadBtn.type = "button";
    loadBtn.className = "btn btn-primary btn-sm";
    loadBtn.dataset.loadSlot = String(slotNumber);
    loadBtn.textContent = "Load";

    const exportBtn = doc.createElement("button");
    exportBtn.type = "button";
    exportBtn.className = "btn btn-outline btn-sm";
    exportBtn.dataset.exportSlot = String(slotNumber);
    exportBtn.textContent = "Export JSON";

    const deleteBtn = doc.createElement("button");
    deleteBtn.type = "button";
    deleteBtn.className = "btn btn-danger btn-sm";
    deleteBtn.dataset.deleteSlot = String(slotNumber);
    deleteBtn.textContent = "Delete";

    actions.append(loadBtn, exportBtn, deleteBtn);
    card.append(top, info, actions);
    return card;
  }

  /** @private */
  _buildEmptyCard(doc, slotNumber) {
    const card = doc.createElement("article");
    card.className = "slot-card is-empty";
    card.dataset.slotId = String(slotNumber);

    const top = doc.createElement("div");
    top.className = "slot-card-top";

    const slotBadge = doc.createElement("span");
    slotBadge.className = "badge badge-neutral";
    slotBadge.textContent = `Slot ${slotNumber}`;

    const statusBadge = doc.createElement("span");
    statusBadge.className = "badge badge-neutral";
    statusBadge.textContent = "Empty";

    top.append(slotBadge, statusBadge);

    const copy = doc.createElement("p");
    copy.className = "slot-empty-copy";
    copy.textContent = "No save data in this slot. Create a New Game or import a JSON file.";

    const actions = doc.createElement("div");
    actions.className = "slot-card-actions";

    const tryLoadBtn = doc.createElement("button");
    tryLoadBtn.type = "button";
    tryLoadBtn.className = "btn btn-ghost btn-sm";
    tryLoadBtn.dataset.loadSlot = String(slotNumber);
    tryLoadBtn.title = "Attempt loading an empty slot to verify CorruptedSaveError handling";
    tryLoadBtn.textContent = "Try Load (Empty)";

    actions.appendChild(tryLoadBtn);
    card.append(top, copy, actions);
    return card;
  }

  /** @private */
  _initLocalUiHelpers() {
    this.copyExportBtn?.addEventListener("click", async () => {
      const value = this.exportOutputEl?.value;
      if (!value || !globalThis.navigator?.clipboard) return;
      try {
        await globalThis.navigator.clipboard.writeText(value);
        const original = this.copyExportBtn.textContent;
        this.copyExportBtn.textContent = "Copied!";
        globalThis.setTimeout(() => {
          this.copyExportBtn.textContent = original;
        }, 1500);
      } catch {
        this.exportOutputEl.select();
      }
    });

    this.downloadExportBtn?.addEventListener("click", () => {
      const value = this.exportOutputEl?.value;
      if (!value) return;
      const blob = new Blob([value], { type: "application/json;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const link = this.root.ownerDocument.createElement("a");
      link.href = url;
      link.download = `ironhold-slot-${this._lastExportSlotId ?? "export"}.json`;
      link.click();
      URL.revokeObjectURL(url);
    });

    this.importFileInputEl?.addEventListener("change", (event) => {
      const file = event.target.files?.[0];
      if (!file || !this.importInputEl) return;
      const reader = new FileReader();
      reader.onload = () => {
        this.importInputEl.value = String(reader.result ?? "");
      };
      reader.readAsText(file);
      event.target.value = "";
    });
  }

  /** @private */
  _formatDate(isoString) {
    if (!isoString) return "Unknown date";
    const parsed = new Date(isoString);
    if (Number.isNaN(parsed.getTime())) return String(isoString);
    return parsed.toLocaleString(undefined, {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  }
}
