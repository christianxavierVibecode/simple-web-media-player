<script>
  import { onMount, tick } from 'svelte';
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

  let nextId = 0;

  let videoEl = $state(null);
  let filePickerEl = $state(null);
  let playPauseEl = $state(null);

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

  const muteIcon = $derived(
    volume === 0 ? '🔈' : isMuted ? '🔇' : '🔊'
  );

  onMount(() => {
    playPauseEl?.focus();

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

    showLoading('⏳ Memuat video...');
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
    if (isFormTarget(event.target)) return;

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
  <div class="loading-overlay">{loadingText}</div>
{/if}

{#if resumeNotice}
  <div class="resume-notice" role="status">{resumeNotice}</div>
{/if}

<div class="app">
  <div class="header">
    <h1>Simple Web Media Player — Local Video</h1>
    <div class="controls">
      <label class="btn" title="Open local files">
        📂 Open
        <input
          bind:this={filePickerEl}
          type="file"
          accept="video/*"
          multiple
          onchange={handleFilePick}
        />
      </label>
      <button type="button" class="btn" onclick={toggleFullscreen}>
        ⛶ Fullscreen
      </button>
      <button type="button" class="btn" onclick={clearAll}>🧹 Clear</button>
    </div>
  </div>

  <div class="player-area">
    <div class="video-card">
      <div class="video-wrap">
        <!-- svelte-ignore a11y_media_has_caption -->
        <video
          bind:this={videoEl}
          poster="/logo%201.png"
          preload="metadata"
          playsinline
          muted={isMuted}
          src={currentTrack?.url}
          onplay={() => (isPlaying = true)}
          onpause={handlePause}
          ontimeupdate={handleTimeUpdate}
          onloadedmetadata={handleLoadedMetadata}
          onended={handleEnded}
        ></video>
      </div>

      <div class="big-controls">
        <button
          bind:this={playPauseEl}
          type="button"
          class="btn primary"
          onclick={togglePlay}
        >
          {isPlaying ? 'Pause' : 'Play'}
        </button>

        <div class="progress">
          <input
            type="range"
            class="seek"
            min="0"
            max="1000"
            step="1"
            value={seekValue}
            style="--fill: {seekPercent}%"
            disabled={!currentTrack ||
              !(Number.isFinite(duration) && duration > 0)}
            aria-label="Seek"
            oninput={handleSeekInput}
          />
          <div class="time">
            {formatTime(currentTime)} / {formatTime(duration)}
          </div>
        </div>

        <div class="extra-controls">
          <button
            type="button"
            class="btn"
            title="Mute (M)"
            aria-label={isMuted ? 'Unmute' : 'Mute'}
            onclick={toggleMute}
          >
            {muteIcon}
          </button>
          <input
            type="range"
            class="volume"
            min="0"
            max="1"
            step="0.01"
            value={volume}
            aria-label="Volume"
            oninput={handleVolumeInput}
          />
          <button
            type="button"
            class={isLoop ? 'btn primary' : 'btn'}
            title="Loop"
            aria-pressed={isLoop}
            onclick={toggleLoop}
          >
            🔁
          </button>
          <select
            class="btn"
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
        </div>
      </div>

      <div class="small" style="padding: 6px 2px 0 2px">
        Tips: drag &amp; drop video file into the player, or click "Open". Use
        Space to play/pause, ←/→ to seek 5s, F to toggle fullscreen, Ctrl+O to
        open files.
      </div>
    </div>

    <div class="sidebar">
      <button
        type="button"
        class={dragActive ? 'dropzone active' : 'dropzone'}
        onclick={openPicker}
      >
        Drop videos here or click Open
      </button>

      <div>
        <strong>Playlist</strong>
        <div class="playlist">
          {#if playlist.length === 0}
            <div class="empty-playlist">Playlist kosong.</div>
          {:else}
            {#each playlist as track, i (track.id)}
              <div class={i === currentIndex ? 'track active' : 'track'}>
                <button
                  type="button"
                  class="track-main track-open"
                  title="Play {track.name}"
                  onclick={() => loadIndex(i)}
                >
                  <span class="track-title">{track.name}</span>
                  <span class="track-meta">
                    <span class="small">{formatSize(track.file.size)}</span>
                    <span class="small">
                      {track.duration
                        ? formatDuration(track.duration)
                        : '-'}
                    </span>
                  </span>
                </button>
                <div class="track-actions">
                  <button
                    type="button"
                    class="btn"
                    aria-label="Play {track.name}"
                    onclick={() => loadIndex(i)}
                  >
                    ▶
                  </button>
                  <button
                    type="button"
                    class="btn"
                    aria-label="Remove {track.name}"
                    onclick={() => removeIndex(i)}
                  >
                    ✖
                  </button>
                </div>
              </div>
            {/each}
          {/if}
        </div>
      </div>

      <div class="sidebar-options">
        <label class="small">
          Auto-play next:
          <input type="checkbox" bind:checked={autoNext} />
        </label>
        <label class="small">
          Keep loop:
          <input type="checkbox" bind:checked={keepLoop} />
        </label>
      </div>

      <div class="small">File info: <span>{fileInfo}</span></div>
    </div>
  </div>

  <div class="footer">
    <div>Built with Svelte + Vite • Local only</div>
    <div class="footer-right">
      <div class="small">v1.0</div>
      <div class="small">Total Waktu : {formatDuration(totalDuration)}</div>
    </div>
  </div>
</div>
