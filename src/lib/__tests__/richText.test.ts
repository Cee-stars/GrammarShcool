import { describe, expect, it } from 'vitest';
import { hasBold, splitBold, toggleBold } from '../richText';

describe('splitBold', () => {
  it('** で囲まれたところを太字として切り分ける', () => {
    expect(splitBold('そこで**完了形**の力を借ります。')).toEqual([
      { text: 'そこで', bold: false },
      { text: '完了形', bold: true },
      { text: 'の力を借ります。', bold: false },
    ]);
  });

  it('印が無ければそのまま 1 つ', () => {
    expect(splitBold('印の無い文。')).toEqual([{ text: '印の無い文。', bold: false }]);
  });

  it('1 つの文に何度でも置ける', () => {
    expect(splitBold('**A**と**B**').filter((part) => part.bold).map((part) => part.text)).toEqual([
      'A',
      'B',
    ]);
  });

  it('閉じていない印は太字にしない。書いている途中で崩れないため', () => {
    expect(splitBold('**書きかけ')).toEqual([{ text: '**書きかけ', bold: false }]);
  });

  it('行をまたぐ印は太字にしない。閉じ忘れが段落ごと太字にするのを防ぐ', () => {
    expect(splitBold('**上\n下**').every((part) => !part.bold)).toBe(true);
  });

  it('空文字でも落ちない', () => {
    expect(splitBold('')).toEqual([]);
  });
});

describe('hasBold', () => {
  it('印があるかを見る', () => {
    expect(hasBold('**あり**')).toBe(true);
    expect(hasBold('なし')).toBe(false);
  });
});

describe('toggleBold', () => {
  it('選んだところを太字にする', () => {
    expect(toggleBold('完了形の力', 0, 3)).toEqual({ text: '**完了形**の力', start: 2, end: 5 });
  });

  it('印ごと選び直せば外れる', () => {
    expect(toggleBold('**完了形**の力', 0, 7)).toEqual({ text: '完了形の力', start: 0, end: 3 });
  });

  it('印の内側だけを選んでも外れる', () => {
    expect(toggleBold('**完了形**の力', 2, 5)).toEqual({ text: '完了形の力', start: 0, end: 3 });
  });

  it('選んでいなければ印だけ置いて、あいだにカーソルを移す', () => {
    expect(toggleBold('ここ', 2, 2)).toEqual({ text: 'ここ****', start: 4, end: 4 });
  });
});
