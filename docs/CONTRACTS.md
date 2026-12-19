# Group 2 — Frozen MVC Interface Contracts (Model ↔ Controller ↔ View)

> **Owner:** Aybars (Component III — Model & Testing Lead)  
> **Purpose:** Technical integration contract for Ahmet (Controller layer) and Alperen (View layer) so all three layers can be developed in parallel with zero signature mismatches.

---

## 1. EventEmitter Event Channels (`js/core/EventEmitter.js`)

```js
import { EventEmitter } from "./core/EventEmitter.js";
const bus = new EventEmitter(); // default maxTraceSize = 30
```

| Event Name | Emitter | Payload Shape | Consumed By (View) |
|---|---|---|---|
| `state:changed` | `GameStateModel` | `GameStateSnapshot` | `MainMenuView`, `NewGameView`, `PauseMenuView`, Screen Router |
| `settings:updated` | `SettingsModel` | `SettingsSnapshot` | `SettingsView`, `PauseMenuView` (HUD audio) |
| `saves:updated` | `SaveSlotModel` | `Array<SaveRecord \| null>` (length 4) | `SaveLoadView`, `MainMenuView`, `NewGameView` |
| `mvc:trace` | `EventEmitter.trace()` | `{ id, timestamp, layer, message, meta }` | `MvcInspectorView` |
| `mvc:trace:cleared` | `EventEmitter.clearTrace()` | `{ clearedAt }` | `MvcInspectorView` |
| `error:occurred` | Controllers (optional) | `{ name, message, field? }` | `NotificationView` |

### `EventEmitter` API
- `bus.on(event, fn)` → returns unsubscribe function `() => void`
- `bus.off(event, fn)`
- `bus.once(event, fn)` → returns unsubscribe function
- `bus.emit(event, payload)` → returns count of notified listeners
- `bus.trace(layer, message, meta?)` — `layer` ∈ `"VIEW" | "CONTROLLER" | "MODEL" | "ERROR"`
- `bus.getTraceHistory()` → read-only array copy (RingBuffer max 30)
- `bus.clearTrace()`

---

## 2. Model Constructors & Dependency Injection (`js/app.js` — Ahmet)

```js
import { EventEmitter } from "./core/EventEmitter.js";
import { GameStateModel } from "./models/GameStateModel.js";
import { SettingsModel } from "./models/SettingsModel.js";
import { SaveSlotModel } from "./models/SaveSlotModel.js";
import { seedAll } from "./models/seedData.js";

const bus = new EventEmitter();
const gameState = new GameStateModel(bus);
const settings = new SettingsModel(bus);
const saveSlots = new SaveSlotModel(bus);
```

- All three models automatically use browser `localStorage` under keys `g2_game_state`, `g2_settings_v1`, `g2_save_slots_v1`.
- On first launch with empty `localStorage`, Slots 1 & 2 are auto-seeded (`Aldric_01`, `Lyra_Mage`) and default settings are initialized.
- Calling `seedAll({ gameState, settings, saveSlots })` resets all models cleanly for the **"Demo Verisini Sıfırla"** button.

---

## 3. Model Method Signatures & Snapshots

### 3.1 `GameStateModel` (`js/models/GameStateModel.js`)
Valid `SCREENS` enum (exported from `validators.js` and `GameStateModel.js`):
`"main-menu" | "new-game" | "save-load" | "settings" | "in-game"`

Snapshot shape:
```json
{
  "activeScreen": "main-menu",
  "previousScreen": null,
  "activeSlotId": null,
  "isPaused": false,
  "sessionMeta": null
}
```

Methods:
- `getSnapshot()` → `GameStateSnapshot`
- `setScreen(screenName)` → emits `state:changed` · throws `ValidationError` on invalid screen or `"in-game"` without active session
- `startSession(saveRecord)` → switches to `"in-game"`, `isPaused: false`, emits `state:changed` · throws `CorruptedSaveError` if save is invalid
- `updateSessionMeta(saveRecord)` → updates active HUD metadata after Quick Save, emits `state:changed`
- `endSession()` → clears active session, returns to `"main-menu"`, emits `state:changed`
- `togglePause()` → flips `isPaused`, emits `state:changed` · throws `ValidationError` if no active session or not on `"in-game"`
- `setPaused(boolean)` → explicit pause setter with same session guards
- `reset()` → restores defaults, emits `state:changed`

### 3.2 `SettingsModel` (`js/models/SettingsModel.js`)
Snapshot shape:
```json
{
  "audio": { "master": 80, "music": 65, "sfx": 75, "mute": false },
  "graphics": { "resolution": "1920x1080", "quality": "High", "fps": 60 },
  "keybindings": {
    "Move Forward": "W",
    "Move Backward": "S",
    "Move Left": "A",
    "Move Right": "D",
    "Jump": "Space",
    "Sprint": "Shift",
    "Interact": "E",
    "Pause": "Escape"
  }
}
```

Allowed values:
- `channel`: `"master" | "music" | "sfx"`
- `volume`: integer `0..100`
- `resolution`: `"1280x720" | "1920x1080" | "2560x1440" | "3840x2160"`
- `quality`: `"Low" | "Medium" | "High" | "Ultra"`
- `fps`: `30 | 60 | 120 | 144`

Methods:
- `getSnapshot()` → `SettingsSnapshot`
- `updateAudio(channel, value)` → emits `settings:updated` · throws `RangeError` (volume out of 0..100) or `ValidationError` (invalid channel)
- `toggleMute(explicitBool?)` → emits `settings:updated`
- `updateGraphics({ resolution?, res?, quality?, fps? })` → emits `settings:updated` · throws `ValidationError`
- `rebindKey(action, newKey)` → emits `settings:updated` · throws `KeybindConflictError` (duplicate key) or `ValidationError` (unknown action / empty key)
- `resetDefaults()` / `reset()` → restores default settings, emits `settings:updated`

### 3.3 `SaveSlotModel` (`js/models/SaveSlotModel.js`)
`SaveRecord` shape (Slots array has fixed length `4`, index `slotId - 1` holds `SaveRecord | null`):
```json
{
  "schemaVersion": 1,
  "slotId": 1,
  "playerName": "Aldric_01",
  "difficulty": "Normal",
  "heroClass": "Warrior",
  "level": 12,
  "playTimeMinutes": 145,
  "location": "Ironhold Citadel",
  "savedAt": "2026-12-10T18:30:00.000Z"
}
```

Allowed values:
- `slotId`: integer `1..4`
- `playerName`: regex `^[a-zA-Z0-9_]{3,20}$`
- `difficulty`: `"Easy" | "Normal" | "Hard"`
- `heroClass`: `"Warrior" | "Mage" | "Rogue"`

Methods:
- `getAllSlots()` / `getSnapshot()` → `Array<SaveRecord | null>` (length 4)
- `getSlot(slotId)` → `SaveRecord | null`
- `getLatest()` → most recent `SaveRecord | null` (for "Continue")
- `createSave({ slotId, playerName, difficulty, heroClass, level?, playTimeMinutes?, location? })` → emits `saves:updated`, returns `SaveRecord` · throws `ValidationError`
- `quickSave(slotId, patch?)` → updates timestamp & optional progress, emits `saves:updated`, returns `SaveRecord` · throws `CorruptedSaveError` if empty
- `loadSlot(slotId)` → returns `SaveRecord` · throws `CorruptedSaveError` if empty or invalid
- `deleteSlot(slotId)` → sets slot to `null`, emits `saves:updated`, returns `true` · throws `CorruptedSaveError` if already empty
- `exportSlot(slotId)` → returns pretty JSON string · throws `CorruptedSaveError` if empty
- `importJson(rawJson, targetSlotId?)` → parses & validates JSON, saves slot, emits `saves:updated`, returns `SaveRecord` · throws `CorruptedSaveError` on malformed JSON or invalid schema (protects existing slots)
- `resetToSeed()` → restores 2 sample saves, emits `saves:updated`

---

## 4. Custom Error Classes (`js/models/validators.js`)

Controllers should wrap all Model calls in `try/catch` and route `err.message` to `NotificationView.showError(err.message)`:

| Error Class | Extra Properties | Typical Trigger |
|---|---|---|
| `ValidationError` | `err.field` (e.g. `"playerName"`) | Short/invalid player name, invalid screen, pause without session, invalid graphics |
| `KeybindConflictError` | `err.action`, `err.key`, `err.conflictingAction` | Assigning an already-used key to another action |
| `CorruptedSaveError` | `err.details` | Malformed JSON import, missing save fields, loading/deleting/exporting empty slot |
| `RangeError` (built-in) | — | Audio volume `< 0`, `> 100`, `NaN`, or non-integer |
