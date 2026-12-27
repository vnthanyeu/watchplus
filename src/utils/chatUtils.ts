export const FIREBASE_DB_URL =
  'https://chai65chatnew-default-rtdb.asia-southeast1.firebasedatabase.app/';
export const CHAT_URL = FIREBASE_DB_URL.replace(/\/+$/, '') + '/chat';
export const CHAT_WINDOW_MS = 20 * 60 * 1000;
export const BAN_MS = 10 * 60 * 1000;
export const ADMIN_CHECK =
  'a0013ad843588f588cc8f4cdb15abea09858c2c56c1d3e62951e1f794ac377cf';

export const NICK_PALETTE = [
  '#ff85b8',
  '#67e8f9',
  '#fde047',
  '#c4b5fd',
  '#86efac',
  '#fdba74',
  '#f9a8d4',
  '#7dd3fc',
];

export function lsGet(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function lsSet(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // ignore storage errors on restricted watch browsers
  }
}

export function nickColor(name: string): string {
  let h = 0;
  for (let i = 0; i < name.length; i++) {
    h = (h * 31 + name.charCodeAt(i)) >>> 0;
  }
  return NICK_PALETTE[h % NICK_PALETTE.length];
}

export function sha256(str: string): string {
  const K: number[] = [];
  const H0: number[] = [];
  for (let n = 2, c = 0; c < 64; n++) {
    let pr = true;
    for (let i = 2; i * i <= n; i++) {
      if (n % i === 0) {
        pr = false;
        break;
      }
    }
    if (pr) {
      if (c < 8) H0[c] = ((Math.pow(n, 0.5) % 1) * 4294967296) | 0;
      K[c++] = ((Math.pow(n, 1 / 3) % 1) * 4294967296) | 0;
    }
  }
  const m = new TextEncoder().encode(str);
  const l = m.length;
  const blocks = ((l + 8) >> 6) + 1;
  const w = new Uint32Array(blocks * 16);
  for (let i = 0; i < l; i++) {
    w[i >> 2] |= m[i] << (24 - (i & 3) * 8);
  }
  w[l >> 2] |= 0x80 << (24 - (l & 3) * 8);
  w[blocks * 16 - 1] = l * 8;
  let h = H0.slice();
  const x = new Uint32Array(64);
  for (let blk = 0; blk < blocks; blk++) {
    for (let i = 0; i < 16; i++) x[i] = w[blk * 16 + i];
    for (let i = 16; i < 64; i++) {
      const a = x[i - 15];
      const c = x[i - 2];
      x[i] =
        (x[i - 16] +
          (((a >>> 7) | (a << 25)) ^ ((a >>> 18) | (a << 14)) ^ (a >>> 3)) +
          x[i - 7] +
          (((c >>> 17) | (c << 15)) ^ ((c >>> 19) | (c << 13)) ^ (c >>> 10))) |
        0;
    }
    let [a, b, c, d, e, f, g, hh] = h;
    for (let i = 0; i < 64; i++) {
      const t1 =
        (hh +
          (((e >>> 6) | (e << 26)) ^
            ((e >>> 11) | (e << 21)) ^
            ((e >>> 25) | (e << 7))) +
          ((e & f) ^ (~e & g)) +
          K[i] +
          x[i]) |
        0;
      const t2 =
        ((((a >>> 2) | (a << 30)) ^
          ((a >>> 13) | (a << 19)) ^
          ((a >>> 22) | (a << 10))) +
          ((a & b) ^ (a & c) ^ (b & c))) |
        0;
      hh = g;
      g = f;
      f = e;
      e = (d + t1) | 0;
      d = c;
      c = b;
      b = a;
      a = (t1 + t2) | 0;
    }
    h = [
      h[0] + a,
      h[1] + b,
      h[2] + c,
      h[3] + d,
      h[4] + e,
      h[5] + f,
      h[6] + g,
      h[7] + hh,
    ].map((v) => v | 0);
  }
  return h.map((v) => (v >>> 0).toString(16).padStart(8, '0')).join('');
}

// Emoticon set carried over from the original 1chai65 Yahoo! Messenger room
const EMO_RAW = String.raw`:) 🙂 :( 🙁 ;) 😉 :D 😃 ;;) 🥰 >:D< 🤗 :-/ 😕 :x 😍 :"> 😳 :P 😛 :-* 😘 =(( 💔 :-O 😮 X( 😠 :> 😏 B-) 😎 :-S 😟 #:-S 😅 >:) 😈 :(( 😭 :)) 😆 :| 😐 /:) 🤨 =)) 🤣 O:-) 😇 :-B 🤓 =; ✋ I-) 😴 8-| 🙄 L-) 😞 :-& 🤢 :-$ 🤐 [-( 😶 :O) 🤡 8-} 🤪 <:-P 🥳 (:| 🥱 =P~ 🤤 :-? 🤔 #-o 🤦 =D> 👏 :-SS 😬 @-) 😵‍💫 :^o 🤥 :-w ⌛ :-< 😔 >:P 😝 <):) 🤠 :@) 🐷 3:-O 🐮 :(|) 🐵 ~:> 🐔 @};- 🌹 %%- 🍀 **== 🚩 (~~) 🎃 ~O) ☕ *-:) 💡 8-X 💀 =:) 🐛 >-) 👽 :-L 😤 [-O< 🙏 $-) 🤑 :-" 😗 b-( 🤕 :)>- ✌️ [-X 🙅 \:D/ 💃 >:/ 💪 ;)) 🤭 o-> 👦 o=> 🧑 o-+ 👧 (%) ☯️ :-@ 🗣️ ^:)^ 🙇 :-j 😁 (*) ⭐ :)] 📞 :-c 🤙 ~X( 😖 :-h 👋 :-t ⏱️ 8-> 😌 :-?? 🤷 %-( 🙉 :o3 🥺 X_X 🙈 :!! ⏩ \m/ 🤘 :-q 👎 :-bd 👍 ^#(^ 🫣 :bz 🐝 :ar! 🏴‍☠️ [..] 🤖`.split(
  ' ',
);

export const EMO_LIST: [string, string][] = [];
export const EMO_MAP: Record<string, string> = {};

for (let i = 0; i + 1 < EMO_RAW.length; i += 2) {
  EMO_LIST.push([EMO_RAW[i], EMO_RAW[i + 1]]);
  EMO_MAP[EMO_RAW[i].toLowerCase()] = EMO_RAW[i + 1];
}

const EMO_RE = new RegExp(
  EMO_LIST.map((e) => e[0])
    .sort((a, b) => b.length - a.length)
    .map((c) => c.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&'))
    .join('|'),
  'gi',
);

export type RichPart =
  | { type: 'text'; value: string }
  | { type: 'emo'; code: string; emoji: string };

export function parseEmoticons(input: string): RichPart[] {
  const parts: RichPart[] = [];
  let last = 0;
  EMO_RE.lastIndex = 0;
  input.replace(EMO_RE, (match, offset: number) => {
    if (offset > last) {
      parts.push({ type: 'text', value: input.slice(last, offset) });
    }
    const emoji = EMO_MAP[match.toLowerCase()];
    if (emoji) {
      parts.push({ type: 'emo', code: match, emoji });
    } else {
      parts.push({ type: 'text', value: match });
    }
    last = offset + match.length;
    return match;
  });
  if (last < input.length) {
    parts.push({ type: 'text', value: input.slice(last) });
  }
  return parts;
}
