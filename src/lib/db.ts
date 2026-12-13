import type { Drill } from './drill';
import { byRecent, type GrammarNote } from './notes';

const DB_NAME = 'grammarshcool';
const DB_VERSION = 2;
const NOTES = 'notes';
/** 聞き取りの問題。項目 1 件につき 1 組なので、項目の id をそのまま鍵にする。 */
const DRILLS = 'drills';
/** 作った音。同じ文を二度作らせないための置き場。無料枠を使い切らないため。 */
const CLIPS = 'clips';

let dbPromise: Promise<IDBDatabase> | null = null;

/** 他の画面が古い版を掴んでいて開けない。保存が壊れているわけではないので、分けて伝える。 */
export class BlockedError extends Error {
  constructor() {
    super('IndexedDB is blocked');
    this.name = 'BlockedError';
  }
}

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
      if (!db.objectStoreNames.contains(DRILLS)) {
        db.createObjectStore(DRILLS, { keyPath: 'noteId' });
      }
      if (!db.objectStoreNames.contains(CLIPS)) {
        db.createObjectStore(CLIPS, { keyPath: 'key' });
      }
    };
    request.onsuccess = () => {
      const db = request.result;
      // 別のタブが新しい版で開こうとしたら、こちらの接続を閉じて通す。
      // 閉じないと向こうは開けないまま、メモが無いように見えてしまう。
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };
      resolve(db);
    };
    request.onerror = () => reject(request.error ?? new Error('failed to open IndexedDB'));
    // 古い版を掴んだままの画面が他にあると、ここで止まる。
    request.onblocked = () => reject(new BlockedError());
  });

  // 失敗を握ったままにせず、次回もう一度開けるようにする。
  dbPromise = pending;
  pending.catch(() => {
    dbPromise = null;
  });

  return pending;
}

async function withStore<T>(
  name: string,
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const db = await openDb();
  return new Promise<T>((resolve, reject) => {
    const transaction = db.transaction(name, mode);
    const request = run(transaction.objectStore(name));
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    transaction.onabort = () => reject(transaction.error);
  });
}

/** 新しく書いた順に項目を返す。 */
export async function listNotes(): Promise<GrammarNote[]> {
  const all = await withStore(
    NOTES,
    'readonly',
    (store) => store.getAll() as IDBRequest<GrammarNote[]>,
  );
  return byRecent(all);
}

export function saveNote(note: GrammarNote): Promise<IDBValidKey> {
  return withStore(NOTES, 'readwrite', (store) => store.put(note));
}

export function deleteNote(id: string): Promise<undefined> {
  return withStore(NOTES, 'readwrite', (store) => store.delete(id));
}

export function loadDrill(noteId: string): Promise<Drill | undefined> {
  return withStore(
    DRILLS,
    'readonly',
    (store) => store.get(noteId) as IDBRequest<Drill | undefined>,
  );
}

export function saveDrill(drill: Drill): Promise<IDBValidKey> {
  return withStore(DRILLS, 'readwrite', (store) => store.put(drill));
}

export function deleteDrill(noteId: string): Promise<undefined> {
  return withStore(DRILLS, 'readwrite', (store) => store.delete(noteId));
}

/** 作った音を出す。無ければ undefined。 */
export async function loadClip(key: string): Promise<Blob | undefined> {
  const row = await withStore(
    CLIPS,
    'readonly',
    (store) => store.get(key) as IDBRequest<{ key: string; blob: Blob } | undefined>,
  );
  return row?.blob;
}

export function saveClip(key: string, blob: Blob): Promise<IDBValidKey> {
  return withStore(CLIPS, 'readwrite', (store) => store.put({ key, blob }));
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
