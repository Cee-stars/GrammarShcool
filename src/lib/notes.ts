/**
 * 文法項目 1 件。
 *
 * 市販の文法書と違うのは `met` だけ。例文が作り物ではなく、自分が実際に詰まった文なので、
 * 読み返したときに「あの時の自分」ごと戻ってくる。だから中心に置く。
 */
export interface GrammarNote {
  id: string;
  /** 見出し。「現在完了は過去の話ではなく、今の話」のような、自分の言葉の一文。 */
  title: string;
  /** 出会った文。再会したら新しい項目を作らずここに足す。 */
  met: Met[];
  /** 一言で。 */
  summary: string;
  /** なぜそうなるか。自分の理解。間違っていてもいい。 */
  why: string;
  /** 混ざりやすいもの。 */
  contrasts: Contrast[];
  tags: string[];
  createdAt: number;
  updatedAt: number;
}

/** 出会った 1 回。 */
export interface Met {
  text: string;
  /** どの教材で出てきたか。 */
  from: string;
  addedAt: number;
}

/** 混ざりやすい形と、それが言っていること。 */
export interface Contrast {
  form: string;
  means: string;
}

function newId(): string {
  // randomUUID は Safari 15.4 より前と、https ではない場所では無い。
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/** 書き始めの 1 件。空欄だらけでも保存できることが大事なので、中身は空で作る。 */
export function newNote(now = Date.now()): GrammarNote {
  return {
    id: newId(),
    title: '',
    met: [],
    summary: '',
    why: '',
    contrasts: [],
    tags: [],
    createdAt: now,
    updatedAt: now,
  };
}

/**
 * 保存を通す条件。見出しだけ。
 *
 * 全部の欄を必須にすると書かなくなる。書きかけで置けることのほうが、
 * 揃っていることより価値がある（埋まっていない項目は一覧で印が付く）。
 */
export function canSave(note: GrammarNote): boolean {
  return note.title.trim() !== '';
}

/** 空欄を落として整える。保存の直前に通す。 */
export function tidy(note: GrammarNote, now = Date.now()): GrammarNote {
  return {
    ...note,
    title: note.title.trim(),
    summary: note.summary.trim(),
    why: note.why.trim(),
    met: dedupeMet(
      note.met.map((met) => ({
        ...met,
        text: met.text.trim(),
        from: met.from.trim(),
      })),
    ),
    contrasts: note.contrasts
      .map((row) => ({ form: row.form.trim(), means: row.means.trim() }))
      .filter((row) => row.form !== '' || row.means !== ''),
    // 区切りは読点とカンマなので、繋ぎ直すときも空白ではなくカンマで繋ぐ。
    tags: normalizeTags(note.tags.join(',')),
    updatedAt: now,
  };
}

/**
 * `#時制, have+過去分詞、完了` のような入力を、記号と重複を落としたタグの並びにする。
 *
 * 区切るのは読点とカンマと改行だけ。空白では切らない。
 * 空白でも切っていたため、見出しをそのまま貼ると 1 語ずつのタグに割れていた。
 */
export function normalizeTags(input: string): string[] {
  const tags = input
    .split(/[,、\n]+/)
    .map((tag) => tag.replace(/^[#＃]+/, '').trim())
    .filter((tag) => tag !== '');
  return [...new Set(tags)];
}

/**
 * 再会したら新しい項目を作らず、ここに 1 件足す。
 * `met.length` が「何回ぶつかったか」になり、掴めていない文法が並び替えだけで浮き上がる。
 */
export function addMet(note: GrammarNote, met: Met): GrammarNote {
  const text = met.text.trim();
  if (text === '') return note;
  // 同じ文を二度足さない。同じ教材を練習し直すと起きる。
  if (note.met.some((existing) => existing.text.trim().toLowerCase() === text.toLowerCase())) {
    return note;
  }
  return {
    ...note,
    met: [{ ...met, text, from: met.from.trim() }, ...note.met],
    updatedAt: met.addedAt,
  };
}

/**
 * 同じ記録を二度持たない形にする。先に出てきたほうを残す。
 *
 * 同じ記録かどうかは、まず `addedAt` で見る。文そのものは書き直せてしまうので、
 * 文を鍵にすると「直した文」と「直す前の文」が別物に見え、二つ並んでしまう。
 * 足した時刻は書き直しても動かないので、同じ記録だと分かる。
 * 時刻が違っても文が同じなら、読む側には同じものなので、やはり一つにする。
 */
export function dedupeMet(met: Met[]): Met[] {
  const times = new Set<number>();
  const texts = new Set<string>();
  const kept: Met[] = [];

  for (const one of met) {
    const text = one.text.trim().toLowerCase();
    if (text === '' || times.has(one.addedAt) || texts.has(text)) continue;
    times.add(one.addedAt);
    texts.add(text);
    kept.push(one);
  }

  return kept;
}

/** 新しく書いた順。普段の並び。 */
export function byRecent(notes: GrammarNote[]): GrammarNote[] {
  return [...notes].sort((a, b) => b.updatedAt - a.updatedAt);
}

/** 何度もぶつかっている順。掴めていない文法が先に出る。 */
export function byStuck(notes: GrammarNote[]): GrammarNote[] {
  return [...notes].sort((a, b) => b.met.length - a.met.length || b.updatedAt - a.updatedAt);
}

/** 学んだ順。下へ足していく読み物として読むときの並び。書き出しもこの順。 */
export function byLearned(notes: GrammarNote[]): GrammarNote[] {
  return [...notes].sort((a, b) => a.createdAt - b.createdAt);
}

/**
 * 書きかけ。なぜそうなるかを自分の言葉にできていない、または出会った文が無いもの。
 * これがそのまま、埋めるべき宿題の一覧になる。
 */
export function isUnfinished(note: GrammarNote): boolean {
  return note.why.trim() === '' || note.met.length === 0;
}

/** 検索で舐める範囲。日本語の見出しと英語の形、どちらで思い出しても当たるようにする。 */
function haystack(note: GrammarNote): string {
  return [
    note.title,
    note.summary,
    note.why,
    ...note.tags,
    ...note.met.map((met) => `${met.text} ${met.from}`),
    ...note.contrasts.map((row) => `${row.form} ${row.means}`),
  ].join('\n');
}

/** 空白で区切った語をすべて含むものを返す。`#時制` のように書かれても当たる。 */
export function search(notes: GrammarNote[], query: string): GrammarNote[] {
  const terms = query
    .toLowerCase()
    .split(/\s+/)
    .map((term) => term.replace(/^#+/, ''))
    .filter((term) => term !== '');
  if (terms.length === 0) return notes;

  return notes.filter((note) => {
    const hay = haystack(note).toLowerCase();
    return terms.every((term) => hay.includes(term));
  });
}

/** 語の単位で突き合わせる。`as` が `last` に当たらないよう、部分一致では見ない。 */
function wordsOf(text: string): string[] {
  return text.toLowerCase().match(/[a-z][a-z']*/g) ?? [];
}

/**
 * 貼った文に近い既存項目を返す。新規作成の入口で「これ？」と出すためのもの。
 *
 * 同じ文法の項目が 3 つ 4 つに散るのを、作る前に止めたい。人の記憶に任せると必ず散る。
 */
export function similarTo(notes: GrammarNote[], text: string, limit = 3): GrammarNote[] {
  const target = [...new Set(wordsOf(text))];
  if (target.length === 0) return [];

  const docs = notes.map((note) => ({
    note,
    words: new Set(wordsOf(haystack(note))),
  }));

  // どの項目にも出てくる語（the, a, I …）は手がかりにならない。
  // 逆に 1 つ 2 つの項目にしか出てこない語（been, unless …）は強く効く。
  // 文法を担うのは機能語のほうなので、よくある語として捨てるのではなく、重みを下げる。
  const spread = new Map<string, number>();
  for (const word of target) {
    spread.set(word, docs.filter((doc) => doc.words.has(word)).length);
  }

  return docs
    .map(({ note, words }) => {
      let score = 0;
      for (const word of target) {
        if (!words.has(word)) continue;
        score += 1 / (spread.get(word) || 1);
      }
      return { note, score };
    })
    .filter((scored) => scored.score > 0)
    .sort((a, b) => b.score - a.score || b.note.updatedAt - a.note.updatedAt)
    .slice(0, limit)
    .map((scored) => scored.note);
}

/** 読み込むのは人が触れるファイルなので、形を確かめてから受け入れる。 */
export function isGrammarNote(value: unknown): value is GrammarNote {
  if (!value || typeof value !== 'object') return false;
  const note = value as Partial<GrammarNote>;
  return (
    typeof note.id === 'string' &&
    note.id !== '' &&
    typeof note.title === 'string' &&
    typeof note.summary === 'string' &&
    typeof note.why === 'string' &&
    Array.isArray(note.met) &&
    note.met.every(isMet) &&
    Array.isArray(note.contrasts) &&
    note.contrasts.every(isContrast) &&
    Array.isArray(note.tags) &&
    note.tags.every((tag) => typeof tag === 'string') &&
    typeof note.createdAt === 'number' &&
    typeof note.updatedAt === 'number'
  );
}

function isMet(value: unknown): value is Met {
  if (!value || typeof value !== 'object') return false;
  const met = value as Partial<Met>;
  return (
    typeof met.text === 'string' && typeof met.from === 'string' && typeof met.addedAt === 'number'
  );
}

function isContrast(value: unknown): value is Contrast {
  if (!value || typeof value !== 'object') return false;
  const row = value as Partial<Contrast>;
  return typeof row.form === 'string' && typeof row.means === 'string';
}

/** 出会った記録を突き合わせる。先に渡したほうを正とする。 */
function mergeMet(preferred: Met[], other: Met[]): Met[] {
  return dedupeMet([...preferred, ...other]).sort((a, b) => b.addedAt - a.addedAt);
}

/**
 * 既存と取り込んだものを混ぜる。本文は更新が新しいほうを採る。
 * ただし出会った文は消さずに両方残す。別の教材で出会った記録は、どちらも事実なので足し算になる。
 */
export function mergeNotes(existing: GrammarNote[], incoming: GrammarNote[]): GrammarNote[] {
  const byId = new Map(existing.map((note) => [note.id, note]));

  for (const note of incoming) {
    const current = byId.get(note.id);
    if (!current) {
      byId.set(note.id, note);
      continue;
    }

    const newer = note.updatedAt > current.updatedAt ? note : current;
    const older = newer === note ? current : note;

    byId.set(note.id, {
      ...newer,
      met: mergeMet(newer.met, older.met),
      createdAt: Math.min(current.createdAt, note.createdAt),
      updatedAt: Math.max(current.updatedAt, note.updatedAt),
    });
  }

  return byRecent([...byId.values()]);
}
