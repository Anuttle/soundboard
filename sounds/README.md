# Class sounds

Put your own audio files (MP3, WAV, OGG or M4A) in this folder to give every
computer that opens the soundboard the same extra buttons.

1. Upload the file here. On GitHub: open this `sounds` folder, then
   **Add file → Upload files**.
2. Open `sounds.json` (in the main folder), click the pencil to edit it, and
   add a line for the file. For example:

```json
{
  "sounds": [
    { "name": "Good job!", "emoji": "👍", "file": "good-job.mp3" },
    { "name": "Clean-up song", "emoji": "🧹", "file": "cleanup.mp3" }
  ]
}
```

- `file` is the file name exactly as it appears in this folder.
- `name` is the button label. `emoji` is optional.
- Put a comma between entries, but not after the last one.

Only upload sounds you're allowed to share. If the repository is public,
anyone can download them.
