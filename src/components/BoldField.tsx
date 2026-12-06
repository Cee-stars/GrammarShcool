import { useRef } from 'react';
import { toggleBold } from '../lib/richText';
import { GrowTextarea } from './GrowTextarea';

interface Props {
  id?: string;
  className?: string;
  value: string;
  placeholder?: string;
  autoFocus?: boolean;
  onChange: (value: string) => void;
}

/** 太字にできる入力欄。選んで押すだけで `**` を付け外しする。 */
export function BoldField({ value, onChange, className, ...rest }: Props) {
  const area = useRef<HTMLTextAreaElement>(null);

  const bold = () => {
    const element = area.current;
    if (!element) return;

    const next = toggleBold(value, element.selectionStart, element.selectionEnd);
    onChange(next.text);

    // 値が画面に入ってから選び直す。でないと位置が元の文の長さで丸められる。
    requestAnimationFrame(() => {
      element.focus();
      element.setSelectionRange(next.start, next.end);
    });
  };

  return (
    <div className="bold-field">
      <GrowTextarea
        ref={area}
        className={className}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        {...rest}
      />
      <button
        type="button"
        className="ghost bold-button"
        // 押した拍子に選択が外れると、どこを太字にするのか分からなくなる。
        onMouseDown={(event) => event.preventDefault()}
        onClick={bold}
      >
        <strong>B</strong> 太字
      </button>
    </div>
  );
}
