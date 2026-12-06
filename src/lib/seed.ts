import { byRecent, isGrammarNote, type GrammarNote } from './notes';
import data from './seed.json';

/**
 * 初めて開いた端末に入れておく文法書の中身。
 *
 * 保存はブラウザの中だけなので、端末を変えると空から始まってしまう。
 * 取り込みの手間を踏ませず、開いた時点で読めるようにしておく。
 */
export const SEED_NOTES: GrammarNote[] = byRecent(
  (data.notes as unknown[]).filter(isGrammarNote),
);

const FLAG = 'grammarshcool.seeded';

/** 一度入れたら二度と入れない。自分で全部消したものを復活させないため。 */
export function hasSeeded(): boolean {
  try {
    return window.localStorage.getItem(FLAG) !== null;
  } catch {
    // localStorage が使えない環境では、入れた印を残せない。毎回入れるよりは入れない。
    return true;
  }
}

export function markSeeded(): void {
  try {
    window.localStorage.setItem(FLAG, String(Date.now()));
  } catch {
    // 印が残せなくても、この回の表示は成り立っている。
  }
}
