# Ironhold Chronicles — Game Menu System (MVC)

**TED University · SENG 315 & SENG 451 (Software Architecture) · Fall 2026 · Homework III**  
**Group 2** — Strict Observer-Backed **Model–View–Controller (MVC)** Prototype

---

## Live Deployment & Repository Links

| Resource | Link / Status |
|---|---|
| **GitHub Repository** | https://github.com/aybarsDevHope/group2-game-menu-mvc |
| **Primary Live URL (Netlify)** | https://seng315-group2-game-menu-mvc.netlify.app/ |
| **Backup Live Mirror (GitHub Pages)** | *(Enabled on `main` release — Aybars / Ahmet)* |

---

## Team & MVC Component Ownership

| Member | Student ID | Assigned MVC Component | Branch | Primary Directories |
|---|---|---|---|---|
| **Alperen YILDIZ** (`@Alperen115`) | 19922735402 | Component I — **View Layer** (HTML5/CSS3/DOM Views & MVC Inspector) | `feat/view-alperen` | `index.html`, `css/`, `js/views/`, `netlify.toml`, `docs/screenshots/` |
| **Ahmet Mert KOÇ** (`@amertkoc`) | 10120192400 | Component II — **Controller Layer** (ES6 Controllers, `app.js` DI & Diagrams) | `feat/controller-ahmet` | `js/controllers/`, `js/app.js`, `docs/diagrams/` |
| **Aybars ALPER** (`@aybarsDevHope`) | 10208525014 | Component III — **Model Layer** (State, Observer, Validation, `localStorage` & Tests) | `feat/model-aybars` | `js/core/`, `js/models/`, `tests/`, `docs/CONTRACTS.md`, `README.md` |

---

## Architectural Philosophy (Observer-Backed MVC)

Every user interaction follows a strict one-way architectural cycle with zero cross-layer leakage:

```text
[User] -> [View (bind*)] -> [Controller (try/catch + trace)] -> [Model (validate + localStorage)]
                                                                             |
                                               [View (render)] <- [EventEmitter (Observer)]
```

- **Strict Layer Purity Rules** (verified automatically by `tests/mvc.test.js`):
  - **Model & Core (`js/core/`, `js/models/`)**: Zero browser DOM calls (`document`, `window`, `querySelector`, `innerHTML`). Publishes immutable deep-cloned snapshots via `EventEmitter` (`state:changed`, `settings:updated`, `saves:updated`, `mvc:trace`).
  - **View (`js/views/`)**: Zero `localStorage`, zero `JSON.parse`, zero direct Model imports. Pure `render(snapshot)` and `bind*(handler)` callbacks only.
  - **Controller (`js/controllers/`)**: Zero direct DOM queries or HTML strings. Coordinates View callbacks, invokes Model methods, logs `mvc:trace` steps, and routes custom domain errors (`ValidationError`, `KeybindConflictError`, `CorruptedSaveError`, `RangeError`) to `NotificationView`.

---

## Project Structure

```text
group2-game-menu-mvc/
├── index.html                      # Application shell & 5 menu screen roots + MVC Inspector
├── css/
│   └── styles.css                  # Responsive Light/Dark RPG game menu theme
├── js/
│   ├── core/
│   │   └── EventEmitter.js         # Observer/Pub-Sub bus + 30-entry mvc:trace ring buffer
│   ├── models/
│   │   ├── validators.js           # Domain rules & custom error classes
│   │   ├── seedData.js             # localStorage keys, 2 demo saves, defaults & seedAll()
│   │   ├── GameStateModel.js       # 5-screen routing, active session & pause rules
│   │   ├── SettingsModel.js        # Audio (0-100 + mute), graphics & unique keybindings
│   │   └── SaveSlotModel.js        # 4-slot CRUD, JSON export/import & persistence
│   ├── views/                      # Pure DOM Views (MainMenu, NewGame, SaveLoad, Settings, Pause, Notification, MvcInspector)
│   ├── controllers/                # Workflow Controllers (App, NewGame, SaveLoad, Settings)
│   └── app.js                      # Dependency Injection bootstrap
├── tests/
│   └── mvc.test.js                 # Node built-in test suite (TC-01..TC-10, Controller integration & 3-layer purity)
├── docs/
│   ├── CONTRACTS.md                # Frozen MVC event, snapshot, and Model API contracts
│   └── diagrams/                   # Light-theme MVC component & sequence diagrams (Ahmet)
├── package.json
└── README.md
```

---

## Local Setup & Quick Start

> **Requirements:** Node.js v20+ (native ES6 modules and `node:test` — zero external `npm install` dependencies required).

### 1. Run the Automated MVC Test Suite
```bash
npm test
# or directly:
node --test tests/mvc.test.js
```

### 2. Serve Locally in the Browser
ES6 modules require an HTTP server (opening `index.html` over `file://` triggers browser CORS restrictions):
```bash
npm run dev
# starts static server at http://localhost:5173
```

---

## Automated Test Coverage Summary (`tests/mvc.test.js`)

| Test ID | Layer | Scenario Verified |
|---|---|---|
| **TC-01** | Model | Empty `localStorage` auto-seeds 2 sample saves (Slots 1 & 2) and default settings |
| **TC-02** | Model / Validation | Empty, `<3`-char (`"ab"`), or special-symbol player names throw `ValidationError` |
| **TC-03** | Model / Validation | Assigning already-bound key (`W`) to `"Jump"` throws `KeybindConflictError` and preserves old key |
| **TC-04** | Model / Validation | Out-of-range audio volume (`150`, `-5`) throws `RangeError` without corrupting state/storage |
| **TC-05** | Storage / Error | Importing malformed JSON (`"{bad_json"`) throws `CorruptedSaveError` and protects existing slots |
| **TC-06** | Observer | `SettingsModel.updateAudio("master", 65)` emits `settings:updated` with zero DOM dependency |
| **TC-07** | Flow | Creating New Game (`"Knight01"`, `Hard`, Slot 3) persists Slot 3 and starts active in-game session |
| **TC-08** | Flow | Loading Slot 1 starts session; deleting Slot 2 permanently removes it from storage |
| **TC-09** | Observer / Inspector | `EventEmitter.trace()` emits ordered `[VIEW] -> [CONTROLLER] -> [MODEL] -> [VIEW]` capped at 30 entries |
| **TC-10** | Persistence (F5) | New game, audio, graphics, and keybind updates survive simulated page refresh via storage |
| **Extra** | Integration & Purity | Full Controller + Model + Observer mock-View tests, corrupted storage auto-recovery, and static 3-layer MVC purity verification |

---

## Interface Contracts

See [docs/CONTRACTS.md](./docs/CONTRACTS.md) for the complete frozen event channels, snapshot schemas, method signatures, and error classes shared across all three MVC layers.
