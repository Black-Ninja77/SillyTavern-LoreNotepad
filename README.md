# Lore Notepad — SillyTavern Extension

A minimal floating window that keeps one lorebook entry always at your fingertips. Pick a lorebook, pick an entry, and edit directly — changes auto-save after a short pause. No menus, no navigation, no extra clicks.

---

## Features

- **Floating, draggable, resizable** panel — sits on top of everything else
- **Live link** to a single lorebook entry — edits auto-save 1.5 s after you stop typing
- **Manual save** via the 💾 button
- **Slash command** `/lnote` to toggle on/off from the chat bar (Recommend you make a QR script to toggle)
- Position and size are remembered across page reloads
- Uses ST's own dark-mode CSS variables so it blends with any theme

---

## Installation

### Method A — Install via SillyTavern's built-in installer (recommended)

If you've uploaded this to GitHub:

1. Open **Extensions** panel (the stacked-blocks icon)
2. Click **Install Extension**
3. Paste your GitHub repo URL
4. Click **Install**

### Method B — Manual (local)

1. Copy the `lore-notepad` folder into:
   ```
   SillyTavern/data/<your-username>/extensions/third-party/lore-notepad
   ```
   *(If you used "Install for all users", drop it into `SillyTavern/public/scripts/extensions/third-party/lore-notepad` instead.)*
2. Restart SillyTavern (or reload the page)
3. The extension loads automatically — no extra toggle needed

---

## Usage

| Action | How |
|--------|-----|
| Open / toggle panel | `/lnote` in the chat bar |
| Force open | `/lnote on` |
| Hide | `/lnote off` |
| Pick a lorebook | Use the **Lorebook** dropdown |
| Pick an entry | Use the **Entry** dropdown |
| Edit content | Type in the textarea |
| Auto-save | Fires 1.5 s after you stop typing |
| Save immediately | Click 💾 |

### Entry display name
The **Entry** dropdown label shows (in order of preference): the entry's **Comment**, its first **Key**, or `Entry #N`.

---

## Notes

- The extension only edits the **Content** field of a lorebook entry — keys, insertion depth, and other settings are untouched.
- The lorebook list refreshes every time you open the panel, so newly created lorebooks appear right away.
- If SillyTavern ever changes its `/api/worldinfo/` endpoints, the save/load functions at the top of `index.js` are the only part that needs updating.

---

## Troubleshooting

**Dropdowns are empty / "no entries found"**
Make sure you have at least one lorebook created in ST. If the API call fails, open the browser console (F12) — errors will appear with the `[LoreNotepad]` prefix.

**`/lnote` command not found**
The slash command uses `SlashCommandParser`. If it fails silently, confirm your ST version is 1.12+ (the parser API has been stable since then).

**Panel appears off-screen**
Clear `lore-notepad-panel` from `localStorage` in the browser console:
```js
localStorage.removeItem('lore-notepad-panel');
```
Then reload.
