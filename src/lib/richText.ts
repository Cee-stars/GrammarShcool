/** 文のひとかたまり。太字かどうかだけを持つ。 */
export interface TextPart {
  text: string;
  bold: boolean;
}

/** `**ここ**` を太字の印として扱う。Markdown と同じ書き方なので、書き出しもそのまま通る。 */
const BOLD = /\*\*([^*\n]+)\*\*/g;

/** 表示用に、太字の部分とそれ以外に切り分ける。 */
export function splitBold(text: string): TextPart[] {
  const parts: TextPart[] = [];
  let last = 0;

  for (const match of text.matchAll(BOLD)) {
    const at = match.index ?? 0;
    if (at > last) parts.push({ text: text.slice(last, at), bold: false });
    parts.push({ text: match[1], bold: true });
    last = at + match[0].length;
  }

  if (last < text.length) parts.push({ text: text.slice(last), bold: false });
  return parts;
}

/** 太字の印が 1 つでもあるか。表示側で組み立てを省くために使う。 */
export function hasBold(text: string): boolean {
  return new RegExp(BOLD.source).test(text);
}

export interface Selection {
  text: string;
  start: number;
  end: number;
}

/**
 * 選んだところを太字にする。すでに太字なら外す。
 * 選んでいなければ印だけ置き、あいだにカーソルを移す（そのまま打てば太字になる）。
 */
export function toggleBold(text: string, start: number, end: number): Selection {
  if (start === end) {
    return { text: `${text.slice(0, start)}****${text.slice(start)}`, start: start + 2, end: start + 2 };
  }

  const selected = text.slice(start, end);

  // 印ごと選んでいる場合。
  if (selected.length > 4 && selected.startsWith('**') && selected.endsWith('**')) {
    const inner = selected.slice(2, -2);
    return { text: text.slice(0, start) + inner + text.slice(end), start, end: start + inner.length };
  }

  // 印の内側だけを選んでいる場合。
  if (text.slice(start - 2, start) === '**' && text.slice(end, end + 2) === '**') {
    return {
      text: text.slice(0, start - 2) + selected + text.slice(end + 2),
      start: start - 2,
      end: end - 2,
    };
  }

  return {
    text: `${text.slice(0, start)}**${selected}**${text.slice(end)}`,
    start: start + 2,
    end: end + 2,
  };
}
