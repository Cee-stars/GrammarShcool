import { describe, expect, it } from 'vitest';
import {
  buildPrompt,
  carryOver,
  options,
  parseDrill,
  recordRound,
  type Drill,
  type DrillItem,
} from '../drill';
import { newNote, type GrammarNote } from '../notes';

function note(over: Partial<GrammarNote> = {}): GrammarNote {
  return {
    ...newNote(1000),
    id: 'n1',
    title: '関係代名詞 what',
    summary: 'what S V で「S が V すること」。',
    met: [{ text: 'What I want is a new watch.', from: '教材', addedAt: 1000 }],
    ...over,
  };
}

const ITEM = {
  en: 'What my dad wants is a new car.',
  chunks: ['What my dad wants', 'is', 'a new car'],
  key: 'is',
  ja: '父が欲しいのは新しい車だ。',
  q: '欲しがっているのは？',
  a: '父',
  b: '話し手',
  type: 'target',
  cause: '長い主語',
};

const body = (over: Record<string, unknown> = {}) =>
  JSON.stringify({
    grammar: '関係代名詞 what',
    sign: 'What で始まって do/did が来なければ、説明文。',
    sounds: [{ text: 'What I', ipa: '[wʌɾaɪ]', kana: 'ワライ' }],
    items: [ITEM],
    ...over,
  });

function drill(over: Partial<Drill> = {}): Drill {
  const parsed = parseDrill(body(), note());
  if (!parsed.ok) throw new Error(parsed.error);
  return { ...parsed.drill, ...over };
}

describe('buildPrompt', () => {
  it('文法名とノートの中身を入れる', () => {
    const prompt = buildPrompt(note(), null);
    expect(prompt).toContain('文法名：関係代名詞 what');
    expect(prompt).toContain('What I want is a new watch.');
  });

  it('書き出し用の見出しを混ぜない（ノートの中身だけ渡す）', () => {
    const prompt = buildPrompt(note(), null);
    expect(prompt).toContain('## 関係代名詞 what');
    expect(prompt).not.toContain('に書き出し');
    expect(prompt).not.toContain('学んだ順に並んでいる');
  });

  it('日本語として二通りに読める質問を作らせない', () => {
    // 「わくわくしているのは？」は「〜のは遠足だ」とも読めて、どちらの選択肢も正しく見える。
    const prompt = buildPrompt(note(), null);
    expect(prompt).toContain('答えの種類が分かる形で書く');
    expect(prompt).toContain('わくわくしているのは誰？');
  });

  it('履歴が無ければ「なし」と書く（空欄のまま渡さない）', () => {
    const prompt = buildPrompt(note(), null);
    expect(prompt).toContain('- 前回間違えた文：\nなし');
    expect(prompt).toContain('- 使用済みの文：\nなし');
  });

  it('間違えた文と出した文を渡す', () => {
    const prompt = buildPrompt(note(), drill({ wrong: ['He is bored.'], used: ['He is boring.'] }));
    expect(prompt).toContain('- He is bored.');
    expect(prompt).toContain('- He is boring.');
  });
});

describe('parseDrill', () => {
  it('取り込んで、出した文を覚える', () => {
    const parsed = parseDrill(body(), note());
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    expect(parsed.drill.noteId).toBe('n1');
    expect(parsed.drill.items).toHaveLength(1);
    expect(parsed.drill.sounds[0].kana).toBe('ワライ');
    expect(parsed.drill.used).toEqual(['What my dad wants is a new car.']);
  });

  it('前置きや ``` が付いていても通す（人が貼るので混ざる）', () => {
    const parsed = parseDrill(`はい、作りました。\n\n\`\`\`json\n${body()}\n\`\`\`\n`, note());
    expect(parsed.ok).toBe(true);
  });

  it('問題が無ければ、どこが足りないかを返す', () => {
    const parsed = parseDrill(body({ items: [] }), note());
    expect(parsed).toEqual({ ok: false, error: '問題が 1 問もありません（items が空です）。' });
  });

  it('二択が欠けた問題は落とす', () => {
    const parsed = parseDrill(body({ items: [ITEM, { ...ITEM, b: '' }] }), note());
    expect(parsed.ok && parsed.drill.items).toHaveLength(1);
  });

  it('二択が同じ問題は落とす（押せば必ず正解になってしまう）', () => {
    const parsed = parseDrill(
      body({ items: [ITEM, { ...ITEM, en: 'B.', a: '同じ', b: '同じ' }] }),
      note(),
    );
    expect(parsed.ok && parsed.drill.items).toHaveLength(1);
  });

  it('JSON として読めなければ、そう言う', () => {
    expect(parseDrill('問題を作れませんでした', note()).ok).toBe(false);
  });

  it('区切りが無ければ英文そのものを区切りにする', () => {
    const parsed = parseDrill(body({ items: [{ ...ITEM, chunks: [] }] }), note());
    expect(parsed.ok && parsed.drill.items[0].chunks).toEqual(['What my dad wants is a new car.']);
  });

  it('ひっかけかどうかを読む', () => {
    const parsed = parseDrill(body({ items: [{ ...ITEM, type: 'trap' }] }), note());
    expect(parsed.ok && parsed.drill.items[0].type).toBe('trap');
  });
});

describe('recordRound', () => {
  const item = (en: string) => ({ ...ITEM, en, type: 'target' }) as DrillItem;

  it('間違えた文を覚え、出した文を積む', () => {
    const after = recordRound(drill({ used: ['古い文'] }), [
      { item: item('A.'), correct: false },
      { item: item('B.'), correct: true },
    ]);

    expect(after.wrong).toEqual(['A.']);
    expect(after.used).toContain('古い文');
    expect(after.used).toContain('B.');
  });

  it('全問できたら、間違えた文は空に戻る', () => {
    const after = recordRound(drill({ wrong: ['前の文'] }), [{ item: item('A.'), correct: true }]);
    expect(after.wrong).toEqual([]);
  });
});

describe('carryOver', () => {
  it('作り直しても、間違えた文と出した文は引き継ぐ', () => {
    const before = drill({ wrong: ['A.'], used: ['A.', 'B.'] });
    const after = carryOver(before, drill({ used: ['C.'] }));

    expect(after.wrong).toEqual(['A.']);
    expect(after.used).toEqual(['A.', 'B.', 'C.']);
  });
});

describe('options', () => {
  it('同じ文なら並びは変わらない（聞き直して入れ替わらない）', () => {
    const item = { ...ITEM, type: 'target' } as DrillItem;
    expect(options(item)).toEqual(options(item));
  });

  it('似た文が並んでも、正解が片側に寄らない', () => {
    // 1 セットぶんの、書き出しがよく似た文で見る。
    const sentences = [
      'What he said is not true.',
      'What we need is a plan.',
      'What my sister needs is more sleep.',
      'What this town needs is a new library.',
      "What I'm interested in is Japanese history.",
      'What the kids are excited about is the school trip.',
      'What my dad wants me to do is clean my room.',
      'What the teacher wants us to do is read every day.',
      'What does your brother want for his birthday?',
      'What did the woman at the front desk tell you?',
    ];
    const left = sentences.filter(
      (en) => options({ ...ITEM, en, type: 'target' } as DrillItem)[0] === ITEM.a,
    ).length;

    expect(left).toBeGreaterThanOrEqual(3);
    expect(left).toBeLessThanOrEqual(7);
  });
});
