import { toMarkdown } from './markdown';
import type { GrammarNote } from './notes';

/**
 * 聞き取りの 2 択問題。文法項目 1 件につき 1 組だけ持つ。
 *
 * 問題そのものは、このアプリでは作れない（公開している場所に鍵は置けない）。
 * 代わりに項目ごとのプロンプトを組み立てて渡し、返ってきた JSON を取り込む。
 * 作る場所は外でも、何を練習しているかは項目に紐づいたまま残る。
 */
export interface DrillItem {
  en: string;
  /** 聞き取りの区切り。答え合わせのときに、どこで切って聞けばよかったかを見せる。 */
  chunks: string[];
  /** 区切りのうち、合図になる語。 */
  key: string;
  ja: string;
  q: string;
  a: string;
  b: string;
  /** この文法の文か、形が似ているだけの引っかけか。 */
  type: 'target' | 'trap';
  cause: string;
}

/** 崩れて聞こえる部分。 */
export interface DrillSound {
  text: string;
  ipa: string;
  kana: string;
}

export interface Drill {
  noteId: string;
  grammar: string;
  /** この音が聞こえたら次に何が来るか、の 1 行。 */
  sign: string;
  sounds: DrillSound[];
  items: DrillItem[];
  /** 前回間違えた文。次に作るとき、同じ原因を練習できるように渡す。 */
  wrong: string[];
  /** これまでに出した英文。同じ文がまた出ないように渡す。 */
  used: string[];
  madeAt: number;
}

/** 採点のために持っておく 1 問ぶんの結果。 */
export interface Graded {
  item: DrillItem;
  correct: boolean;
}

const LIST_LIMIT = 40;

/**
 * 項目 1 件ぶんのプロンプトを組み立てる。
 *
 * 出題の条件を毎回書き直さずに済ませるためのもの。
 * 間違えた文と使用済みの文も一緒に渡すので、回を重ねるほど自分向きになる。
 */
export function buildPrompt(note: GrammarNote, drill: Drill | null): string {
  // 書き出しの見出し（「# 文法メモ」と、何件・いつ書き出したかの行）は問題を作るのに要らない。
  // 混ざっていると、ノートの中身ではないものまで材料にされてしまう。
  const whole = toMarkdown([note]);
  const head = whole.indexOf('## ');
  const body = (head === -1 ? whole : whole.slice(head)).trim();
  const wrong = drill?.wrong ?? [];
  const used = drill?.used ?? [];

  const list = (lines: string[]) =>
    lines.length === 0
      ? 'なし'
      : lines
          .slice(-LIST_LIMIT)
          .map((line) => `- ${line}`)
          .join('\n');

  return `あなたは英語リスニングの問題作成者です。
学習者が文法ノートに書いた文法を「聞いた瞬間に意味が取れる」ようにするための、聞き取り2択問題を作ってください。

# 学習者
- CEFR A2+。単語は中学〜高校基礎レベルで作る（知らない単語で間違えないように）
- 弱点：予想と違う語順が来ると理解が止まる

# 入力
- 文法名：${note.title}
- ノートの内容：
${body}

- 前回間違えた文：
${list(wrong)}

- 使用済みの文：
${list(used)}

# 作るもの
1. 予告サイン（1行）：「この音が聞こえたら、次に何が来るか」
2. 崩れた音（1〜3個）：この文法で崩れやすい部分を発音記号とカタカナで
3. 問題10問

# 問題のルール
- 英文は毎回新しく作る。使用済みの文と同じ文・ほぼ同じ文は使わない
- 10問中8問はこの文法の文、2問は形が似ているが別の文（ひっかけ。例：What＋S＋V に対して What＋do/did の質問文）
- 質問は日本語。単語の意味だけでは答えられず、文の形（誰が・誰に・何が・どこが本題か）を取らないと答えられない質問にする
  - 良い例：What my dad wants me to do is study harder. →「もっと勉強するのは誰？」話し手／父
  - 悪い例：「欲しいのは？」犬／ねこ（単語だけで答えられる）
- 質問は、答えの種類が分かる形で書く。人を答えさせるなら「誰が〜？」、物や事なら「何が〜？」。
  「〜しているのは？」で止めると、日本語として二通りに読めて、どちらの選択肢も正しく見えてしまう
  - 悪い例：「わくわくしているのは？」子どもたち／遠足
    →「わくわくしているのは遠足だ」とも読めるので、遠足も正しく見える
  - 良い例：「わくわくしているのは誰？」子どもたち／遠足
- 不正解の選択肢は、文の形を取り違えた時に選んでしまう答えにする（主語と目的語を逆にする、本題と前置きを逆にする など）
- 主語の長さに変化をつける（短い3問・中くらい4問・長い3問）
- 前回間違えた文があれば、その原因を推測し、同じ原因を練習できる問題を4問以上入れる
  - 原因が「長い主語」なら、主語を少しずつ長くする
  - 原因が「音」なら、崩れやすい音を含む文にする
- 英文は会話で自然に言う形にする（書き言葉っぽくしない）

# 出力（JSONのみ。説明文は書かない）
{
  "grammar": "文法名",
  "sign": "予告サイン1行",
  "sounds": [{"text": "What I", "ipa": "[wʌɾaɪ]", "kana": "ワライ"}],
  "items": [
    {
      "en": "英文",
      "chunks": ["区切り1", "区切り2", "区切り3"],
      "key": "区切りのうち強調する部分（例：is）",
      "ja": "自然な和訳",
      "q": "日本語の質問",
      "a": "正解",
      "b": "不正解",
      "type": "target または trap",
      "cause": "この問題で練習する点（長い主語／音／質問との区別 など）"
    }
  ]
}`;
}

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function parseItem(value: unknown): DrillItem | null {
  if (!value || typeof value !== 'object') return null;
  const row = value as Record<string, unknown>;

  const en = text(row.en);
  const q = text(row.q);
  const a = text(row.a);
  const b = text(row.b);
  // 読む文と、二択と、質問が無ければ問題として成り立たない。
  if (en === '' || q === '' || a === '' || b === '') return null;
  // 二択が同じでは選びようがない。押しても必ず正解になり、練習にならない。
  if (a === b) return null;

  const chunks = Array.isArray(row.chunks) ? row.chunks.map(text).filter((one) => one !== '') : [];

  return {
    en,
    chunks: chunks.length > 0 ? chunks : [en],
    key: text(row.key),
    ja: text(row.ja),
    q,
    a,
    b,
    type: row.type === 'trap' ? 'trap' : 'target',
    cause: text(row.cause),
  };
}

function parseSound(value: unknown): DrillSound | null {
  if (!value || typeof value !== 'object') return null;
  const row = value as Record<string, unknown>;
  const body = text(row.text);
  return body === '' ? null : { text: body, ipa: text(row.ipa), kana: text(row.kana) };
}

/** 貼り付けられた中身から JSON の部分だけを拾う。前置きや ``` が付いていても通す。 */
function carve(raw: string): string {
  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(raw);
  const body = fenced ? fenced[1] : raw;

  const start = body.indexOf('{');
  const end = body.lastIndexOf('}');
  return start === -1 || end <= start ? body.trim() : body.slice(start, end + 1);
}

export type Parsed = { ok: true; drill: Drill } | { ok: false; error: string };

/**
 * 貼り付けられた問題を取り込む。
 *
 * 人が貼る以上、前置きが混ざったり途中で切れたりする。
 * 黙って捨てず、どこが足りないのかを返す。
 */
export function parseDrill(raw: string, note: GrammarNote, now = Date.now()): Parsed {
  if (raw.trim() === '') return { ok: false, error: '貼り付けられていません。' };

  let value: unknown;
  try {
    value = JSON.parse(carve(raw));
  } catch {
    return { ok: false, error: 'JSON として読めません。全部を貼れているか確かめてください。' };
  }

  if (!value || typeof value !== 'object') return { ok: false, error: 'JSON の形が違います。' };
  const root = value as Record<string, unknown>;

  const items = Array.isArray(root.items)
    ? root.items.map(parseItem).filter((item): item is DrillItem => item !== null)
    : [];
  if (items.length === 0) {
    return { ok: false, error: '問題が 1 問もありません（items が空です）。' };
  }

  const sounds = Array.isArray(root.sounds)
    ? root.sounds.map(parseSound).filter((sound): sound is DrillSound => sound !== null)
    : [];

  return {
    ok: true,
    drill: {
      noteId: note.id,
      grammar: text(root.grammar) || note.title,
      sign: text(root.sign),
      sounds,
      items,
      wrong: [],
      used: items.map((item) => item.en),
      madeAt: now,
    },
  };
}

/**
 * 一回ぶんの結果を覚える。
 *
 * 間違えた文は次に作るときの材料なので、前のぶんは上書きしてよい（直近の弱点を見たい）。
 * 出した文は積む（同じ文がまた出ないように、ずっと避け続ける）。
 */
export function recordRound(drill: Drill, graded: Graded[]): Drill {
  const wrong = graded.filter((one) => !one.correct).map((one) => one.item.en);
  const used = [...new Set([...drill.used, ...graded.map((one) => one.item.en)])];
  return { ...drill, wrong, used: used.slice(-200) };
}

/** 新しい問題を作るときも、間違えた文と出した文は引き継ぐ。 */
export function carryOver(previous: Drill | null, next: Drill): Drill {
  if (!previous) return next;
  return {
    ...next,
    wrong: previous.wrong,
    used: [...new Set([...previous.used, ...next.used])].slice(-200),
  };
}

/**
 * 二択の並び。正解がいつも同じ側にあると、形を取らずに押せてしまう。
 * 文ごとに決めて、聞き直しても入れ替わらないようにする。
 */
export function options(item: DrillItem): [string, string] {
  // 似た文が並ぶので、混ざりの弱い計算だと正解が片側に寄る（実際に 10 問中 9 問が右に出た）。
  let hash = 0x811c9dc5;
  for (const letter of item.en) {
    hash ^= letter.charCodeAt(0);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return ((hash >>> 7) & 1) === 0 ? [item.a, item.b] : [item.b, item.a];
}
