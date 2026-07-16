# Spotify Clone

A static Spotify-style music player built with HTML, CSS, and vanilla JavaScript. It plays local MP3 files from the `songs/` directory using the browser Audio API.

## Features

- Playlist cards loaded from `songs/library.json`
- Playlist metadata from each folder's `info.json`
- Local MP3 playback with play/pause, previous/next, seek, volume, mute, and auto-next
- Search across playlist cards and visible song lists
- Active-song highlighting and local favorites
- Responsive layout for smaller screens

## Run Locally

The easiest option is VS Code Live Server:

1. Open this folder in VS Code.
2. Right-click `index.html`.
3. Choose **Open with Live Server**.

The workspace is configured to use port `5501`.

You can also run:

```bash
npm run dev
```

This uses `npx live-server` to host the static files on port `5501`.

## Music Data

Albums are listed in:

```text
songs/library.json
```

Each album folder should contain:

```text
songs/<album-folder>/info.json
songs/<album-folder>/cover.jpeg
songs/<album-folder>/*.mp3
```

Optional: add `songs/<album-folder>/songs.json` with a `songs` array to make track loading independent of directory listings.
