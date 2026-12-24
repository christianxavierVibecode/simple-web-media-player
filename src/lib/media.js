export function formatTime(sec) {
  if (!Number.isFinite(sec) || sec < 0) return '00:00';
  const total = Math.floor(sec);
  const m = Math.floor(total / 60)
    .toString()
    .padStart(2, '0');
  const s = (total % 60).toString().padStart(2, '0');
  return `${m}:${s}`;
}

export function formatDuration(sec) {
  if (!Number.isFinite(sec) || sec <= 0) return '0:00';
  return formatTime(sec).replace(/^0(\d):/, '$1:');
}

export function formatSize(bytes) {
  if (!bytes && bytes !== 0) return '-';
  return `${Math.round((bytes / 1024 / 1024) * 10) / 10} MB`;
}

export function isVideoFile(file) {
  return (
    (file.type && file.type.startsWith('video/')) ||
    /\.(mp4|webm|ogg|mkv|mov|m4v)$/i.test(file.name)
  );
}

/**
 * Read duration from a video file with a temporary object URL.
 * Always revokes the URL and tears down the probe element.
 */
export function getVideoDuration(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const probe = document.createElement('video');
    probe.preload = 'metadata';
    probe.muted = true;

    const cleanup = () => {
      probe.onloadedmetadata = null;
      probe.onerror = null;
      probe.removeAttribute('src');
      probe.load();
      URL.revokeObjectURL(url);
    };

    probe.onloadedmetadata = () => {
      const duration = probe.duration;
      cleanup();
      resolve(duration);
    };

    probe.onerror = () => {
      cleanup();
      reject(new Error(`Gagal membaca durasi video: ${file.name}`));
    };

    probe.src = url;
  });
}
