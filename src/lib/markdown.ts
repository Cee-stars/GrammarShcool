import { byLearned, type GrammarNote } from './notes';

/**
 * 全項目を 1 本の Markdown にする。
 *
 * アプリが壊れても、飽きても、中身は読める形で残したい。
 * 「いつか見るときのために」作るものなので、データの出口はアプリより長生きさせる。
 */
export function toMarkdown(notes: GrammarNote[], now = Date.now()): string {
  const head = [
    '# 文法メモ',
    '',
    `${notes.length} 項目 · ${date(now)} に書き出し`,
    '',
    '学んだ順に並んでいる。探すときはタグ（`#時制` など）で検索する。',
  ].join('\n');

  // 読み物として読むので、学んだ順に下へ並べる。
  const body = byLearned(notes).map(section);

  return [head, ...body].join('\n\n---\n\n') + '\n';
}

function section(note: GrammarNote): string {
  const parts: string[] = [`## ${note.title || '(見出しなし)'}`];

  const tags = note.tags.map((tag) => `\`#${tag}\``).join(' ');
  parts.push([tags, date(note.createdAt)].filter((piece) => piece !== '').join(' · '));

  if (note.met.length > 0) {
    // 画面では足したものがすぐ見えるよう新しい順だが、こちらは読み物なので出会った順。
    // 最初に出会った文が錨になり、下に続くのが「また出会った」記録になる。
    const met = [...note.met].sort((a, b) => a.addedAt - b.addedAt);
    parts.push(['**出会った文**', ...met.map(quote)].join('\n\n'));
  }
  if (note.summary !== '') {
    parts.push(`**一言で**\n${note.summary}`);
  }
  if (note.why !== '') {
    parts.push(`**なぜそうなるか**\n${note.why}`);
  }
  if (note.contrasts.length > 0) {
    parts.push(
      [
        '**混ざりやすいもの**',
        '',
        '| 形 | 言っていること |',
        '| --- | --- |',
        ...note.contrasts.map((row) => `| ${cell(row.form)} | ${cell(row.means)} |`),
      ].join('\n'),
    );
  }

  return parts.join('\n\n');
}

/** 引用の中では行ごとに `>` が要る。出どころは文の下に添える。 */
function quote(entry: { text: string; from: string }): string {
  const lines = entry.text.split('\n').map((line) => `> ${line}`);
  if (entry.from !== '') lines.push('>', `> — ${entry.from}`);
  return lines.join('\n');
}

/** 表のセルは改行できず、`|` が区切りになってしまう。 */
function cell(text: string): string {
  return text.replace(/\|/g, '\\|').replace(/\n+/g, ' ');
}

function date(time: number): string {
  const d = new Date(time);
  const month = `${d.getMonth() + 1}`.padStart(2, '0');
  const day = `${d.getDate()}`.padStart(2, '0');
  return `${d.getFullYear()}-${month}-${day}`;
}
