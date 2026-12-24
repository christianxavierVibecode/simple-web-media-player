<script>
  import { onMount, tick } from 'svelte';
  import CaretDownIcon from 'phosphor-svelte/lib/CaretDownIcon';
  import CircleNotchIcon from 'phosphor-svelte/lib/CircleNotchIcon';
  import CornersOutIcon from 'phosphor-svelte/lib/CornersOutIcon';
  import FilmStripIcon from 'phosphor-svelte/lib/FilmStripIcon';
  import FolderOpenIcon from 'phosphor-svelte/lib/FolderOpenIcon';
  import InfoIcon from 'phosphor-svelte/lib/InfoIcon';
  import KeyboardIcon from 'phosphor-svelte/lib/KeyboardIcon';
  import posterUrl from './assets/backDropIcon.webp';
  import ListBulletsIcon from 'phosphor-svelte/lib/ListBulletsIcon';
  import PauseIcon from 'phosphor-svelte/lib/PauseIcon';
  import PlayIcon from 'phosphor-svelte/lib/PlayIcon';
  import RepeatIcon from 'phosphor-svelte/lib/RepeatIcon';
  import SpeakerHighIcon from 'phosphor-svelte/lib/SpeakerHighIcon';
  import SpeakerLowIcon from 'phosphor-svelte/lib/SpeakerLowIcon';
  import SpeakerXIcon from 'phosphor-svelte/lib/SpeakerXIcon';
  import TrashIcon from 'phosphor-svelte/lib/TrashIcon';
  import UploadSimpleIcon from 'phosphor-svelte/lib/UploadSimpleIcon';
  import XIcon from 'phosphor-svelte/lib/XIcon';
  import {
    formatDuration,
    formatSize,
    formatTime,
    getVideoDuration,
    isVideoFile,
  } from './lib/media.js';
  import { getLastResume, saveLastResume } from './lib/resumeStore.js';

  const BATCH_SIZE = 5;
  const RATE_OPTIONS = [
    '0.25',
    '0.5',
    '0.75',
    '1',
    '1.25',
    '1.5',
    '1.75',
    '2',
  ];

  const SHORTCUTS = [
    { keys: ['Space', 'K'], action: 'Play / pause' },
    { keys: ['←', '→'], action: 'Mundur / maju 5 detik' },
    { keys: ['J', 'L'], action: 'Mundur / maju 10 detik' },
    { keys: ['↑', '↓'], action: 'Volume +/− 0.05' },
    { keys: ['M'], action: 'Mute / unmute' },
    { keys: ['0–9'], action: 'Lompat ke 0%–90% durasi' },
    { keys: ['Shift+0'], action: 'Prompt playback speed custom' },
    { keys: ['Shift+1', 'Shift+2', 'Shift+3'], action: 'Speed 1x / 2x / 3x' },
    { keys: ['Shift+N', 'Shift+P'], action: 'Video berikutnya / sebelumnya' },
    { keys: ['F', 'Ctrl+F'], separator: 'atau', action: 'Toggle fullscreen' },
    { keys: ['Ctrl+O'], action: 'Buka file video' },
    { keys: ['Ctrl+D'], action: 'Kosongkan playlist (dengan konfirmasi)' },
  ];

  let nextId = 0;

  let videoEl = $state(null);
  let filePickerEl = $state(null);
  let shortcutsDialogEl = $state(null);

  let playlist = $state([]);
  let currentIndex = $state(-1);
  let currentTime = $state(0);
  let duration = $state(0);
  let isPlaying = $state(false);
  let isMuted = $state(false);
  let volume = $state(1);
  let isLoop = $state(false);
  let autoNext = $state(true);
  let keepLoop = $state(false);
  let playbackRate = $state(1);
  let rateValue = $state('1');
  let fileInfo = $state('-');
  let loadingVisible = $state(false);
  let loadingText = $state('Memuat video...');
  let dragActive = $state(false);
  let resumeNotice = $state('');
  let pendingResume = $state(null);

  let resumeNoticeTimer = null;
  let lastSavedKey = '';
  let loadToken = 0;
  const appliedResumeNames = new Set();

  const resumeReady = getLastResume()
    .then((record) => {
      pendingResume = record;
    })
    .catch((error) => {
      console.warn('Gagal membaca resume dari IndexedDB:', error);
      pendingResume = null;
    });

  const currentTrack = $derived(
    currentIndex >= 0 ? (playlist[currentIndex] ?? null) : null
  );

  const totalDuration = $derived(
    playlist.reduce(
      (sum, track) =>
        sum + (Number.isFinite(track.duration) ? track.duration : 0),
      0
    )
  );

  const seekPercent = $derived(
    Number.isFinite(duration) && duration > 0
      ? Math.min(100, Math.max(0, (currentTime / duration) * 100))
      : 0
  );

  const seekValue = $derived(Math.round(seekPercent * 10));

  const volumePercent = $derived(Math.round(volume * 100));

  onMount(() => {
    const backupTimer = setInterval(() => {
      if (videoEl && !videoEl.paused) persistResume();
    }, 5000);

    return () => {
      clearInterval(backupTimer);
      clearTimeout(resumeNoticeTimer);

      for (const track of playlist) {
        URL.revokeObjectURL(track.url);
      }
    };
  });

  function showLoading(text = 'Memuat video...') {
    loadingText = text;
    loadingVisible = true;
  }

  function hideLoading() {
    loadingVisible = false;
  }

  function openPicker() {
    filePickerEl?.click();
  }

  function openShortcuts() {
    if (!shortcutsDialogEl || shortcutsDialogEl.open) return;
    shortcutsDialogEl.showModal();
  }

  function closeShortcuts() {
    if (shortcutsDialogEl?.open) shortcutsDialogEl.close();
  }

  function toggleShortcuts() {
    if (shortcutsDialogEl?.open) closeShortcuts();
    else openShortcuts();
  }

  function handleDialogClick(event) {
    if (event.target === shortcutsDialogEl) closeShortcuts();
  }

  function waitForMetadata(element, timeoutMs = 8000) {
    if (element.readyState >= 1) return Promise.resolve(true);

    return new Promise((resolve) => {
      let settled = false;

      const finish = (ok) => {
        if (settled) return;
        settled = true;
        element.removeEventListener('loadedmetadata', onLoaded);
        element.removeEventListener('error', onError);
        clearTimeout(timer);
        resolve(ok);
      };

      const onLoaded = () => finish(true);
      const onError = () => finish(false);
      const timer = setTimeout(() => finish(false), timeoutMs);

      element.addEventListener('loadedmetadata', onLoaded);
      element.addEventListener('error', onError);
    });
  }

  function tryRestoreResume() {
    if (!videoEl || !currentTrack || !pendingResume) return false;

    const record = pendingResume;
    if (record.name !== currentTrack.name) return false;
    if (appliedResumeNames.has(record.name)) return false;

    appliedResumeNames.add(record.name);

    const actualDuration = videoEl.duration;
    const storedPosition = Number(record.position);

    if (
      !Number.isFinite(actualDuration) ||
      actualDuration <= 0 ||
      !Number.isFinite(storedPosition) ||
      storedPosition <= 0
    ) {
      return false;
    }

    const target = Math.min(
      storedPosition,
      Math.max(0, actualDuration - 1)
    );
    if (target <= 0) return false;

    videoEl.currentTime = target;
    currentTime = target;

    resumeNotice = `Melanjutkan ${record.name} dari ${formatTime(target)}`;
    clearTimeout(resumeNoticeTimer);
    resumeNoticeTimer = setTimeout(() => {
      resumeNotice = '';
    }, 5000);

    return true;
  }

  function buildResumeSnapshot() {
    if (!videoEl || !currentTrack) return null;

    const time = videoEl.currentTime;
    if (!Number.isFinite(time) || time <= 0) return null;

    return {
      name: currentTrack.name,
      position: Math.max(0, Math.floor(time - 10)),
      duration: Number.isFinite(videoEl.duration) ? videoEl.duration : 0,
    };
  }

  function persistResume() {
    const snapshot = buildResumeSnapshot();
    if (!snapshot) return;

    const key = `${snapshot.name}|${snapshot.position}|${Math.round(
      snapshot.duration
    )}`;
    if (key === lastSavedKey) return;

    lastSavedKey = key;
    saveLastResume(snapshot).catch((error) => {
      lastSavedKey = '';
      console.warn('Gagal menyimpan resume ke IndexedDB:', error);
    });
  }

  function handlePageHide() {
    persistResume();
  }

  function handleVisibilityChange() {
    if (document.visibilityState === 'hidden') persistResume();
  }

  function handlePause() {
    isPlaying = false;
  }

  async function togglePlay() {
    if (!currentTrack) {
      alert('Silahkan pilih video');
      return;
    }
    if (videoEl.paused) {
      await videoEl.play().catch(() => {});
    } else {
      videoEl.pause();
    }
  }

  function replayCurrent() {
    if (!videoEl) return;
    videoEl.currentTime = 0;
    videoEl.play().catch(() => {});
  }

  function toggleMute() {
    isMuted = !isMuted;
    if (videoEl) videoEl.muted = isMuted;
  }

  function handleVolumeInput(event) {
    volume = Number(event.currentTarget.value);
    if (videoEl) videoEl.volume = volume;
  }

  function toggleLoop() {
    isLoop = !isLoop;
  }

  async function toggleFullscreen() {
    if (!videoEl) return;
    if (!document.fullscreenElement) {
      await videoEl.requestFullscreen().catch(() => {});
    } else {
      await document.exitFullscreen().catch(() => {});
    }
  }

  function applyRate(rate, optionValue) {
    if (!Number.isFinite(rate) || rate <= 0) return;
    playbackRate = rate;
    rateValue = optionValue;
    if (videoEl) videoEl.playbackRate = rate;
  }

  function setRateFromKeyboard(rate) {
    const value = String(rate);
    applyRate(rate, RATE_OPTIONS.includes(value) ? value : 'custom');
  }

  function promptCustomRate() {
    const input = prompt('Masukkan playback speed (contoh: 1.3)');
    if (input === null) return;
    const rate = Number(input.replace(',', '.'));
    if (Number.isFinite(rate) && rate > 0) {
      setRateFromKeyboard(rate);
    }
  }

  function handleRateChange(event) {
    const select = event.currentTarget;
    if (select.value === 'custom') {
      const input = prompt('Masukkan playback speed (contoh: 1.3)');
      if (input === null) {
        select.value = rateValue;
        return;
      }
      const rate = Number(input.replace(',', '.'));
      if (Number.isFinite(rate) && rate > 0) {
        setRateFromKeyboard(rate);
      } else {
        select.value = rateValue;
      }
      return;
    }

    const rate = Number(select.value);
    if (Number.isFinite(rate) && rate > 0) {
      applyRate(rate, select.value);
    }
    select.blur();
  }

  async function loadIndex(index, autoplay = true) {
    if (index < 0 || index >= playlist.length) return;

    const token = ++loadToken;
    currentIndex = index;
    await tick();
    if (!videoEl || token !== loadToken) return;

    videoEl.load();
    videoEl.currentTime = 0;
    videoEl.playbackRate = playbackRate;

    currentTime = 0;
    duration = playlist[index].duration ?? 0;

    const metadataLoaded = await waitForMetadata(videoEl);
    await resumeReady;
    if (!videoEl || token !== loadToken) return;

    if (metadataLoaded) tryRestoreResume();

    if (autoplay) {
      videoEl.play().catch(() => {});
    }
  }

  async function resetPlayer() {
    loadToken += 1;
    videoEl?.pause();
    currentIndex = -1;
    currentTime = 0;
    duration = 0;
    fileInfo = '-';
    isPlaying = false;

    await tick();
    videoEl?.load();
  }

  async function handleFiles(fileList) {
    const files = Array.from(fileList ?? []);
    if (files.length === 0) return;

    const videoFiles = files.filter(isVideoFile);
    if (videoFiles.length === 0) {
      alert('Tidak ada file video yang dipilih.');
      return;
    }

    showLoading('Memuat video...');
    let added = 0;

    try {
      for (let i = 0; i < videoFiles.length; i += BATCH_SIZE) {
        const batch = videoFiles.slice(i, i + BATCH_SIZE);

        const results = await Promise.all(
          batch.map(async (file) => {
            try {
              const trackDuration = await getVideoDuration(file);
              return {
                id: nextId++,
                file,
                name: file.name,
                url: URL.createObjectURL(file),
                duration: trackDuration,
              };
            } catch (error) {
              console.error(error);
              return null;
            }
          })
        );

        const valid = results.filter(Boolean);
        playlist.push(...valid);
        added += valid.length;

        if (currentIndex === -1 && playlist.length > 0) {
          loadIndex(0);
        }

        await new Promise((resolve) => setTimeout(resolve, 0));
      }
    } finally {
      hideLoading();
    }

    if (added === 0) {
      alert('Tidak ada video yang bisa dimuat.');
    }
  }

  function handleFilePick(event) {
    const files = event.currentTarget.files;
    handleFiles(files);
    event.currentTarget.value = '';
  }

  function handleDrop(event) {
    event.preventDefault();
    dragActive = false;
    if (event.dataTransfer?.files?.length) {
      handleFiles(event.dataTransfer.files);
    }
  }

  function removeIndex(index) {
    if (index < 0 || index >= playlist.length) return;

    const [removed] = playlist.splice(index, 1);
    URL.revokeObjectURL(removed.url);

    if (index === currentIndex) {
      if (playlist.length === 0) {
        resetPlayer();
      } else {
        loadIndex(Math.max(0, index - 1));
      }
    } else if (index < currentIndex) {
      currentIndex -= 1;
    }

    if (playlist.length === 0) fileInfo = '-';
  }

  function clearAll() {
    for (const track of playlist) {
      URL.revokeObjectURL(track.url);
    }
    playlist = [];
    resetPlayer();
  }

  function handleTimeUpdate() {
    if (!videoEl) return;
    currentTime = videoEl.currentTime;
    if (Number.isFinite(videoEl.duration)) {
      duration = videoEl.duration;
    }
  }

  function handleLoadedMetadata() {
    if (!videoEl) return;
    if (Number.isFinite(videoEl.duration)) {
      duration = videoEl.duration;
    }
    currentTime = videoEl.currentTime;
    const seconds = Number.isFinite(videoEl.duration)
      ? Math.round(videoEl.duration)
      : 0;
    fileInfo = `${seconds}s • ${currentTrack?.name ?? '—'}`;
  }

  function handleEnded() {
    if (!videoEl || playlist.length === 0) return;

    if (isLoop && keepLoop) {
      replayCurrent();
      return;
    }

    if (autoNext && currentIndex < playlist.length - 1) {
      loadIndex(currentIndex + 1);
      return;
    }

    if (isLoop) {
      replayCurrent();
    }
  }

  function handleSeekInput(event) {
    if (!videoEl) return;
    const targetDuration = videoEl.duration;
    if (!Number.isFinite(targetDuration) || targetDuration <= 0) return;

    const pct = Number(event.currentTarget.value) / 1000;
    const target = Math.max(0, Math.min(targetDuration, pct * targetDuration));
    videoEl.currentTime = target;
    currentTime = target;
  }

  function seekBy(delta) {
    if (!videoEl) return;
    if (!Number.isFinite(videoEl.duration)) return;
    videoEl.currentTime = Math.max(
      0,
      Math.min(videoEl.duration, videoEl.currentTime + delta)
    );
  }

  function changeVolume(delta) {
    volume = Math.max(0, Math.min(1, Math.round((volume + delta) * 100) / 100));
    if (videoEl) videoEl.volume = volume;
  }

  function isFormTarget(target) {
    if (!(target instanceof Element)) return false;
    return Boolean(
      target.closest(
        'input, textarea, select, [contenteditable="true"], [contenteditable=""]'
      )
    );
  }

  function handleKeydown(event) {
    if (
      event.ctrlKey &&
      (event.code === 'Slash' || event.code === 'NumpadDivide')
    ) {
      event.preventDefault();
      toggleShortcuts();
      return;
    }

    if (isFormTarget(event.target)) return;
    if (shortcutsDialogEl?.open) return;

    if (event.shiftKey && event.code === 'Digit0') {
      event.preventDefault();
      promptCustomRate();
      return;
    }

    if (event.shiftKey && /^Digit[123]$/.test(event.code)) {
      event.preventDefault();
      setRateFromKeyboard(Number(event.code.slice(-1)));
      return;
    }

    if (event.ctrlKey && event.code === 'KeyO') {
      event.preventDefault();
      openPicker();
      return;
    }

    if (event.ctrlKey && event.code === 'KeyD') {
      event.preventDefault();
      if (playlist.length === 0) {
        alert('Playlist is already empty.');
        return;
      }
      if (confirm('Are you sure to clear the playlist?')) {
        clearAll();
        fileInfo = '-';
      }
      return;
    }

    if (event.ctrlKey && event.code === 'KeyF') {
      event.preventDefault();
      toggleFullscreen();
      return;
    }

    if (event.ctrlKey || event.metaKey || event.altKey) return;

    switch (event.code) {
      case 'Space':
        event.preventDefault();
        togglePlay();
        break;
      case 'KeyF':
        event.preventDefault();
        toggleFullscreen();
        break;
      case 'ArrowLeft':
        event.preventDefault();
        seekBy(-5);
        break;
      case 'ArrowRight':
        event.preventDefault();
        seekBy(5);
        break;
      case 'ArrowUp':
        event.preventDefault();
        changeVolume(0.05);
        break;
      case 'ArrowDown':
        event.preventDefault();
        changeVolume(-0.05);
        break;
      case 'KeyJ':
        event.preventDefault();
        seekBy(-10);
        break;
      case 'KeyL':
        event.preventDefault();
        seekBy(10);
        break;
      case 'KeyK':
        event.preventDefault();
        togglePlay();
        break;
      case 'KeyM':
        event.preventDefault();
        toggleMute();
        break;
      default:
        break;
    }

    if (event.shiftKey && event.code === 'KeyN') {
      event.preventDefault();
      loadIndex(currentIndex + 1);
      return;
    }

    if (event.shiftKey && event.code === 'KeyP') {
      event.preventDefault();
      loadIndex(currentIndex - 1);
      return;
    }

    if (!event.shiftKey && /^Digit[0-9]$/.test(event.code)) {
      const number = Number(event.code.slice(5));
      if (!videoEl || !Number.isFinite(videoEl.duration)) return;
      event.preventDefault();
      videoEl.currentTime = (videoEl.duration / 10) * number;
    }
  }

  function handleBeforeUnload(event) {
    const snapshot = buildResumeSnapshot();
    if (!snapshot) return;

    persistResume();
    event.preventDefault();
    event.returnValue =
      'Posisi terakhir video akan disimpan. Yakin ingin keluar?';
  }
</script>

<svelte:window
  onkeydown={handleKeydown}
  onbeforeunload={handleBeforeUnload}
  onpagehide={handlePageHide}
  ondragenter={(event) => {
    event.preventDefault();
    dragActive = true;
  }}
  ondragover={(event) => event.preventDefault()}
  ondragleave={(event) => {
    if (event.clientX === 0 && event.clientY === 0) dragActive = false;
  }}
  ondrop={handleDrop}
/>

<svelte:document onvisibilitychange={handleVisibilityChange} />

{#if loadingVisible}
  <div
    class="fixed inset-0 z-50 flex items-center justify-center bg-obsidian/85 px-4 backdrop-blur-sm"
    role="status"
    aria-live="polite"
  >
    <div
      class="flex items-center gap-3 rounded-full border border-twilight/70 bg-graphite px-6 py-3 text-body-sm leading-body-sm text-carbon-vellum shadow-[0_24px_48px_rgba(0,0,0,0.5)]"
    >
      <CircleNotchIcon
        size={22}
        class="shrink-0 animate-spin text-iris-glow"
        aria-hidden="true"
      />
      <span>{loadingText}</span>
    </div>
  </div>
{/if}

{#if resumeNotice}
  <div
    class="resume-notice pointer-events-none fixed bottom-4 right-4 z-40 flex max-w-[min(420px,calc(100vw-2rem))] items-start gap-3 rounded-lg border border-twilight/70 bg-graphite px-4 py-3 text-body-sm leading-body-sm text-carbon-vellum shadow-[0_24px_48px_rgba(0,0,0,0.5)] sm:bottom-6 sm:right-6"
    role="status"
    aria-live="polite"
  >
    <InfoIcon
      size={20}
      class="mt-0.5 shrink-0 text-iris-glow"
      aria-hidden="true"
    />
    <span>{resumeNotice}</span>
  </div>
{/if}

<div class="cosmic-canvas relative min-h-dvh overflow-x-hidden font-framegothic">
  <div
    class="mx-auto flex min-h-dvh w-full max-w-[var(--page-max-width)] flex-col px-4 pb-6 pt-5 sm:px-6 lg:px-8 lg:pb-8 lg:pt-8"
  >
    <header
      class="flex flex-col gap-6 border-b border-charcoal/80 pb-6 lg:flex-row lg:items-end lg:justify-between lg:pb-8"
    >
      <div class="min-w-0 max-w-[680px]">
        <p class="eyebrow">Local video / Projection room</p>
        <h1
          class="mt-3 text-heading font-normal leading-heading tracking-heading text-carbon-vellum sm:text-heading-lg sm:leading-heading-lg sm:tracking-heading-lg"
        >
          Simple Web Media Player
        </h1>
        <p class="mt-3 max-w-[560px] text-body-sm leading-body-sm text-ash">
          Putar video lokal langsung dari perangkat. Tanpa server, tanpa
          unggah.
        </p>
      </div>

      <nav class="flex flex-wrap items-center gap-2" aria-label="Aksi utama">
        <button type="button" class="btn-primary" onclick={openPicker}>
          <FolderOpenIcon size={18} aria-hidden="true" />
          <span>Open</span>
        </button>
        <input
          bind:this={filePickerEl}
          type="file"
          accept="video/*"
          multiple
          onchange={handleFilePick}
          class="sr-only"
          tabindex="-1"
          aria-hidden="true"
        />
        <button
          type="button"
          class="btn-ghost group"
          title="Toggle fullscreen (F)"
          onclick={toggleFullscreen}
        >
          <CornersOutIcon
            size={18}
            class="text-iris-glow transition-colors group-hover:text-obsidian group-focus-visible:text-obsidian"
            aria-hidden="true"
          />
          <span>Fullscreen</span>
        </button>
        <button
          type="button"
          class="btn-ghost group"
          title="Kosongkan playlist (Ctrl+D)"
          onclick={clearAll}
        >
          <TrashIcon
            size={18}
            class="text-iris-glow transition-colors group-hover:text-obsidian group-focus-visible:text-obsidian"
            aria-hidden="true"
          />
          <span>Clear</span>
        </button>
        <button
          type="button"
          class="btn-ghost group"
          title="Daftar shortcut (Ctrl+/)"
          aria-haspopup="dialog"
          aria-keyshortcuts="Control+/"
          onclick={openShortcuts}
        >
          <KeyboardIcon
            size={18}
            class="text-iris-glow transition-colors group-hover:text-obsidian group-focus-visible:text-obsidian"
            aria-hidden="true"
          />
          <span>Shortcuts</span>
        </button>
      </nav>
    </header>

    <main
      class="mt-6 grid flex-1 grid-cols-1 gap-6 lg:mt-8 lg:grid-cols-[minmax(0,1fr)_340px] xl:grid-cols-[minmax(0,1fr)_360px]"
    >
      <section
        class="min-w-0 rounded-lg border border-twilight/60 bg-graphite/95 p-4 shadow-[inset_0_1px_0_rgba(222,223,238,0.04),0_24px_48px_rgba(0,0,0,0.35)] sm:p-6"
        aria-label="Pemutar video"
      >
        <div class="mb-4 flex flex-wrap items-center justify-between gap-2">
          <p class="eyebrow">Now projecting</p>
          <p
            class="min-w-0 max-w-full truncate text-caption leading-caption tracking-caption text-ash"
          >
            {currentTrack ? currentTrack.name : 'Tidak ada video dipilih'}
          </p>
        </div>

        <div
          class="relative flex aspect-video w-full items-center justify-center overflow-hidden rounded-lg border border-twilight/70 bg-pitch"
        >
          <!-- svelte-ignore a11y_media_has_caption -->
          <video
            bind:this={videoEl}
            poster={posterUrl}
            preload="metadata"
            playsinline
            muted={isMuted}
            src={currentTrack?.url}
            aria-label={currentTrack
              ? `Video ${currentTrack.name}`
              : 'Pemutar video lokal'}
            class={currentTrack
              ? 'h-full w-full bg-pitch object-contain'
              : 'h-full w-full bg-pitch object-contain opacity-25'}
            onplay={() => (isPlaying = true)}
            onpause={handlePause}
            ontimeupdate={handleTimeUpdate}
            onloadedmetadata={handleLoadedMetadata}
            onended={handleEnded}
          ></video>

          {#if !currentTrack}
            <div
              class="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-3 bg-[linear-gradient(180deg,rgba(10,10,19,0.55),rgba(4,4,7,0.88))] p-6 text-center"
            >
              <FilmStripIcon
                size={40}
                class="text-iris-glow"
                aria-hidden="true"
              />
              <p
                class="text-subheading leading-subheading text-carbon-vellum"
              >
                Belum ada video dipilih
              </p>
              <p class="max-w-[360px] text-body-sm leading-body-sm text-ash">
                Tambahkan file video lokal untuk mulai memutar di ruang
                proyeksi ini.
              </p>
            </div>
          {/if}
        </div>

        <div class="mt-5 flex flex-col gap-4">
          <div class="flex items-center gap-3 sm:gap-4">
            <button
              type="button"
              class="btn-primary min-w-[7.25rem] shrink-0"
              onclick={togglePlay}
            >
              {#if isPlaying}
                <PauseIcon size={18} aria-hidden="true" />
                <span>Pause</span>
              {:else}
                <PlayIcon size={18} aria-hidden="true" />
                <span>Play</span>
              {/if}
            </button>

            <div class="min-w-0 flex-1">
              <input
                type="range"
                class="range-seek"
                min="0"
                max="1000"
                step="1"
                value={seekValue}
                style="--fill: {seekPercent}%"
                disabled={!currentTrack ||
                  !(Number.isFinite(duration) && duration > 0)}
                aria-label="Posisi video"
                aria-valuetext={`${formatTime(currentTime)} dari ${formatTime(duration)}`}
                oninput={handleSeekInput}
              />
              <div
                class="flex items-center justify-between px-0.5 text-caption leading-caption tracking-caption tabular-nums text-ash"
                aria-hidden="true"
              >
                <span>{formatTime(currentTime)}</span>
                <span>{formatTime(duration)}</span>
              </div>
            </div>
          </div>

          <div
            class="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 border-t border-charcoal/70 pt-4"
          >
            <div class="flex items-center gap-2">
              <button
                type="button"
                class="icon-btn"
                title="Mute (M)"
                aria-label={isMuted ? 'Unmute' : 'Mute'}
                aria-pressed={isMuted}
                onclick={toggleMute}
              >
                {#if volume === 0 || isMuted}
                  <SpeakerXIcon size={20} aria-hidden="true" />
                {:else if volume < 0.5}
                  <SpeakerLowIcon size={20} aria-hidden="true" />
                {:else}
                  <SpeakerHighIcon size={20} aria-hidden="true" />
                {/if}
              </button>

              <div class="w-24 sm:w-32">
                <input
                  type="range"
                  class="range-volume"
                  min="0"
                  max="1"
                  step="0.01"
                  value={volume}
                  style="--fill: {volumePercent}%"
                  aria-label="Volume"
                  aria-valuetext={`${volumePercent}%`}
                  oninput={handleVolumeInput}
                />
              </div>

              <button
                type="button"
                class="icon-btn"
                title="Loop"
                aria-label="Loop video"
                aria-pressed={isLoop}
                onclick={toggleLoop}
              >
                <RepeatIcon size={20} aria-hidden="true" />
              </button>
            </div>

            <div class="flex items-center gap-2">
              <span
                class="hidden text-caption leading-caption tracking-caption text-ash sm:inline"
              >
                Speed
              </span>
              <div class="relative inline-flex items-center">
                <select
                  class="select-control"
                  aria-label="Playback speed"
                  value={rateValue}
                  onchange={handleRateChange}
                >
                  <option value="0.25">0.25x</option>
                  <option value="0.5">0.5x</option>
                  <option value="0.75">0.75x</option>
                  <option value="1">1x (Normal)</option>
                  <option value="1.25">1.25x</option>
                  <option value="1.5">1.5x</option>
                  <option value="1.75">1.75x</option>
                  <option value="2">2x</option>
                  <option value="custom">Custom</option>
                </select>
                <CaretDownIcon
                  size={16}
                  class="pointer-events-none absolute right-3 text-iris-glow"
                  aria-hidden="true"
                />
              </div>
            </div>
          </div>
        </div>

        <p
          class="mt-4 border-t border-charcoal/60 pt-4 text-caption leading-caption tracking-caption text-ash"
        >
          Tips: drag &amp; drop video file into the player, or click "Open".
          Space play/pause, ←/→ seek 5s, F fullscreen, Ctrl+O open files.
        </p>
      </section>

      <aside
        class="flex min-w-0 flex-col gap-5 self-start rounded-lg border border-twilight/60 bg-graphite/95 p-5 shadow-[inset_0_1px_0_rgba(222,223,238,0.04),0_24px_48px_rgba(0,0,0,0.35)] sm:p-6 lg:sticky lg:top-6"
        aria-label="Playlist dan pengaturan"
      >
        <div class="flex items-start justify-between gap-4">
          <div class="min-w-0">
            <p class="eyebrow">Playlist</p>
            <h2
              class="mt-2 text-heading-sm font-normal leading-heading-sm tracking-heading-sm text-carbon-vellum"
            >
              Antrean video
            </h2>
          </div>
          <span
            class="shrink-0 rounded-full border border-twilight/70 bg-void px-3 py-1 text-caption leading-caption tracking-caption tabular-nums text-ash"
          >
            {playlist.length} video
          </span>
        </div>

        <button
          type="button"
          class={dragActive ? 'dropzone is-active' : 'dropzone'}
          aria-label="Tambah video dari komputer"
          onclick={openPicker}
        >
          <UploadSimpleIcon
            size={24}
            class="text-iris-glow"
            aria-hidden="true"
          />
          <span
            class="text-body-sm leading-body-sm font-medium text-carbon-vellum"
          >
            Drop videos here or click Open
          </span>
          <span
            class="text-caption leading-caption tracking-caption text-ash"
          >
            MP4, WebM, OGG, MKV
          </span>
        </button>

        <div class="min-w-0">
          <div class="flex items-center justify-between gap-2 pb-2">
            <p
              class="text-caption leading-caption tracking-caption text-ash"
            >
              Daftar video
            </p>
            <ListBulletsIcon
              size={16}
              class="text-iris-glow"
              aria-hidden="true"
            />
          </div>

          <div class="playlist-scroll max-h-[360px] overflow-y-auto pr-1">
            {#if playlist.length === 0}
              <div
                class="flex flex-col items-center gap-2 rounded-lg border border-dashed border-charcoal px-4 py-8 text-center"
              >
                <FilmStripIcon
                  size={26}
                  class="text-iris-glow"
                  aria-hidden="true"
                />
                <p
                  class="text-body-sm leading-body-sm font-medium text-carbon-vellum"
                >
                  Playlist kosong.
                </p>
                <p
                  class="max-w-[220px] text-caption leading-caption tracking-caption text-ash"
                >
                  Tambahkan video lokal untuk mulai menonton.
                </p>
              </div>
            {:else}
              <ul class="flex flex-col gap-2" aria-label="Daftar video">
                {#each playlist as track, i (track.id)}
                  <li
                    class={i === currentIndex
                      ? 'flex items-center gap-2 rounded-lg border border-iris-glow/50 bg-iris-glow/10 p-2 pl-3'
                      : 'flex items-center gap-2 rounded-lg border border-transparent p-2 pl-3 transition-colors duration-200 hover:border-twilight/50 hover:bg-card-halo/40'}
                  >
                    <button
                      type="button"
                      class="track-open"
                      title="Putar {track.name}"
                      aria-label={i === currentIndex
                        ? `Putar ulang ${track.name}`
                        : `Putar ${track.name}`}
                      aria-current={i === currentIndex ? 'true' : undefined}
                      onclick={() => loadIndex(i)}
                    >
                      <span
                        class="truncate text-body-sm leading-body-sm font-medium text-carbon-vellum"
                      >
                        {track.name}
                      </span>
                      <span
                        class="mt-1 flex items-center justify-between gap-3 text-caption leading-caption tracking-caption text-ash"
                      >
                        <span>{formatSize(track.file.size)}</span>
                        <span class="tabular-nums">
                          {track.duration
                            ? formatDuration(track.duration)
                            : '-'}
                        </span>
                      </span>
                    </button>

                    <div class="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        class="icon-btn-quiet"
                        aria-label="Putar {track.name}"
                        title="Putar"
                        onclick={() => loadIndex(i)}
                      >
                        <PlayIcon size={18} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        class="icon-btn-quiet"
                        aria-label="Hapus {track.name} dari playlist"
                        title="Hapus"
                        onclick={() => removeIndex(i)}
                      >
                        <XIcon size={18} aria-hidden="true" />
                      </button>
                    </div>
                  </li>
                {/each}
              </ul>
            {/if}
          </div>
        </div>

        <div
          class="grid grid-cols-1 gap-2 border-t border-charcoal/70 pt-4 sm:grid-cols-2 lg:grid-cols-1"
        >
          <label
            class="flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-full border border-charcoal/80 bg-void/60 px-4 text-body-sm leading-body-sm text-ash transition-colors duration-200 hover:border-twilight"
          >
            <span>Auto-play next</span>
            <input
              type="checkbox"
              class="h-4 w-4 shrink-0 cursor-pointer"
              bind:checked={autoNext}
            />
          </label>
          <label
            class="flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-full border border-charcoal/80 bg-void/60 px-4 text-body-sm leading-body-sm text-ash transition-colors duration-200 hover:border-twilight"
          >
            <span>Keep loop</span>
            <input
              type="checkbox"
              class="h-4 w-4 shrink-0 cursor-pointer"
              bind:checked={keepLoop}
            />
          </label>
        </div>

        <div
          class="rounded-lg border border-charcoal/80 bg-void px-4 py-3"
        >
          <p class="text-caption leading-caption tracking-caption text-ash">
            File info
          </p>
          <p
            class="mt-1 break-words text-body-sm leading-body-sm text-carbon-vellum"
          >
            {fileInfo}
          </p>
        </div>
      </aside>
    </main>

    <footer
      class="mt-8 flex flex-col gap-2 border-t border-charcoal/80 pt-6 text-caption leading-caption tracking-caption text-ash sm:flex-row sm:items-center sm:justify-between"
    >
      <p>Built with Svelte + Vite • Local only</p>
      <div
        class="flex flex-wrap items-center gap-x-4 gap-y-1 sm:justify-end"
      >
        <span>
          Total Waktu :
          <span class="tabular-nums text-carbon-vellum">
            {formatDuration(totalDuration)}
          </span>
        </span>
        <span
          class="rounded-full border border-charcoal px-3 py-1 text-ash"
        >
          v1.0
        </span>
      </div>
    </footer>
  </div>

  <dialog
    bind:this={shortcutsDialogEl}
    class="shortcuts-dialog m-auto w-[min(680px,calc(100vw-2rem))] max-h-[min(720px,calc(100dvh-2rem))] overflow-hidden rounded-3xl border border-twilight/70 bg-graphite p-0 text-carbon-vellum shadow-[0_24px_60px_rgba(0,0,0,0.6)]"
    aria-labelledby="shortcuts-title"
    onclick={handleDialogClick}
  >
    <div
      class="max-h-[min(720px,calc(100dvh-2rem))] overflow-y-auto p-5 sm:p-6"
    >
      <div class="flex items-start justify-between gap-4">
        <div class="min-w-0">
          <p class="eyebrow">Keyboard shortcuts</p>
          <h2
            id="shortcuts-title"
            class="mt-2 text-heading-sm font-normal leading-heading-sm tracking-heading-sm text-carbon-vellum"
          >
            Shortcut pemutar
          </h2>
        </div>
        <button
          type="button"
          class="icon-btn shrink-0"
          aria-label="Tutup daftar shortcut"
          title="Tutup (Esc)"
          onclick={closeShortcuts}
        >
          <XIcon size={18} aria-hidden="true" />
        </button>
      </div>

      <div
        class="mt-5 overflow-x-auto rounded-lg border border-charcoal/80 bg-void/40"
      >
        <table class="w-full border-collapse text-left">
          <caption class="sr-only">
            Daftar shortcut keyboard pemutar video
          </caption>
          <thead>
            <tr class="border-b border-charcoal/80">
              <th
                scope="col"
                class="w-[44%] px-4 py-3 text-caption leading-caption tracking-caption font-medium text-ash sm:w-[42%]"
              >
                Tombol
              </th>
              <th
                scope="col"
                class="px-4 py-3 text-caption leading-caption tracking-caption font-medium text-ash"
              >
                Aksi
              </th>
            </tr>
          </thead>
          <tbody>
            {#each SHORTCUTS as shortcut (shortcut.action)}
              <tr class="border-b border-charcoal/60 last:border-b-0">
                <td class="px-4 py-3 align-top">
                  <span class="flex flex-wrap items-center gap-1.5">
                    {#each shortcut.keys as key, i}
                      {#if i > 0}
                        <span class="text-caption leading-caption text-ash">
                          {shortcut.separator ?? '/'}
                        </span>
                      {/if}
                      <kbd
                        class="inline-flex min-h-7 items-center whitespace-nowrap rounded-full border border-carbon-vellum/20 bg-void px-2.5 py-0.5 font-framegothic text-caption leading-caption tracking-caption text-carbon-vellum"
                      >
                        {key}
                      </kbd>
                    {/each}
                  </span>
                </td>
                <td
                  class="px-4 py-3 align-top text-body-sm leading-body-sm text-ash"
                >
                  {shortcut.action}
                </td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>

      <p
        class="mt-4 text-caption leading-caption tracking-caption text-ash"
      >
        Tekan <kbd
          class="rounded-full border border-carbon-vellum/20 bg-void px-2 py-0.5 text-carbon-vellum"
        >Esc</kbd
        > atau klik di luar panel untuk menutup. Tekan
        <kbd
          class="rounded-full border border-carbon-vellum/20 bg-void px-2 py-0.5 text-carbon-vellum"
        >Ctrl + /</kbd
        > untuk membuka atau menutup daftar ini.
      </p>
    </div>
  </dialog>
</div>
