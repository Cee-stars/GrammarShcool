import { describe, expect, it } from 'vitest';
import { toMarkdown } from '../markdown';
import { newNote, type GrammarNote } from '../notes';

function note(over: Partial<GrammarNote> = {}): GrammarNote {
  return { ...newNote(1000), title: '見出し', ...over };
}

const NOV_30 = new Date(2026, 10, 30).getTime();

describe('toMarkdown', () => {
  it('件数と書き出した日を頭に置く', () => {
    const text = toMarkdown([note(), note()], NOV_30);
    expect(text).toContain('# 文法メモ');
    expect(text).toContain('2 項目 · 2026-11-30 に書き出し');
  });

  it('1 項目を見出し・タグ・出会った文・一言で・なぜ・表の順に書く', () => {
    const text = toMarkdown(
      [
        note({
          title: '現在完了は過去の話ではなく、今の話',
          tags: ['時制', 'have+過去分詞'],
          met: [{ text: "I've lost my keys.", from: 'TED の動画', addedAt: NOV_30 }],
          summary: '過去に起きたことを、今どうなっているかを言うために使う。',
          why: 'have は本来「持っている」。',
          contrasts: [{ form: 'I lost my keys.', means: 'なくした（今あるかは不明）' }],
          createdAt: NOV_30,
        }),
      ],
      NOV_30,
    );

    expect(text).toContain('## 現在完了は過去の話ではなく、今の話');
    expect(text).toContain('`#時制` `#have+過去分詞` · 2026-11-30');
    expect(text).toContain("> I've lost my keys.");
    expect(text).toContain('> — TED の動画');
    expect(text).toContain('**一言で**');
    expect(text).toContain('| I lost my keys. | なくした（今あるかは不明） |');
  });

  it('複数行の文は行ごとに引用にする', () => {
    const text = toMarkdown(
      [note({ met: [{ text: 'A.\nB.', from: '', addedAt: NOV_30 }] })],
      NOV_30,
    );
    expect(text).toContain('> A.\n> B.');
    // 出どころが空なら添えない。
    expect(text).not.toContain('— ');
  });

  it('表のセルの区切り記号を逃がす', () => {
    const text = toMarkdown(
      [note({ contrasts: [{ form: 'a | b', means: '1 行に\nまとめる' }] })],
      NOV_30,
    );
    expect(text).toContain('| a \\| b | 1 行に まとめる |');
  });

  it('空の欄は書かない', () => {
    const text = toMarkdown([note({ summary: '', why: '', met: [], contrasts: [] })], NOV_30);
    expect(text).not.toContain('**一言で**');
    expect(text).not.toContain('**なぜそうなるか**');
    expect(text).not.toContain('**出会った文**');
  });

  it('学んだ順に並べる', () => {
    const text = toMarkdown(
      [note({ title: '後', createdAt: 900 }), note({ title: '先', createdAt: 100 })],
      NOV_30,
    );
    expect(text.indexOf('## 先')).toBeLessThan(text.indexOf('## 後'));
  });

  it('見出しが空でも落ちない', () => {
    expect(toMarkdown([note({ title: '' })], NOV_30)).toContain('## (見出しなし)');
  });
});

describe('出会った文の並び', () => {
  it('書き出しでは出会った順に並べる（画面は新しい順）', () => {
    const text = toMarkdown(
      [
        note({
          met: [
            { text: 'Have you eaten?', from: '', addedAt: 2000 },
            { text: "I've lost my keys.", from: '', addedAt: 1000 },
          ],
        }),
      ],
      NOV_30,
    );
    expect(text.indexOf("> I've lost my keys.")).toBeLessThan(text.indexOf('> Have you eaten?'));
  });
});
