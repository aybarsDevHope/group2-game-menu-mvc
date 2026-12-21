/**
 * @file PauseMenuView.js
 * @module views/PauseMenuView
 * @description Pure View component for the simulated In-Game HUD and Pause Menu overlay.
 * Synchronizes hero session details from GameStateModel and live audio/graphics status
 * from SettingsModel via read-only render calls.
 * Component I — View Layer (Owner: Alperen).
 */

const CLASS_EMBLEMS = {
  Warrior: "\ud83d\udee1\ufe0f",
  Mage: "\u2728",
  Rogue: "\ud83d\udde1\ufe0f",
};

export class PauseMenuView {
  /**
   * @param {HTMLElement} rootEl In-Game / Pause section element (#view-pause-menu).
   */
  constructor(rootEl) {
    this.root = rootEl;
    this.classIconEl = this.root.querySelector("#hud-class-icon");
    this.playerNameEl = this.root.querySelector("#hud-player-name");
    this.levelEl = this.root.querySelector("#hud-level");
    this.metaEl = this.root.querySelector("#hud-meta");
    this.locationEl = this.root.querySelector("#hud-location");
    this.sessionDetailsEl = this.root.querySelector("#hud-session-details");
    this.audioStatusEl = this.root.querySelector("#hud-audio-status");
    this.audioTextEl = this.root.querySelector("#hud-audio-text");
    this.graphicsTextEl = this.root.querySelector("#hud-graphics-text");
    this.pauseOverlayEl = this.root.querySelector("#pause-overlay");
    this.pauseSummaryEl = this.root.querySelector("#pause-player-summary");

    /** @private @type {Function|null} */
    this._togglePauseHandler = null;
    /** @private @type {Function|null} */
    this._resumeHandler = null;

    this._initKeyboardPauseShortcut();
  }

  /**
   * Bind Controller handler for Quick Save actions (HUD and Pause overlay buttons).
   * @param {Function} handler
   */
  bindQuickSave(handler) {
    this.root.addEventListener("click", (event) => {
      const btn = event.target.closest('[data-action="quick-save"]');
      if (!btn || !this.root.contains(btn)) return;
      handler();
    });
  }

  /**
   * Bind Controller handler for opening Settings from the Pause menu.
   * @param {Function} handler
   */
  bindOpenSettings(handler) {
    this.root.addEventListener("click", (event) => {
      const btn = event.target.closest('[data-action="open-settings"]');
      if (!btn || !this.root.contains(btn)) return;
      handler();
    });
  }

  /**
   * Bind Controller handler for returning to the Main Menu from the Pause overlay.
   * @param {Function} handler
   */
  bindReturnMain(handler) {
    this.root.addEventListener("click", (event) => {
      const btn = event.target.closest('[data-action="return-main"]');
      if (!btn || !this.root.contains(btn)) return;
      handler();
    });
  }

  /**
   * Bind Controller handler for toggling Pause state (Pause button, Resume fallback, Esc key).
   * @param {Function} handler
   */
  bindTogglePause(handler) {
    this._togglePauseHandler = handler;

    this.root.addEventListener("click", (event) => {
      const toggleBtn = event.target.closest('[data-action="toggle-pause"]');
      if (toggleBtn && this.root.contains(toggleBtn)) {
        handler();
        return;
      }

      const resumeBtn = event.target.closest('[data-action="resume"]');
      if (resumeBtn && this.root.contains(resumeBtn) && !this._resumeHandler) {
        handler();
      }
    });
  }

  /**
   * Bind explicit Controller handler for the Resume button inside the Pause overlay.
   * @param {Function} handler
   */
  bindResume(handler) {
    this._resumeHandler = handler;
    this.root.addEventListener("click", (event) => {
      const resumeBtn = event.target.closest('[data-action="resume"]');
      if (!resumeBtn || !this.root.contains(resumeBtn)) return;
      handler();
    });
  }

  /**
   * Render either a GameStateSnapshot, a SettingsSnapshot, or a combined object.
   * @param {object} data
   */
  render(data) {
    if (!data) return;

    if ("activeScreen" in data || "isPaused" in data || "sessionMeta" in data) {
      this.renderState(data);
    }
    if ("audio" in data || "graphics" in data) {
      this.renderSettings(data);
    }
    if (data.state) {
      this.renderState(data.state);
    }
    if (data.settings) {
      this.renderSettings(data.settings);
    }
  }

  /**
   * Update the In-Game HUD and Pause overlay visibility from GameStateModel.
   * @param {{ activeSlotId: number|null, isPaused: boolean, sessionMeta: object|null }} state
   */
  renderState(state) {
    if (!state) return;

    const meta = state.sessionMeta;
    if (meta) {
      if (this.classIconEl) {
        this.classIconEl.textContent = CLASS_EMBLEMS[meta.heroClass] ?? "\u2694\ufe0f";
      }
      if (this.playerNameEl) {
        this.playerNameEl.textContent = meta.playerName;
      }
      if (this.levelEl) {
        this.levelEl.textContent = `Lv. ${meta.level}`;
      }
      if (this.metaEl) {
        this.metaEl.textContent = `${meta.heroClass} \u00b7 ${meta.difficulty} \u00b7 Slot ${state.activeSlotId ?? "-"}`;
      }
      if (this.locationEl) {
        this.locationEl.textContent = meta.location ?? "Starting Village";
      }
      if (this.sessionDetailsEl) {
        const savedLabel = this._formatTimestamp(meta.savedAt);
        this.sessionDetailsEl.textContent = `Play Time: ${meta.playTimeMinutes ?? 0} min \u00b7 Last Saved: ${savedLabel}`;
      }
      if (this.pauseSummaryEl) {
        this.pauseSummaryEl.textContent = `${meta.playerName} \u00b7 Lv. ${meta.level} ${meta.heroClass} (${meta.difficulty})`;
      }
    }

    if (this.pauseOverlayEl) {
      this.pauseOverlayEl.hidden = !state.isPaused;
    }
  }

  /**
   * Update the live HUD audio & graphics badges from SettingsModel ("settings:updated").
   * @param {{ audio?: { master: number, mute: boolean }, graphics?: { quality: string, fps: number } }} settings
   */
  renderSettings(settings) {
    if (!settings) return;

    if (settings.audio && this.audioTextEl && this.audioStatusEl) {
      const isMuted = Boolean(settings.audio.mute);
      this.audioStatusEl.classList.toggle("is-muted", isMuted);
      this.audioTextEl.textContent = isMuted
        ? "Audio MUTED"
        : `Master ${settings.audio.master}%`;
    }

    if (settings.graphics && this.graphicsTextEl) {
      this.graphicsTextEl.textContent = `${settings.graphics.quality} \u00b7 ${settings.graphics.fps} FPS`;
    }
  }

  /** @private */
  _initKeyboardPauseShortcut() {
    const doc = this.root.ownerDocument;
    doc.addEventListener("keydown", (event) => {
      if (event.key !== "Escape") return;
      if (!this.root.classList.contains("is-active")) return;

      const confirmModal = doc.getElementById("confirm-modal");
      if (confirmModal && !confirmModal.hidden) return;

      this._togglePauseHandler?.();
    });
  }

  /** @private */
  _formatTimestamp(isoString) {
    if (!isoString) return "Just now";
    const parsed = new Date(isoString);
    if (Number.isNaN(parsed.getTime())) return String(isoString);
    return parsed.toLocaleTimeString(undefined, {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
  }
}
