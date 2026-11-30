import { isGrammarNote, type GrammarNote } from './notes';

/** 書き出しファイルの形。version は将来の読み込み分岐のために持たせる。 */
export interface Backup {
  app: 'grammarshcool';
  version: number;
  exportedAt: number;
  notes: GrammarNote[];
}

export const BACKUP_VERSION = 1;

export function buildBackup(notes: GrammarNote[], now = Date.now()): Backup {
  return { app: 'grammarshcool', version: BACKUP_VERSION, exportedAt: now, notes };
}

/**
 * 書き出したファイルを読む。壊れていれば理由を添えて投げる。
 * 項目の配列だけの JSON も受け付ける（手で切り貼りされることを想定）。
 */
export function parseBackup(text: string): GrammarNote[] {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('ファイルの形式が読み取れません。');
  }

  const file = (data as Partial<Backup> | null) ?? null;
  const list = Array.isArray(data) ? data : (file?.notes ?? null);
  const notes = Array.isArray(list) ? list.filter(isGrammarNote) : [];

  if (notes.length === 0) throw new Error('読み込める項目がありませんでした。');

  return notes;
}

/** 日付入りのファイル名。控えを何本も置いたときに、どれが新しいか分かる。 */
export function backupName(extension: string, now = new Date()): string {
  const stamp = now.toISOString().slice(0, 10);
  return `grammar-${stamp}.${extension}`;
}

/** 文字列をファイルとして保存させる。 */
export function download(filename: string, text: string, type: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: `${type};charset=utf-8` }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  // すぐに消すと保存が始まる前に無効になる端末があるので、少し置いてから解放する。
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
