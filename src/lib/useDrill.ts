import { useCallback, useEffect, useState } from 'react';
import { deleteDrill, loadDrill, saveDrill } from './db';
import type { Drill } from './drill';

export interface DrillApi {
  drill: Drill | null;
  loading: boolean;
  /** 置き場に書けなかったときの理由。練習は続けられるので、止めずに出すだけ。 */
  problem: string | null;
  put: (drill: Drill) => void;
  clear: () => void;
}

/** 項目 1 件ぶんの聞き取り問題を出し入れする。 */
export function useDrill(noteId: string): DrillApi {
  const [drill, setDrill] = useState<Drill | null>(null);
  const [loading, setLoading] = useState(true);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    setLoading(true);

    loadDrill(noteId)
      .then((found) => {
        if (!alive) return;
        setDrill(found ?? null);
        setLoading(false);
      })
      .catch(() => {
        if (!alive) return;
        setDrill(null);
        setLoading(false);
      });

    // 別の項目に移ったとき、前の項目の結果を書き込まない。
    return () => {
      alive = false;
    };
  }, [noteId]);

  const put = useCallback((next: Drill) => {
    // 画面を先に進める。書き込みを待たせると、押した手応えが遅れる。
    setDrill(next);
    setProblem(null);
    saveDrill(next).catch(() => setProblem('この端末では問題を保存できませんでした。'));
  }, []);

  const clear = useCallback(() => {
    setDrill(null);
    deleteDrill(noteId).catch(() => undefined);
  }, [noteId]);

  return { drill, loading, problem, put, clear };
}
