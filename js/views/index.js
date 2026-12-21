/**
 * @file index.js
 * @module views
 * @description View layer composition helper exporting all 7 pure View classes,
 * a lightweight DOM ScreenRouterView, and createAllViews(doc) for js/app.js DI bootstrap.
 * Component I — View Layer (Owner: Alperen).
 */

import { MainMenuView } from "./MainMenuView.js";
import { NewGameView } from "./NewGameView.js";
import { SaveLoadView } from "./SaveLoadView.js";
import { SettingsView } from "./SettingsView.js";
import { PauseMenuView } from "./PauseMenuView.js";
import { NotificationView } from "./NotificationView.js";
import { MvcInspectorView } from "./MvcInspectorView.js";

const SCREEN_LABELS = {
  "main-menu": "Main Menu",
  "new-game": "New Game",
  "save-load": "Save / Load",
  settings: "Settings",
  "in-game": "In-Game",
};

/**
 * Pure DOM screen visibility switcher driven solely by GameStateModel snapshots.
 */
export class ScreenRouterView {
  /**
   * @param {Document} doc
   */
  constructor(doc) {
    this.doc = doc;
    this.screens = Array.from(doc.querySelectorAll("[data-screen]"));
    this.badgeEl = doc.getElementById("active-screen-badge");
  }

  /**
   * Show the active screen matching state.activeScreen and update the header badge.
   * @param {{ activeScreen: string, isPaused?: boolean }} state
   */
  render(state) {
    if (!state?.activeScreen) return;

    for (const section of this.screens) {
      section.classList.toggle("is-active", section.dataset.screen === state.activeScreen);
    }

    if (this.badgeEl) {
      const baseLabel = SCREEN_LABELS[state.activeScreen] ?? state.activeScreen;
      this.badgeEl.textContent =
        state.activeScreen === "in-game" && state.isPaused
          ? `${baseLabel} (Paused)`
          : baseLabel;
    }
  }
}

/**
 * Wire the pure-CSS Light / Dark theme toggle in the top bar (zero storage usage).
 * @param {Document} doc
 */
function initThemeToggle(doc) {
  const btn = doc.getElementById("theme-toggle-btn");
  const iconEl = doc.getElementById("theme-toggle-icon");
  const labelEl = doc.getElementById("theme-toggle-label");
  if (!btn) return;

  const syncLabel = (theme) => {
    const isDark = theme === "dark";
    if (iconEl) iconEl.textContent = isDark ? "\u2600" : "\u263d";
    if (labelEl) labelEl.textContent = isDark ? "Light Mode" : "Dark Mode";
  };

  syncLabel(doc.documentElement.dataset.theme || "dark");

  btn.addEventListener("click", () => {
    const current = doc.documentElement.dataset.theme === "light" ? "light" : "dark";
    const next = current === "dark" ? "light" : "dark";
    doc.documentElement.dataset.theme = next;
    syncLabel(next);
  });
}

/**
 * Instantiate all pure View components and attach them to their DOM root nodes.
 * Called once during application bootstrap in js/app.js.
 * @param {Document} [doc=document]
 */
export function createAllViews(doc = document) {
  initThemeToggle(doc);

  const router = new ScreenRouterView(doc);
  const mainMenu = new MainMenuView(doc.getElementById("view-main-menu"));
  const newGame = new NewGameView(doc.getElementById("view-new-game"));
  const saveLoad = new SaveLoadView(doc.getElementById("view-save-load"));
  const settings = new SettingsView(doc.getElementById("view-settings"));
  const pause = new PauseMenuView(doc.getElementById("view-pause-menu"));
  const notify = new NotificationView(doc.getElementById("view-notifications"));
  const inspector = new MvcInspectorView(doc.getElementById("view-mvc-inspector"), {
    workspaceEl: doc.getElementById("workspace"),
    toggleBtnEl: doc.getElementById("inspector-toggle-btn"),
    countBadgeEl: doc.getElementById("inspector-count"),
  });

  return {
    router,
    mainMenu,
    newGame,
    saveLoad,
    settings,
    pause,
    pauseMenu: pause,
    notify,
    notification: notify,
    inspector,
    mvcInspector: inspector,
  };
}

export {
  MainMenuView,
  NewGameView,
  SaveLoadView,
  SettingsView,
  PauseMenuView,
  NotificationView,
  MvcInspectorView,
};
