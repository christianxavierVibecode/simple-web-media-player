const DB_NAME = 'simple-media-player';
const DB_VERSION = 1;
const STORE_NAME = 'resume';
const RECORD_ID = 'last';

function openDb() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB tidak tersedia di browser ini'));
      return;
    }

    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error('Gagal membuka IndexedDB'));
    request.onblocked = () => reject(new Error('IndexedDB sedang diblokir'));
  });
}

function runRequest(mode, createRequest) {
  return openDb().then(
    (db) =>
      new Promise((resolve, reject) => {
        let result;
        const tx = db.transaction(STORE_NAME, mode);
        const request = createRequest(tx.objectStore(STORE_NAME));

        request.onsuccess = () => {
          result = request.result;
        };
        request.onerror = () => reject(request.error);

        tx.oncomplete = () => {
          db.close();
          resolve(result);
        };
        tx.onerror = () => {
          db.close();
          reject(tx.error ?? new Error('Transaksi IndexedDB gagal'));
        };
        tx.onabort = () => {
          db.close();
          reject(tx.error ?? new Error('Transaksi IndexedDB dibatalkan'));
        };
      })
  );
}

export function getLastResume() {
  return runRequest('readonly', (store) => store.get(RECORD_ID)).then(
    (record) => record ?? null
  );
}

export function saveLastResume({ name, position, duration }) {
  const record = {
    id: RECORD_ID,
    name,
    position,
    duration,
    updatedAt: Date.now(),
  };

  return runRequest('readwrite', (store) => store.put(record)).then(
    () => record
  );
}

export function clearLastResume() {
  return runRequest('readwrite', (store) => store.delete(RECORD_ID));
}
