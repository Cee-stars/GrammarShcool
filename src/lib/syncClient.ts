import { isSyncPayload, type SyncPayload, type SyncSettings } from './sync';

/** 置き場にいま入っているもの。空なら payload は null。 */
export interface RemoteState {
  payload: SyncPayload | null;
  /** 置き場ごとの「版」。 */
  rev: string | null;
}

/** 失敗の理由を、そのまま画面に出せる日本語で持つ。 */
export class SyncError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SyncError';
  }
}

export type PushResult =
  | { ok: true; rev: string }
  /** 別の端末が先に書いていた。返ってきた中身と突き合わせ直す。 */
  | { ok: false; remote: RemoteState };

/** 回線が死んでいるときに、いつまでも待たされないための上限。 */
const TIMEOUT_MS = 15000;

async function send(url: string, init: RequestInit): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch {
    // 中断・名前解決の失敗・CORS 拒否はすべてここに来る。区別が付かないので一括で説明する。
    throw new SyncError(
      controller.signal.aborted
        ? '置き場から応答がありませんでした。通信状況を確かめてください。'
        : '置き場に接続できませんでした。設定を確かめてください。',
    );
  } finally {
    clearTimeout(timer);
  }
}

async function readJson(response: Response): Promise<{ payload?: unknown; rev?: unknown } | null> {
  try {
    return (await response.json()) as { payload?: unknown; rev?: unknown };
  } catch {
    return null;
  }
}

/** 置き場の中身は人が触れる余地があるので、形を確かめてから受け入れる。 */
function toRemote(body: { payload?: unknown; rev?: unknown } | null): RemoteState {
  return {
    payload: isSyncPayload(body?.payload) ? body.payload : null,
    rev: typeof body?.rev === 'string' ? body.rev : null,
  };
}

function headers(settings: SyncSettings): HeadersInit {
  return { authorization: `Bearer ${settings.key}` };
}

export async function fetchRemote(settings: SyncSettings): Promise<RemoteState> {
  const response = await send(settings.endpoint, { headers: headers(settings) });

  if (response.status === 401) {
    throw new SyncError('同期キーが受け付けられませんでした。貼り直してください。');
  }
  if (response.status !== 200) {
    throw new SyncError(`置き場が応答しませんでした（${response.status}）。`);
  }

  return toRemote(await readJson(response));
}

export async function pushRemote(
  settings: SyncSettings,
  payload: SyncPayload,
  ifRev: string | null,
): Promise<PushResult> {
  const response = await send(settings.endpoint, {
    method: 'PUT',
    headers: { ...headers(settings), 'content-type': 'application/json' },
    body: JSON.stringify({ payload, ifRev }),
  });

  const body = await readJson(response);

  if (response.status === 409) return { ok: false, remote: toRemote(body) };
  if (response.status === 401) {
    throw new SyncError('同期キーが受け付けられませんでした。貼り直してください。');
  }
  if (response.status === 413) {
    throw new SyncError('データが大きすぎて預けられませんでした。');
  }
  if (response.status !== 200 || typeof body?.rev !== 'string') {
    throw new SyncError(`置き場に書き込めませんでした（${response.status}）。`);
  }

  return { ok: true, rev: body.rev };
}
