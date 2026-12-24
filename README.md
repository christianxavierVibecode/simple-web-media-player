# Simple Web Media Player

Pemutar video lokal berbasis Svelte 5 + Vite. File video tidak diunggah ke server; semua diproses di browser lewat object URL.

## Jalankan

```bash
npm install
npm run dev
```

Build produksi:

```bash
npm run build
npm run preview
```

## Struktur

- `src/App.svelte` — seluruh UI dan logika player.
- `src/lib/media.js` — helper format waktu, ukuran file, validasi file, dan pembacaan durasi video.
- `src/app.css` — style aplikasi.
- `public/logo 1.png` — poster default.
- `legacy/index.html` — salinan versi vanilla asli sebelum migrasi.

## Shortcut

| Tombol | Aksi |
| --- | --- |
| Space / K | Play / pause |
| ← / → | Mundur / maju 5 detik |
| J / L | Mundur / maju 10 detik |
| ↑ / ↓ | Volume +/− 0.05 |
| M | Mute / unmute |
| 0–9 | Lompat ke 0%–90% durasi |
| Shift+0 | Prompt playback speed custom |
| Shift+1 / 2 / 3 | Speed 1x / 2x / 3x |
| Shift+N / P | Video berikutnya / sebelumnya |
| F atau Ctrl+F | Toggle fullscreen |
| Ctrl+O | Buka file video |
| Ctrl+D | Kosongkan playlist (dengan konfirmasi) |
