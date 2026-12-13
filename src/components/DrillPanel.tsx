import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  buildPrompt,
  carryOver,
  options,
  parseDrill,
  recordRound,
  type DrillItem,
  type Graded,
} from '../lib/drill';
import type { GrammarNote } from '../lib/notes';
import { speak, stopSpeaking, unlock } from '../lib/speech';
import type { SyncSettings } from '../lib/sync';
import { useDrill } from '../lib/useDrill';
import { GrowTextarea } from './GrowTextarea';

type Phase = 'intro' | 'quiz' | 'done';

/** 聞く速さ。ゆっくりで形を掴んでから、普通の速さに戻して確かめる。 */
const RATES = [0.75, 0.85, 1] as const;

const RATE_KEY = 'grammarshcool.rate';

function savedRate(): number {
  try {
    const stored = Number(localStorage.getItem(RATE_KEY));
    return RATES.includes(stored as (typeof RATES)[number]) ? stored : 1;
  } catch {
    // localStorage に触れただけで落ちる端末がある（設定で切っている場合など）。
    // ここで投げると画面ごと消えるので、既定の速さで続ける。
    return 1;
  }
}

interface Props {
  note: GrammarNote;
  /** 置き場の設定。あれば AI の声、無ければ端末の声で読む。 */
  voice: SyncSettings | null;
}

/**
 * 聞き取りの 2 択。文法項目 1 件に 1 つ付く。
 *
 * 読んで分かることと、聞いて分かることは別物なので、同じ項目の中に並べて置く。
 * 問題は外（Claude）で作って貼る。鍵を公開の場所に置けないので、ここでは作れない。
 */
export function DrillPanel({ note, voice }: Props) {
  const { drill, loading, problem, put, clear } = useDrill(note.id);

  const [phase, setPhase] = useState<Phase>('intro');
  const [at, setAt] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [graded, setGraded] = useState<Graded[]>([]);
  const [making, setMaking] = useState(false);
  const [pasted, setPasted] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  // 速さは項目をまたいで持ち越す。毎回選び直すものではないので。
  const [rate, setRate] = useState(savedRate);

  const prompt = useMemo(() => buildPrompt(note, drill), [note, drill]);
  const item: DrillItem | null = drill?.items[at] ?? null;

  const play = useCallback(
    (text: string, speed = rate) => {
      unlock();
      void speak(text, voice, speed).then((result) => {
        setSaid(result.ok && !result.message ? null : (result.message ?? null));
      });
    },
    [voice, rate],
  );

  /** 速さを選んだら、その場でもう一度鳴らす。選ぶのは「この速さで聞きたい」ということなので。 */
  const changeRate = (next: number, text: string | null) => {
    setRate(next);
    try {
      localStorage.setItem(RATE_KEY, String(next));
    } catch {
      // 覚えられなくても、この回は選んだ速さで鳴る。
    }
    if (text) play(text, next);
  };

  // 問題が変わったら読み上げる。押す手間を一つ減らす（聞くのが目的なので）。
  const spoken = useRef<string | null>(null);
  useEffect(() => {
    if (phase !== 'quiz' || !item || spoken.current === `${at}:${item.en}`) return;
    spoken.current = `${at}:${item.en}`;
    play(item.en);
  }, [phase, at, item, play]);

  // 画面を離れるときに鳴りっぱなしにしない。
  useEffect(() => stopSpeaking, []);

  const start = () => {
    unlock();
    stopSpeaking();
    spoken.current = null;
    setAt(0);
    setPicked(null);
    setGraded([]);
    setSaid(null);
    setPhase('quiz');
  };

  const answer = (choice: string) => {
    if (!item || picked !== null) return;
    setPicked(choice);
    setGraded((previous) => [...previous, { item, correct: choice === item.a }]);
  };

  const next = () => {
    if (!drill) return;
    setPicked(null);

    if (at + 1 >= drill.items.length) {
      put(recordRound(drill, graded));
      setPhase('done');
      return;
    }
    setAt(at + 1);
  };

  const take = () => {
    const parsed = parseDrill(pasted, note);
    if (!parsed.ok) {
      setError(parsed.error);
      return;
    }
    put(carryOver(drill, parsed.drill));
    setPasted('');
    setError(null);
    setMaking(false);
    setPhase('intro');
  };

  const copy = () => {
    navigator.clipboard
      ?.writeText(prompt)
      .then(() => {
        setCopied(true);
        window.setTimeout(() => setCopied(false), 2000);
      })
      .catch(() => setCopied(false));
  };

  if (loading) return <p className="hint">読み込んでいます…</p>;

  /* ---------- 問題を用意する ---------- */

  if (!drill || making) {
    return (
      <div className="drill">
        <p className="hint">
          この項目の文法を、聞いた瞬間に意味が取れるようにするための 2 択です。
          問題はここでは作れないので、下のプロンプトを Claude に貼って、返ってきた JSON
          をここに貼り戻してください。
          {drill && '（間違えた文と、これまでに出した文は引き継がれます。）'}
        </p>

        <div className="row">
          <button type="button" className="primary" onClick={copy}>
            {copied ? 'コピーしました' : 'プロンプトをコピー'}
          </button>
          {making && drill && (
            <button type="button" className="ghost" onClick={() => setMaking(false)}>
              やめる
            </button>
          )}
        </div>

        <details className="drill-prompt">
          <summary>プロンプトを見る</summary>
          <pre>{prompt}</pre>
        </details>

        <label htmlFor="drill-json">返ってきた JSON</label>
        <GrowTextarea
          id="drill-json"
          className="sentence"
          value={pasted}
          onChange={(event) => setPasted(event.target.value)}
          placeholder='{ "grammar": "…", "items": [ … ] }'
        />
        {error && <p className="hint warn">{error}</p>}

        <button type="button" className="primary" disabled={pasted.trim() === ''} onClick={take}>
          取り込む
        </button>
      </div>
    );
  }

  /* ---------- はじめる前 ---------- */

  if (phase === 'intro') {
    return (
      <div className="drill">
        {drill.sign !== '' && (
          <p className="drill-sign">
            <span className="muted">予告サイン</span>
            {drill.sign}
          </p>
        )}

        {drill.sounds.length > 0 && (
          <ul className="drill-sounds">
            {drill.sounds.map((sound) => (
              <li key={sound.text}>
                <b>{sound.text}</b>
                <span className="ipa">{sound.ipa}</span>
                <span className="kana">{sound.kana}</span>
              </li>
            ))}
          </ul>
        )}

        {drill.wrong.length > 0 && (
          <p className="hint">前回つまずいた文が {drill.wrong.length} 件あります。</p>
        )}
        {!voice && (
          <p className="hint">
            いまは端末の声で読み上げます。同期を設定すると、置き場が作る AI の声になります。
          </p>
        )}
        {problem && <p className="hint warn">{problem}</p>}

        <button type="button" className="primary" onClick={start}>
          はじめる（{drill.items.length} 問）
        </button>
        <button type="button" className="ghost" onClick={() => setMaking(true)}>
          問題を作り直す
        </button>
      </div>
    );
  }

  /* ---------- 出題中 ---------- */

  if (phase === 'quiz' && item) {
    const [left, right] = options(item);
    const done = picked !== null;

    return (
      <div className="drill">
        <p className="muted drill-count">
          {at + 1} / {drill.items.length}
        </p>

        <button type="button" className="primary drill-play" onClick={() => play(item.en)}>
          ▶ もう一度聞く
        </button>

        <div className="segmented small drill-rate" role="group" aria-label="聞く速さ">
          {RATES.map((speed) => (
            <button
              key={speed}
              type="button"
              aria-pressed={rate === speed}
              className={rate === speed ? 'on' : undefined}
              onClick={() => changeRate(speed, item.en)}
            >
              {speed.toFixed(2).replace(/0$/, '')}倍
            </button>
          ))}
        </div>

        {said && <p className="hint warn">{said}</p>}

        <p className="drill-q">{item.q}</p>

        <div className="drill-choices">
          {[left, right].map((choice) => (
            <button
              key={choice}
              type="button"
              className={`choice${done && choice === item.a ? ' right' : ''}${
                done && choice === picked && choice !== item.a ? ' wrong' : ''
              }`}
              disabled={done}
              onClick={() => answer(choice)}
            >
              {choice}
            </button>
          ))}
        </div>

        {done && (
          <div className="drill-answer">
            <p className={picked === item.a ? 'verdict right' : 'verdict wrong'}>
              {picked === item.a ? '○ 正解' : '× 違う'}
            </p>
            <p className="drill-en">
              {item.chunks.map((chunk, index) => (
                <span key={`${chunk}-${index}`}>
                  {/* 区切りの間は余白だけでなく空白も入れる。写したり読み上げたりしたとき、
                      語が繋がってしまわないように。 */}
                  {index > 0 && ' '}
                  <span className={chunk === item.key ? 'key' : undefined}>{chunk}</span>
                </span>
              ))}
            </p>
            {item.ja !== '' && <p className="drill-ja">{item.ja}</p>}
            {item.cause !== '' && <p className="hint">{item.cause}</p>}
            {item.type === 'trap' && <p className="hint">これはこの文法ではない形です。</p>}

            <button type="button" className="primary" onClick={next}>
              {at + 1 >= drill.items.length ? '結果を見る' : '次へ'}
            </button>
          </div>
        )}
      </div>
    );
  }

  /* ---------- 終わったあと ---------- */

  const right = graded.filter((one) => one.correct).length;
  const missed = graded.filter((one) => !one.correct);

  return (
    <div className="drill">
      <p className="drill-score">
        {graded.length} 問中 <b>{right}</b> 問
      </p>

      {missed.length > 0 && (
        <section>
          <h3>取り違えた文</h3>
          {missed.map(({ item: missedItem }) => (
            <blockquote key={missedItem.en}>
              <p>{missedItem.en}</p>
              <footer>
                <span>{missedItem.ja}</span>
                <button
                  type="button"
                  className="ghost"
                  onClick={() => play(missedItem.en)}
                  aria-label={`${missedItem.en} を聞く`}
                >
                  ▶
                </button>
              </footer>
            </blockquote>
          ))}
          <p className="hint">
            この文は次に問題を作るときに渡されます。同じ原因の問題が多めに出ます。
          </p>
        </section>
      )}

      <button type="button" className="primary" onClick={start}>
        もう一度
      </button>
      <button type="button" className="ghost" onClick={() => setMaking(true)}>
        新しい問題を作る
      </button>
      <button type="button" className="ghost danger" onClick={clear}>
        この項目の問題を消す
      </button>
    </div>
  );
}
