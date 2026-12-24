<div align="center">

  <img src="public/android-chrome-512x512.png" alt="Simple Web Media Player logo" width="110" height="110" />

# Simple Web Media Player

**A local-first video player for your browser — playlists, resume, and keyboard controls with zero uploads.**  
 _Drop in local videos, keep everything on your device, and pick up where you left off._

  <p align="center">
    <img src="https://img.shields.io/badge/Svelte-5-FF3E00?style=flat-square&logo=svelte&logoColor=white" alt="Svelte 5" />
    <img src="https://img.shields.io/badge/Vite-7-646CFF?style=flat-square&logo=vite&logoColor=white" alt="Vite 7" />
    <img src="https://img.shields.io/badge/Tailwind_CSS-v4-38B2AC?style=flat-square&logo=tailwindcss&logoColor=white" alt="Tailwind CSS v4" />
    <img src="https://img.shields.io/badge/JavaScript-ES_Modules-F7DF1E?style=flat-square&logo=javascript&logoColor=black" alt="JavaScript ES Modules" />
    <img src="https://img.shields.io/badge/IndexedDB-Resume-3B82F6?style=flat-square" alt="IndexedDB Resume" />
    <img src="https://img.shields.io/badge/Local_Only-No_Upload-6199F6?style=flat-square" alt="Local Only, No Upload" />
  </p>

</div>

---

## 📸 1. Preview & Demo

Simple Web Media Player is a browser-based local video player built with Svelte 5 and Vite. Open the page, add videos from your device, and play them directly from local object URLs — no server, no upload, and no installation.

<p align="center">
  <a href="https://github.com/user-attachments/assets/b58c69c8-d4a2-44a7-8389-5a28aaacdc52">
    <img src="docs/preview.png" alt="Simple Web Media Player playing a local video with the playlist sidebar open" width="90%" />
  </a>
</p>

_Click the preview to open the 51-second demo recording (`docs/FootageVideo.mp4`)._ The recording shows the empty state, a six-video playlist, the shortcut cheat sheet, playback in progress, and the resume notification.

<!-- TODO: Replace the local MP4 link with a YouTube or GitHub user-attachments URL so the demo plays inline on GitHub. -->

---

## 💡 2. Why Simple Web Media Player?

Online players usually ask you to upload your files, while desktop players need an installation. Simple Web Media Player keeps playback inside the browser tab and leaves your videos where they are.

| Conventional Setup                                           | Simple Web Media Player Solution                                                                                                                            |
| :----------------------------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Upload files to a remote server, or install a desktop app    | **Zero-install, local-only**: open the page, pick or drag in videos, and play them from object URLs on your device.                                         |
| Reopen a video and start over from 00:00                     | **Automatic resume**: the last filename and position are stored in IndexedDB; loading the same file again continues 10 seconds before the stop.             |
| Bare `<video>` controls with no queue                        | **Playlist + playback controls**: duration and size metadata, per-item play/remove, loop, auto-play next, and 0.25x–2x or custom speed.                     |
| Mouse-driven controls with hidden shortcuts                  | **Keyboard-first**: shortcuts for playback, seeking, speed, fullscreen, and more, plus an in-app cheat sheet on `Ctrl + /`.                                 |
| Default browser UI that ignores focus and motion preferences | **Thoughtful interface**: responsive dark "projection room" styling from Tailwind CSS v4 tokens, visible focus rings, 44px targets, reduced-motion support. |

---

## ✨ 3. Key Features

- 🎞️ **Local playback & drag-and-drop** — Add multiple videos with **Open** or by dropping files anywhere on the page. Files are validated as video by MIME type or extension (`MP4`, `WebM`, `OGG`, `MKV`, `MOV`, `M4V`); actual codec support depends on the browser. Files never leave the device.
- 📋 **Playlist sidebar** — Shows each video's name, size, and duration, with a count badge, per-item play/remove buttons, and total duration in the footer. Active items are highlighted; empty states and a loading overlay cover queue setup.
- 🎛️ **Complete playback controls** — Play/pause, seek bar with elapsed and total time, mute and volume slider, loop toggle, **Auto-play next**, **Keep loop** (when Loop is on, repeat the current video before advancing), and playback speed presets from `0.25x` to `2x` plus a custom prompt.
- ⏯️ **Resume where you stopped** — The active filename, position, duration, and update time are saved to IndexedDB (`database: simple-media-player`, `store: resume`, record `id: last`). Saves happen every 5 seconds while playing, when the tab becomes hidden, on `pagehide`, and on `beforeunload` with the browser's native leave confirmation.
- 🔁 **Filename-based restore** — The playlist starts empty on each visit. When a loaded file matches the saved filename, the player waits for metadata, seeks to `min(savedPosition, duration - 1)`, and shows a brief `Melanjutkan …` notice. A different filename plays from 00:00 while the record waits; resume is applied once per filename per session.
- ⌨️ **Keyboard-first workflow** — Control playback without leaving the keyboard and open the native shortcut dialog with `Ctrl + /` or the **Shortcuts** button. `Esc` or a click outside the panel closes it.
- 📱 **Responsive and accessible** — Single-column layout on small screens, a sticky playlist sidebar on desktop, semantic native buttons, ARIA labels and states, `prefers-reduced-motion` handling, and touch targets of at least 44px.
- 🧱 **Token-driven design** — Colors, typography, radii, and surfaces follow the `devReferences/DESIGN.md` "Midnight cinema projection room" system through Tailwind CSS v4 `@theme` tokens, with Phosphor icons throughout.

<details>
<summary><strong>Keyboard shortcuts</strong> (also listed in the in-app cheat sheet)</summary>

| Keys              | Action                                 |
| ----------------- | -------------------------------------- |
| `Space` / `K`     | Play / pause                           |
| `←` / `→`         | Seek backward / forward 5 seconds      |
| `J` / `L`         | Seek backward / forward 10 seconds     |
| `↑` / `↓`         | Volume +/− 0.05                        |
| `M`               | Mute / unmute                          |
| `0`–`9`           | Jump to 0%–90% of the duration         |
| `Shift + 0`       | Prompt for a custom playback speed     |
| `Shift + 1/2/3`   | Playback speed 1x / 2x / 3x            |
| `Shift + N` / `P` | Next / previous video                  |
| `F` or `Ctrl + F` | Toggle fullscreen                      |
| `Ctrl + O`        | Open video files                       |
| `Ctrl + D`        | Clear the playlist (with confirmation) |
| `Ctrl + /`        | Open / close the shortcut cheat sheet  |
| `Esc`             | Close the shortcut cheat sheet         |

</details>

---

## 🛠️ 4. Tech Stack

| Layer          | Technology                                                                |
| :------------- | :------------------------------------------------------------------------ |
| **Framework**  | Svelte 5 (`svelte` ^5.45.6)                                               |
| **Build tool** | Vite 7 (`vite` ^7.2.4) with `@sveltejs/vite-plugin-svelte`                |
| **Styling**    | Tailwind CSS v4 (`tailwindcss` ^4.3.5, `@tailwindcss/vite` ^4.3.5)        |
| **Icons**      | `phosphor-svelte` ^3.1.1                                                  |
| **Storage**    | Browser IndexedDB via the native API                                      |
| **Language**   | JavaScript (ES modules)                                                   |
| **Fonts**      | Inter and Space Mono via Google Fonts, with system fallbacks in `app.css` |

---

## 📁 5. Project Structure

```text
.
├── docs/
│   ├── FootageVideo.mp4      # demo recording
│   └── preview.png           # README preview image
├── legacy/
│   └── index.html            # pre-migration single-file vanilla player
├── public/                   # poster, favicons, and web app manifest
├── src/
│   ├── App.svelte            # player UI, state, controls, shortcuts, resume flow
│   ├── app.css               # Tailwind v4 theme, base and component styles
│   ├── main.js               # Svelte mount entry point
│   └── lib/
│       ├── media.js          # time/size formatting, validation, duration probing
│       └── resumeStore.js    # IndexedDB read/write/delete helpers
├── index.html                # HTML shell and font links
├── package.json              # scripts and dependencies
├── vite.config.js            # Vite + Svelte + Tailwind plugins
└── svelte.config.js          # Svelte preprocessor config
```

---

## 🚀 6. Getting Started

### Prerequisites

- Node.js `^20.19.0` or `>=22.12.0` (required by Vite 7)
- npm
- A modern browser with HTML5 video playback and IndexedDB support

### Installation & Development

```sh
# 1. Clone the repository (replace the placeholder with your remote URL)
git clone <repository-url>
cd simple-web-media-player

# 2. Install dependencies
npm install

# 3. Start the development server
npm run dev
```

Open the URL printed by Vite (by default `http://localhost:5173` when the port is free), then click **Open** or drop video files onto the page.

<!-- TODO: Replace <repository-url> and the directory name with the final remote and repository name. -->

### Production Build

```sh
# Build for production (outputs to dist/)
npm run build

# Serve the production build locally
npm run preview
```

---

## 📄 7. License & Author

<!-- TODO: Add a LICENSE file and confirm the license before publishing. -->

License information has not been added to this repository yet.

<!-- TODO: Add author name, GitHub profile, and website links. -->

Author information has not been added yet.
