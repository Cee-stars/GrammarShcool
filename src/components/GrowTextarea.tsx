import { forwardRef, useImperativeHandle, useLayoutEffect, useRef } from 'react';
import type { TextareaHTMLAttributes } from 'react';

type Props = TextareaHTMLAttributes<HTMLTextAreaElement> & { value: string };

/**
 * 同じ見た目の写しを隣に置いて、中身に必要な高さを測る。
 *
 * `class` ごと複製するので字も余白も同じ。幅だけは流れから外れると縮むので与える。
 */
function measure(area: HTMLTextAreaElement, border: number): number {
  const ghost = area.cloneNode(false) as HTMLTextAreaElement;
  ghost.value = area.value;
  ghost.setAttribute('aria-hidden', 'true');
  ghost.tabIndex = -1;
  ghost.style.position = 'absolute';
  ghost.style.left = '-9999px';
  ghost.style.top = '0';
  ghost.style.visibility = 'hidden';
  ghost.style.overflow = 'hidden';
  ghost.style.height = 'auto';
  ghost.style.width = `${area.offsetWidth}px`;

  const parent = area.parentElement ?? document.body;
  parent.appendChild(ghost);
  const height = ghost.scrollHeight + border;
  parent.removeChild(ghost);

  return height;
}

/**
 * 中身に合わせて伸びる入力欄。
 *
 * 書いている途中で下が隠れると、読み返しながら直せない。
 * とくに携帯では枠を広げる手段が無いので、勝手に伸びるほうがよい。
 */
export const GrowTextarea = forwardRef<HTMLTextAreaElement, Props>(function GrowTextarea(
  { value, ...rest },
  forwarded,
) {
  const inner = useRef<HTMLTextAreaElement>(null);
  useImperativeHandle(forwarded, () => inner.current as HTMLTextAreaElement, []);

  useLayoutEffect(() => {
    const area = inner.current;
    if (!area) return;

    // scrollHeight は枠線を含まないので、その分を足す。
    const border = area.offsetHeight - area.clientHeight;

    // 伸びるときは、今の高さのままでも中身の高さが測れる。
    if (area.scrollHeight + border > area.offsetHeight) {
      area.style.height = `${area.scrollHeight + border}px`;
      return;
    }

    // 縮むかもしれないときは、写しを作ってそちらで測る。
    //
    // 本体を一度 auto に戻すやり方だと、長い本文を抱えた欄が一瞬で数行ぶんに縮む。
    // 携帯ではそのとき書いている位置が画面の外へ飛び、ブラウザが追いかけて動くので、
    // 高さを戻しても見ていた場所が戻らない。本体に触らなければ、これは起きない。
    const next = measure(area, border);
    if (next !== area.offsetHeight) area.style.height = `${next}px`;
  }, [value]);

  return <textarea ref={inner} value={value} {...rest} />;
});
