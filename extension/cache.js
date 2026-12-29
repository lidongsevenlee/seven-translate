// The extension worker stores translated strings under opaque, site-specific keys.
const lifetime = 7 * 24 * 60 * 60 * 1000;
const limit = 2000;
const encoder = new TextEncoder();
let connection;

export function translationKeys(scope, items) {
  return Promise.all(
    items.map((text) =>
      crypto.subtle.digest('SHA-256', encoder.encode(JSON.stringify([scope, text]))),
    ),
  );
}

function database() {
  if (!connection) {
    connection = new Promise((resolve, reject) => {
      const open = indexedDB.open('seven-translations', 1);
      open.onupgradeneeded = () => {
        const store = open.result.createObjectStore('translations');
        store.createIndex('expires', 'expires');
      };
      open.onsuccess = () => {
        const db = open.result;
        db.onclose = () => {
          connection = undefined;
        };
        db.onversionchange = () => {
          db.close();
          connection = undefined;
        };
        resolve(db);
      };
      open.onerror = () => {
        connection = undefined;
        reject(open.error);
      };
    });
  }
  return connection;
}

async function transaction(mode, apply) {
  const db = await database();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('translations', mode);
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error);
    apply(tx.objectStore('translations'));
  });
}

export async function readTranslations(keys) {
  const results = new Array(keys.length);
  await transaction('readonly', (store) => {
    keys.forEach((key, i) => {
      const read = store.get(key);
      read.onsuccess = () => {
        const row = read.result;
        if (row?.expires > Date.now()) results[i] = row.value;
      };
    });
  });
  return results;
}

export function updateTranslations(entries = []) {
  return transaction('readwrite', (store) => {
    const now = Date.now();
    for (const [key, value] of entries) {
      if (value.length <= 4096) store.put({ value, expires: now + lifetime }, key);
    }
    const count = store.count();
    count.onsuccess = () => {
      let excess = count.result - limit;
      const oldest = store.index('expires').openKeyCursor();
      oldest.onsuccess = () => {
        const cursor = oldest.result;
        if (!cursor || (excess <= 0 && cursor.key > now)) return;
        store.delete(cursor.primaryKey);
        excess--;
        cursor.continue();
      };
    };
  });
}

export function clearTranslations() {
  return transaction('readwrite', (store) => store.clear());
}
