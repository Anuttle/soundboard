# 🔊 Classroom Soundboard

A one-page soundboard for the classroom: big, colorful buttons for sound
effects, plus your own sounds. It runs in any modern browser and needs no
installation.

## Built-in sound effects

✅ Correct · ❌ Wrong · 🎉 Ta-da · 🥁 Drumroll · 👏 Applause · 🔔 Attention ·
⏰ Time's up · 🚀 3-2-1 Go · ⭐ Level up · 🎺 Sad trombone · 💨 Whoosh ·
🦘 Boing · 🦗 Crickets · 🤫 Shh · 🎈 Pop

The browser generates these sounds itself with the Web Audio API, so there
are no audio files to download and no licenses to worry about.

## Using it

- Click a button, or press the key shown in its corner (1–9, 0, Q, W, …).
- **Esc** or **⏹ Stop all** stops every sound.
- The volume slider remembers your setting.

## Adding your own sounds

There are two ways:

| | **My sounds** (in the app) | **Class sounds** (in this repo) |
|---|---|---|
| How | Click **➕ Add a sound**, then choose a file or record with the microphone | Upload files to [`sounds/`](sounds/) and list them in [`sounds.json`](sounds.json) |
| Where it's saved | Only in that browser on that computer | On GitHub, so every computer gets them |
| Good for | Quick additions, recordings | Sounds you use every day |

Use ✏️ on one of your sounds to rename it, change its emoji, replace it or
delete it. See [`sounds/README.md`](sounds/README.md) for the class-sounds steps.

## Putting it online (GitHub Pages)

1. In this repository, open **Settings → Pages**.
2. Under **Build and deployment**, set **Source** to *Deploy from a branch*,
   **Branch** to `main` and the folder to `/ (root)`, then click **Save**.
3. After a minute, the soundboard is live at
   `https://anuttle.github.io/soundboard/`.

You can also download the repo and open `index.html` directly. Class sounds
from `sounds.json` only load when the page is served from a website such as
GitHub Pages, not when it's opened as a file.

## Files

- `index.html`: the page
- `style.css`: the look
- `app.js`: the sound effects and the logic for your own sounds
- `sounds.json` and `sounds/`: class sounds shared through the repo
