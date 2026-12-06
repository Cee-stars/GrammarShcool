import { splitBold } from '../lib/richText';

/** `**ここ**` を太字にして出す。扱うのは太字だけ。書いた印をそのまま残したいため。 */
export function MarkedText({ text }: { text: string }) {
  return (
    <>
      {splitBold(text).map((part, index) =>
        part.bold ? <strong key={index}>{part.text}</strong> : <span key={index}>{part.text}</span>,
      )}
    </>
  );
}
