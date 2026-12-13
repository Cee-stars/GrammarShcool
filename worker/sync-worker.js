/**
 * 文法メモの同期置き場。Cloudflare Workers + KV で動く。
 *
 * 作りの前提:
 * - 登録も利用者の概念も持たない。鍵を知っていることが、そのまま読み書きの権利になる。
 *   鍵は端末側で 26 文字の乱数として作られるので、総当たりは現実的でない。
 * - 鍵そのものは保存しない。SHA-256 を取った値を棚の名前に使う。
 *   KV の中身が漏れても、そこから鍵は復元できない。
 * - 書き込みは rev（版）で守る。手元が知っている版と食い違えば 409 を返し、
 *   そのとき置き場にある中身も一緒に返す。端末はそれと突き合わせてから出し直す。
 *   これが無いと、2 台が同時に書いたときに片方の変更が消える。
 *
 * 置き方は worker/README.md を参照。
 */

/** 文法メモだけなので、これを超えるのは異常。置き場を物置に使われないための蓋でもある。 */
const MAX_BODY = 2 * 1024 * 1024;

/** これより短い鍵は受け付けない。短い鍵は当てられる。 */
const MIN_KEY = 20;

/** 一度に読ませる長さの上限。無料枠は字数で減るので、長い文は受けない。 */
const TTS_MAX_CHARS = 400;

/**
 * 読み上げに使う型番。Cloudflare の側で増えたり消えたりするので、通るまで順に試す。
 * 一つ消えただけで音が出なくなるのを防ぐ。
 */
const TTS_MODELS = [
  ['@cf/deepgram/aura-2-en', (text) => ({ text, encoding: 'mp3' })],
  ['@cf/deepgram/aura-2-en', (text) => ({ text })],
  ['@cf/deepgram/aura-1', (text) => ({ text, encoding: 'mp3' })],
  ['@cf/myshell-ai/melotts', (text) => ({ prompt: text, lang: 'en' })],
];

/**
 * 前に通った型番。次はこれを最初に試す。
 * 通らない型番を毎回ひとつずつ試すと、押してから鳴るまでがそのぶん遅い。
 */
let lastGoodModel = null;

/** 返事の形が型番によって違う（Response だったり base64 だったり）ので、ここで吸収する。 */
async function toAudio(got) {
  if (!got) return null;

  if (typeof got.arrayBuffer === 'function') {
    const bytes = await got.arrayBuffer();
    if (!bytes || bytes.byteLength < 256) return null;
    return { bytes, type: got.headers?.get('content-type') || 'audio/mpeg' };
  }

  const base64 = got.audio ?? got.audio_base64 ?? got.result?.audio;
  if (typeof base64 !== 'string' || base64.length < 256) return null;
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let at = 0; at < binary.length; at += 1) bytes[at] = binary.charCodeAt(at);
  return { bytes: bytes.buffer, type: 'audio/mpeg' };
}

function corsHeaders(env) {
  return {
    // ALLOWED_ORIGIN を設定すれば、そのサイトからだけに絞れる。
    'Access-Control-Allow-Origin': env.ALLOWED_ORIGIN || '*',
    'Access-Control-Allow-Methods': 'GET, PUT, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'authorization, content-type',
    'Access-Control-Max-Age': '86400',
  };
}

function json(body, status, env) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', ...corsHeaders(env) },
  });
}

/** 鍵から棚の名前を作る。鍵そのものは置き場に残さない。 */
async function shelfName(key) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key));
  return `sync:${Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('')}`;
}

function readKey(request) {
  const header = request.headers.get('authorization') ?? '';
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  return match ? match[1].trim() : null;
}

const EMPTY = { payload: null, rev: null };

export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders(env) });
    }

    const key = readKey(request);
    if (!key || key.length < MIN_KEY) {
      return json({ error: 'invalid key' }, 401, env);
    }

    const shelf = await shelfName(key);

    if (request.method === 'GET') {
      const stored = await env.SYNC.get(shelf, 'json');
      return json(stored ?? EMPTY, 200, env);
    }

    if (request.method === 'PUT') {
      const raw = await request.text();
      if (raw.length > MAX_BODY) return json({ error: 'too large' }, 413, env);

      let body;
      try {
        body = JSON.parse(raw);
      } catch {
        return json({ error: 'invalid json' }, 400, env);
      }

      const stored = (await env.SYNC.get(shelf, 'json')) ?? EMPTY;

      // 手元が見た版と、いま置き場にある版が違う = 別の端末が先に書いた。
      // 上書きせず、今の中身を返して突き合わせ直させる。
      if ((body.ifRev ?? null) !== stored.rev) {
        return json({ error: 'conflict', ...stored }, 409, env);
      }

      const rev = crypto.randomUUID();
      await env.SYNC.put(shelf, JSON.stringify({ payload: body.payload ?? null, rev }));
      return json({ rev }, 200, env);
    }

    /*
     * 読み上げの音を作る。作って返すだけで、置き場には残さない。
     * 同じ文を二度作らせないための置き場は端末側（無料枠を使い切らないため）。
     * 鍵は上で見ているので、URL を知っただけの人には使えない。
     */
    if (request.method === 'POST') {
      if (!env.AI) return json({ error: 'ai not bound' }, 500, env);

      let text;
      try {
        text = String((await request.json()).text ?? '').trim().slice(0, TTS_MAX_CHARS);
      } catch {
        return json({ error: 'invalid json' }, 400, env);
      }
      if (!text) return json({ error: 'no text' }, 400, env);

      const order = [...TTS_MODELS].sort(
        (a, b) => (b[0] === lastGoodModel ? 1 : 0) - (a[0] === lastGoodModel ? 1 : 0),
      );

      let why = '';
      for (const [model, input] of order) {
        let audio = null;
        try {
          audio = await toAudio(await env.AI.run(model, input(text), { returnRawResponse: true }));
        } catch (error) {
          why = `${model}: ${error?.message ?? error}`;
          continue;
        }
        if (!audio) {
          why = `${model}: empty`;
          continue;
        }

        lastGoodModel = model;
        return new Response(audio.bytes, {
          status: 200,
          headers: {
            'content-type': audio.type,
            'cache-control': 'no-store',
            'x-tts-model': model,
            ...corsHeaders(env),
          },
        });
      }

      return json({ error: `tts failed (${why})` }, 502, env);
    }

    return json({ error: 'method not allowed' }, 405, env);
  },
};
