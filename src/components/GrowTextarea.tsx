import { forwardRef, useImperativeHandle, useLayoutEffect, useRef } from 'react';
import type { TextareaHTMLAttributes } from 'react';

type Props = TextareaHTMLAttributes<HTMLTextAreaElement> & { value: string };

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
    // 一度 auto に戻さないと、消したときに縮まない。
    area.style.height = 'auto';
    // scrollHeight は枠線を含まないので、その分を足す。
    const border = area.offsetHeight - area.clientHeight;
    area.style.height = `${area.scrollHeight + border}px`;
  }, [value]);

  return <textarea ref={inner} value={value} {...rest} />;
});
