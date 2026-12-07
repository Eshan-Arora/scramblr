// A read-write transaction claims the scramble so two tabs cannot use it twice.
let database: Promise<IDBDatabase> | undefined;

function openDatabase() {
  return database ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('scramblr.scramble-cache', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('ready');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error('Scramble cache unavailable'));
  });
}

async function transaction<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>) {
  const db = await openDatabase();
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction('ready', mode);
    const request = run(tx.objectStore('ready'));
    tx.oncomplete = () => resolve(request.result);
    tx.onabort = () => reject(tx.error);
  });
}

export function takeScramble(event: string): Promise<string | undefined> {
  return transaction('readwrite', store => {
    const read = store.openCursor(IDBKeyRange.bound(event, event + "\u0000\uffff"));
    read.onsuccess = () => { read.result?.delete(); };
    return read;
  }).then(cursor => cursor?.value);
}

export function cachedEvents() {
  return transaction('readonly', store => store.getAllKeys());
}

export function saveScramble(event: string, text: string) {
  return transaction('readwrite', store => store.put(text, event));
}
