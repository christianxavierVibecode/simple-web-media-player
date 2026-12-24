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
- `src/lib/resumeStore.js` — penyimpanan dan pembacaan posisi terakhir video di IndexedDB.
- `src/app.css` — style aplikasi.
- `public/backDropIcon.webp` — poster default.
- `legacy/index.html` — salinan versi vanilla asli sebelum migrasi.

## Alur penyimpanan & resume posisi

Saat user menutup atau meninggalkan halaman, aplikasi menyimpan nama file video aktif dan posisi terakhir ke IndexedDB (`database: simple-media-player`, `store: resume`, record `id: last`). Posisi yang disimpan adalah `max(0, floor(currentTime - 10))` detik.

Saat aplikasi dibuka kembali, playlist kosong. Ketika user menambahkan file lokal dan memutar video, aplikasi mencocokkan nama file dengan record terakhir:

- Nama sama: video dilanjutkan dari posisi tersimpan (setelah metadata siap).
- Nama berbeda: video diputar dari awal; record tetap menunggu file dengan nama yang cocok.
- Resume hanya diterapkan sekali per sesi untuk nama file tersebut.

```mermaid
flowchart TD
    A[User membuka aplikasi] --> B[Playlist kosong]
    B --> C[User menambahkan video lokal]
    C --> D[User memilih dan memutar video]
    D --> E{Record resume ada di IndexedDB?}
    E -- Tidak --> F[Putar dari awal]
    E -- Ya --> G{Nama file sama dengan record?}
    G -- Tidak --> F
    G -- Ya --> H[Seek ke posisi tersimpan setelah metadata siap]
    H --> I[Tandai resume sudah diterapkan di sesi ini]
    I --> J[Video diputar dari posisi tersimpan]
    F --> J
    J --> K[User menonton, misalnya berhenti di 1:20:02]
    K --> L[User menutup atau meninggalkan halaman]
    L --> M[Beforeunload menampilkan konfirmasi native]
    L --> N[Pagehide / visibility hidden menyimpan cadangan]
    M --> O[Hitung posisi = max 0, currentTime - 10 detik]
    N --> O
    O --> P[Simpan name + position + duration ke IndexedDB]
    P --> Q[Record terakhir tersimpan]
    Q --> A
```

Catatan: popup saat menutup tab memakai dialog konfirmasi native browser. Browser modern tidak mengizinkan teks custom berisi nama file atau durasi di dialog tersebut. Detail resume ditampilkan sebagai notifikasi kecil di aplikasi saat video berhasil dilanjutkan. Penyimpanan juga dilakukan berkala tiap 5 detik saat video diputar dan saat halaman disembunyikan, karena operasi IndexedDB bersifat async dan tidak dijamin selesai setelah halaman ditutup.

## Shortcut

| Tombol          | Aksi                                   |
| --------------- | -------------------------------------- |
| Space / K       | Play / pause                           |
| ← / →           | Mundur / maju 5 detik                  |
| J / L           | Mundur / maju 10 detik                 |
| ↑ / ↓           | Volume +/− 0.05                        |
| M               | Mute / unmute                          |
| 0–9             | Lompat ke 0%–90% durasi                |
| Shift+0         | Prompt playback speed custom           |
| Shift+1 / 2 / 3 | Speed 1x / 2x / 3x                     |
| Shift+N / P     | Video berikutnya / sebelumnya          |
| F atau Ctrl+F   | Toggle fullscreen                      |
| Ctrl+O          | Buka file video                        |
| Ctrl+D          | Kosongkan playlist (dengan konfirmasi) |
