import { describe, expect, it } from 'vitest';
import { newNote, type GrammarNote } from '../notes';
import {
  buildPayload,
  isSyncPayload,
  mergeWithRemote,
  normalizeEndpoint,
  reviveSettings,
  signature,
  validateDraft,
} from '../sync';

function note(over: Partial<GrammarNote> = {}): GrammarNote {
  return { ...newNote(1000), title: '見出し', ...over };
}

const KEY = 'abcdefghijklmnopqrstuvwxyz';

describe('normalizeEndpoint', () => {
  it('末尾の / を落として揃える', () => {
    expect(normalizeEndpoint(' https://a.workers.dev/ ')).toBe('https://a.workers.dev');
  });

  it('https でなければ受け付けない。鍵を平文で載せるため', () => {
    expect(normalizeEndpoint('http://a.workers.dev')).toBeNull();
    expect(normalizeEndpoint('workers.dev')).toBeNull();
    expect(normalizeEndpoint('')).toBeNull();
  });
});

describe('validateDraft', () => {
  it('URL と鍵が揃っていれば通す', () => {
    const checked = validateDraft({ endpoint: 'https://a.workers.dev', key: KEY });
    expect(checked).toEqual({ ok: true, settings: { endpoint: 'https://a.workers.dev', key: KEY } });
  });

  it('短い鍵は断る。総当たりで他人の棚に当たりうる', () => {
    const checked = validateDraft({ endpoint: 'https://a.workers.dev', key: 'みじかい' });
    expect(checked.ok).toBe(false);
  });
});

describe('reviveSettings', () => {
  it('壊れた保存は捨てる', () => {
    expect(reviveSettings({ endpoint: 'https://a.workers.dev', key: KEY })).not.toBeNull();
    expect(reviveSettings({ endpoint: 'https://a.workers.dev' })).toBeNull();
    expect(reviveSettings(null)).toBeNull();
  });
});

describe('isSyncPayload', () => {
  it('形の合わないものは受け入れない', () => {
    expect(isSyncPayload(buildPayload([note()]))).toBe(true);
    expect(isSyncPayload({ notes: [{ id: 'x' }] })).toBe(false);
    expect(isSyncPayload(null)).toBe(false);
  });
});

describe('signature', () => {
  it('出会った文が増えただけでも変わる', () => {
    const before = note({ id: 'a', met: [] });
    const after = { ...before, met: [{ text: 'x', from: '', addedAt: 1 }] };
    expect(signature([before])).not.toBe(signature([after]));
  });

  it('並び順では変わらない', () => {
    const a = note({ id: 'a' });
    const b = note({ id: 'b' });
    expect(signature([a, b])).toBe(signature([b, a]));
  });
});

describe('mergeWithRemote', () => {
  it('置き場が空なら、手元にあるものを押す', () => {
    expect(mergeWithRemote([note()], null)).toMatchObject({ shouldPush: true, shouldApply: false });
  });

  it('どちらも空なら何もしない', () => {
    expect(mergeWithRemote([], null)).toMatchObject({ shouldPush: false, shouldApply: false });
  });

  it('置き場にだけある項目は書き戻す', () => {
    const result = mergeWithRemote([], buildPayload([note({ id: 'remote' })]));
    expect(result.shouldApply).toBe(true);
    expect(result.shouldPush).toBe(false);
    expect(result.notes.map((entry) => entry.id)).toEqual(['remote']);
  });

  it('手元にだけある項目は押す', () => {
    const shared = note({ id: 'shared' });
    const result = mergeWithRemote([shared, note({ id: 'local' })], buildPayload([shared]));
    expect(result.shouldPush).toBe(true);
    expect(result.shouldApply).toBe(false);
  });

  it('両方で書いていたら、どちらも残す', () => {
    const result = mergeWithRemote(
      [note({ id: 'local' })],
      buildPayload([note({ id: 'remote' })]),
    );
    expect(result.shouldPush && result.shouldApply).toBe(true);
    expect(result.notes.map((entry) => entry.id).sort()).toEqual(['local', 'remote']);
  });

  it('同じ項目を両方で直していたら、新しい方の本文を採り、出会った文は両方残す', () => {
    const here = note({
      id: 'same',
      why: 'こちらの理解',
      met: [{ text: 'A', from: '', addedAt: 1 }],
      updatedAt: 1000,
    });
    const there = note({
      id: 'same',
      why: '書き直した理解',
      met: [{ text: 'B', from: '', addedAt: 2 }],
      updatedAt: 2000,
    });

    const [merged] = mergeWithRemote([here], buildPayload([there])).notes;
    expect(merged.why).toBe('書き直した理解');
    expect(merged.met.map((entry) => entry.text).sort()).toEqual(['A', 'B']);
  });

  it('揃っていれば通信しない', () => {
    const same = note({ id: 'same' });
    expect(mergeWithRemote([same], buildPayload([same]))).toMatchObject({
      shouldPush: false,
      shouldApply: false,
    });
  });
});
