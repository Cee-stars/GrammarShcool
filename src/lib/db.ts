import { byRecent, type GrammarNote } from './notes';

const DB_NAME = 'grammarshcool';
const DB_VERSION = 1;
const NOTES = 'notes';

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;

  const pending = new Promise<IDBDatabase>((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is unavailable'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      // 版を上げたときは、足りない置き場だけを作る。既存の中身は触らない。
      if (!db.objectStoreNames.contains(NOTES)) {
        db.createObjectStore(NOTES, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('failed to open IndexedDB'));
    // プライベートモードなどで権限を聞かれたまま固まることがある。
    request.onblocked = () => reject(new Error('IndexedDB is blocked'));
  });

  // 失敗を握ったままにせず、次回もう一度開けるようにする。
  dbPromise = pending;
  pending.catch(() => {
    dbPromise = null;
  });

  return pending;
}

async function withStore<T>(
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const db = await openDb();
  return new Promise<T>((resolve, reject) => {
    const transaction = db.transaction(NOTES, mode);
    const request = run(transaction.objectStore(NOTES));
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    transaction.onabort = () => reject(transaction.error);
  });
}

/** 新しく書いた順に項目を返す。 */
export async function listNotes(): Promise<GrammarNote[]> {
  const all = await withStore('readonly', (store) => store.getAll() as IDBRequest<GrammarNote[]>);
  return byRecent(all);
}

export function saveNote(note: GrammarNote): Promise<IDBValidKey> {
  return withStore('readwrite', (store) => store.put(note));
}

export function deleteNote(id: string): Promise<undefined> {
  return withStore('readwrite', (store) => store.delete(id));
}

/**
 * 保存領域を消さないようブラウザに頼む。
 * 許可されないと、Safari は一定期間サイトを開かないと保存を消す（ITP）。
 * 頼めるだけで確実ではないので、書き出しによる手元の控えも別に用意している。
 */
export async function requestPersistentStorage(): Promise<boolean> {
  try {
    if (!navigator.storage?.persist) return false;
    if (await navigator.storage.persisted()) return true;
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}
