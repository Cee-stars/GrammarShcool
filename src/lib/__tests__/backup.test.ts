import { describe, expect, it } from 'vitest';
import { backupName, buildBackup, parseBackup } from '../backup';
import { newNote, type GrammarNote } from '../notes';

function note(over: Partial<GrammarNote> = {}): GrammarNote {
  return { ...newNote(1000), title: '見出し', ...over };
}

describe('parseBackup', () => {
  it('書き出したファイルを読む', () => {
    const text = JSON.stringify(buildBackup([note({ id: 'a' })], 5000));
    expect(parseBackup(text).map((entry) => entry.id)).toEqual(['a']);
  });

  it('項目の配列だけの JSON も受け付ける', () => {
    expect(parseBackup(JSON.stringify([note({ id: 'a' })]))).toHaveLength(1);
  });

  it('混ざった壊れた項目は捨てて、読めるものだけ受け入れる', () => {
    const text = JSON.stringify({ notes: [note({ id: 'a' }), { id: 'b' }] });
    expect(parseBackup(text).map((entry) => entry.id)).toEqual(['a']);
  });

  it('JSON でなければ理由を添えて投げる', () => {
    expect(() => parseBackup('文法メモ')).toThrow('ファイルの形式が読み取れません。');
  });

  it('読めるものが無ければ投げる', () => {
    expect(() => parseBackup('{"notes":[]}')).toThrow('読み込める項目がありませんでした。');
  });
});

describe('backupName', () => {
  it('日付入りの名前にする', () => {
    expect(backupName('md', new Date('2026-11-30T12:00:00Z'))).toBe('grammar-2026-11-30.md');
  });
});
