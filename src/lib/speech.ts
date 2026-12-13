import { loadClip, saveClip } from './db';
import type { SyncSettings } from './sync';

/**
 * 英文を読み上げる。
 *
 * 置き場（Cloudflare）に声を作らせ、作った音は端末に貯める。同じ文は二度作らせない。
 * 速いし、オフラインでも鳴るし、無料枠も減らない。
 * 置き場が無い・繋がらないときは端末の読み上げに落ちる。黙って無音にはしない。
 */

/** 無音の 1 サンプル。音を鳴らす許可を取るためだけに使う。 */
const SILENT =
  'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';

let element: HTMLAudioElement | null = null;
let playing: string | null = null;

function audio(): HTMLAudioElement {
  if (!element) {
    element = new Audio();
    element.preload = 'auto';
  }
  return element;
}

/**
 * 押された拍子に音を解錠する。
 *
 * iOS は「手で押した、その場で呼んだ再生」しか鳴らさない。音を取りに行ってから鳴らすと
 * 押した瞬間を過ぎていて止められるので、先に無音を 1 回鳴らしておく。
 * 同じ要素を使い回す限り、二度目からは自由に鳴らせる。
 */
export function unlock(): void {
  try {
    const player = audio();
    if (player.src && player.src !== SILENT) return;
    player.src = SILENT;
    void player.play().catch(() => undefined);
  } catch {
    // 鳴らせない端末でも、ここで止まる必要はない。
  }
}

/** 端末に入っている声から、英語として聞ける物を選ぶ。古い作り物の声は避ける。 */
const POOR =
  /(fred|albert|zarvox|bells|boing|bubbles|cellos|jester|organ|trinoids|whisper|wobble|bad news|good news|junior|ralph|kathy|princess|deranged|hysterical)/i;
const GOOD =
  /(premium|enhanced|natural|neural|ava|samantha|allison|siri|google us english|aria|jenny)/i;

function deviceVoice(): SpeechSynthesisVoice | null {
  const all = window.speechSynthesis?.getVoices?.() ?? [];
  const english = all.filter((one) => one.lang.toLowerCase().replace('_', '-').startsWith('en'));
  if (english.length === 0) return null;

  const score = (one: SpeechSynthesisVoice) =>
    (GOOD.test(one.name) ? 2 : 0) + (POOR.test(one.name) ? -3 : 0) + (one.localService ? 1 : 0);

  return [...english].sort((a, b) => score(b) - score(a))[0] ?? null;
}

function speakOnDevice(text: string, rate: number): boolean {
  const synth = window.speechSynthesis;
  if (!synth || typeof SpeechSynthesisUtterance !== 'function') return false;

  try {
    synth.cancel();
    const said = new SpeechSynthesisUtterance(text);
    said.lang = 'en-US';
    said.rate = rate;
    const voice = deviceVoice();
    if (voice) said.voice = voice;
    synth.speak(said);
    return true;
  } catch {
    return false;
  }
}

/** 置き場から音をもらう。作った物は貯めて、二度目からは取りに行かない。 */
async function clip(text: string, settings: SyncSettings): Promise<Blob> {
  // 鍵は読ませた文そのものから作る。文を直せば鍵も変わるので、古い音が鳴ることがない。
  const key = `tts:${text}`;

  const saved = await loadClip(key).catch(() => undefined);
  if (saved && saved.size > 256) return saved;

  const response = await fetch(settings.endpoint, {
    method: 'POST',
    headers: { authorization: `Bearer ${settings.key}`, 'content-type': 'application/json' },
    body: JSON.stringify({ text }),
    cache: 'no-store',
  });

  if (!response.ok) {
    const why = await response.json().catch(() => null);
    throw new Error(why?.error ? String(why.error) : `置き場が ${response.status} を返しました`);
  }

  const blob = await response.blob();
  if (blob.size < 256) throw new Error('音が空で返りました');

  await saveClip(key, blob).catch(() => undefined);
  return blob;
}

export interface Spoken {
  ok: boolean;
  /** AI の声か、端末の声か。落ちたときに黙らないための手がかり。 */
  via: 'ai' | 'device' | 'none';
  message?: string;
}

/**
 * 読み上げる。押した側は結果を見て、落ちたときだけ理由を出せばよい。
 * 投げないのは、鳴らないうえに理由も出ない状態を作らないため。
 */
export async function speak(
  text: string,
  settings: SyncSettings | null,
  rate = 1,
): Promise<Spoken> {
  const say = text.trim();
  if (say === '') return { ok: false, via: 'none', message: '読む文がありません。' };

  if (settings) {
    try {
      const blob = await clip(say, settings);
      const player = audio();

      // 前に鳴らした音の URL を抱えたままにしない。
      if (playing) URL.revokeObjectURL(playing);
      playing = URL.createObjectURL(blob);

      player.src = playing;
      player.currentTime = 0;
      // 遅くしても声が低くならないようにする。音程が下がると別の音に聞こえてしまう。
      player.preservesPitch = true;
      player.playbackRate = rate;
      await player.play();
      return { ok: true, via: 'ai' };
    } catch (error) {
      // 置き場が落ちていても練習は続けられるほうがよいので、端末の声に移る。
      const message = error instanceof Error ? error.message : '音を鳴らせませんでした。';
      return speakOnDevice(say, rate)
        ? { ok: true, via: 'device', message }
        : { ok: false, via: 'none', message };
    }
  }

  return speakOnDevice(say, rate)
    ? { ok: true, via: 'device' }
    : { ok: false, via: 'none', message: 'この端末では読み上げできません。' };
}

export function stopSpeaking(): void {
  try {
    element?.pause();
    window.speechSynthesis?.cancel();
  } catch {
    // 止められなくても困らない。
  }
}
