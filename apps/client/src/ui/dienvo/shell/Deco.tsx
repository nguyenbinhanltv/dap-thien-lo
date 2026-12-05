import { useId, type ReactElement } from 'react';

/**
 * Trang trí mực của vỏ Diễn Võ Trường (DV2-V, khớp concept dv2-1): tranh thủy mặc vẽ THỦ TỤC bằng SVG (núi xa, trúc, tùng), không ảnh nhị phân;
 * màu chỉ `currentColor` (CSS đặt `color: var(--u-tm-ink)`), độ đậm bằng opacity. Hình sinh một lần theo hạt giống cố định (mulberry32) rồi nhớ lại,
 * nên mỗi lần vẽ giống hệt nhau. Kèm bộ icon nét mực `DvIco` (viewBox 24, nét `currentColor`) cho thanh trên, Thư viện, ô sân, Thanh thời gian.
 * Mọi hình là trang trí: `aria-hidden`, không nhận chuột.
 */

/** Số ngẫu nhiên có hạt giống (mulberry32): cùng hạt giống → cùng tranh. */
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let x = a;
    x = Math.imul(x ^ (x >>> 15), x | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}
const f1 = (v: number): string => (Math.round(v * 10) / 10).toString();

interface Ridge {
  fill: string;
  line: string;
  op: number;
}

/** Một dãy núi: tổng vài đỉnh dạng chuông + gợn nhỏ; `fill` khép xuống đáy (tô loang), `line` là sống núi (nét mực). */
function ridge(r: () => number, w: number, h: number, base: number, peaks: number, amp: number, op: number): Ridge {
  const ps = Array.from({ length: peaks }, () => ({ c: r() * w, a: amp * (0.45 + r() * 0.55), s: w * (0.05 + r() * 0.1) }));
  const n = 48;
  const pts: [number, number][] = [];
  let wob = 0;
  for (let i = 0; i <= n; i++) {
    const x = (i / n) * w;
    wob = wob * 0.6 + (r() - 0.5) * amp * 0.12;
    let y = base + wob;
    for (const p of ps) y -= p.a * Math.exp(-(((x - p.c) / p.s) ** 2));
    pts.push([x, Math.max(1, Math.min(h, y))]);
  }
  const line = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${f1(x)} ${f1(y)}`).join('');
  return { fill: `${line}L${w} ${h}L0 ${h}Z`, line, op };
}

const MTN_CACHE = new Map<string, Ridge[]>();
function mountains(seed: number, w: number, h: number): Ridge[] {
  const k = `${seed}:${w}:${h}`;
  let v = MTN_CACHE.get(k);
  if (!v) {
    const r = rng(seed);
    // xa → gần: nhạt → đậm, thấp dần (gần thì chân núi sát đáy hơn)
    v = [ridge(r, w, h, h * 0.62, 4, h * 0.55, 0.22), ridge(r, w, h, h * 0.8, 3, h * 0.5, 0.38), ridge(r, w, h, h * 0.96, 3, h * 0.36, 0.55)];
    MTN_CACHE.set(k, v);
  }
  return v;
}

type DecoProps = { className?: string; seed?: number };

/** Núi xa thủy mặc: ba lớp sống núi, mỗi lớp tô loang đậm ở đỉnh tan dần vào sương ở chân. 320×90. */
export function InkMountains({ className, seed = 7 }: DecoProps) {
  const id = useId().replace(/:/g, '');
  const W = 320;
  const H = 90;
  const rs = mountains(seed, W, H);
  return (
    <svg className={className} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMax meet" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={`${id}m`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="currentColor" stopOpacity="1" />
          <stop offset="0.55" stopColor="currentColor" stopOpacity="0.45" />
          <stop offset="1" stopColor="currentColor" stopOpacity="0" />
        </linearGradient>
      </defs>
      {rs.map((r, i) => (
        <g key={i} opacity={r.op}>
          <path d={r.fill} fill={`url(#${id}m)`} />
          <path d={r.line} fill="none" stroke="currentColor" strokeWidth={0.7 + i * 0.25} strokeLinejoin="round" opacity="0.8" />
        </g>
      ))}
    </svg>
  );
}

/** Lá trúc: hình thoi thuôn hai đầu từ gốc `(x, y)` theo góc `a` (độ), dài `l`, rộng `w`. */
function leaf(x: number, y: number, a: number, l: number, w: number): string {
  const c = Math.cos((a * Math.PI) / 180);
  const s = Math.sin((a * Math.PI) / 180);
  const tx = x + c * l;
  const ty = y + s * l;
  const mx = x + c * l * 0.4;
  const my = y + s * l * 0.4;
  return `M${f1(x)} ${f1(y)}Q${f1(mx - s * w)} ${f1(my + c * w)} ${f1(tx)} ${f1(ty)}Q${f1(mx + s * w * 0.35)} ${f1(my - c * w * 0.35)} ${f1(x)} ${f1(y)}Z`;
}

interface Bamboo {
  stalks: { d: string; w: number; op: number }[];
  twigs: string;
  leaves: { d: string; op: number }[];
}
const BAMBOO_CACHE = new Map<number, Bamboo>();
function bamboo(seed: number): Bamboo {
  let v = BAMBOO_CACHE.get(seed);
  if (v) return v;
  const r = rng(seed);
  const H = 180;
  const stalks: Bamboo['stalks'] = [];
  const leaves: Bamboo['leaves'] = [];
  let twigs = '';
  for (let k = 0; k < 4; k++) {
    const x0 = 14 + k * 20 + r() * 8;
    const lean = 18 + r() * 26 - k * 4;
    const top = 10 + r() * 50 + k * 6;
    const op = 0.95 - k * 0.17;
    const w = 4.2 - k * 0.7;
    // đốt trúc: các đoạn tách bằng khe nhỏ ở mắt đốt
    let y = H;
    let i = 0;
    while (y > top + 6) {
      const seg = 16 + r() * 10;
      const y2 = Math.max(top, y - seg);
      const xa = x0 + lean * ((H - y) / H) ** 1.4;
      const xb = x0 + lean * ((H - y2 + 2) / H) ** 1.4;
      stalks.push({ d: `M${f1(xa)} ${f1(y - 1.5)}L${f1(xb)} ${f1(y2 + 1.5)}`, w: w * (1 - (H - y) / H / 2.5), op });
      // cành + chùm lá ở vài mắt đốt phía trên
      if (i > 1 && r() < 0.55) {
        const dir = r() < 0.5 ? -1 : 1;
        const bx = xb + dir * (12 + r() * 14);
        const by = y2 - 6 - r() * 10;
        twigs += `M${f1(xb)} ${f1(y2)}Q${f1((xb + bx) / 2)} ${f1(y2 - 2)} ${f1(bx)} ${f1(by)}`;
        const n = 3 + Math.floor(r() * 3);
        for (let j = 0; j < n; j++) {
          const a = (dir > 0 ? 10 : 170) + (r() - 0.5) * 90 + (j - n / 2) * 14;
          leaves.push({ d: leaf(bx, by, a, 14 + r() * 10, 2.4 + r() * 1.4), op: op * (0.75 + r() * 0.25) });
        }
      }
      y = y2;
      i++;
    }
    // ngọn: chùm lá rủ
    const tx = x0 + lean * ((H - top) / H) ** 1.4;
    for (let j = 0; j < 4; j++) leaves.push({ d: leaf(tx, top + 2, 200 + j * 40 + (r() - 0.5) * 30, 12 + r() * 8, 2.2 + r()), op });
  }
  v = { stalks, twigs, leaves };
  BAMBOO_CACHE.set(seed, v);
  return v;
}

/** Trúc thủy mặc: 4 thân đốt nghiêng, cành, chùm lá hình thoi thuôn; thân sau nhạt hơn thân trước. 160×180. */
export function InkBamboo({ className, seed = 11 }: DecoProps) {
  const b = bamboo(seed);
  return (
    <svg className={className} viewBox="0 0 160 180" preserveAspectRatio="xMinYMax meet" aria-hidden="true" focusable="false">
      {b.stalks.map((s, i) => (
        <path key={`s${i}`} d={s.d} stroke="currentColor" strokeWidth={s.w} strokeLinecap="round" opacity={s.op} fill="none" />
      ))}
      <path d={b.twigs} stroke="currentColor" strokeWidth="0.9" fill="none" opacity="0.7" />
      {b.leaves.map((l, i) => (
        <path key={`l${i}`} d={l.d} fill="currentColor" opacity={l.op} />
      ))}
    </svg>
  );
}

const PINE_CACHE = new Map<number, { trunk: string; needles: string; clumps: string }>();
/** Tùng: thân cong + cành ngang, chùm kim tỏa hình quạt + mảng tán loang. 120×70. */
function pine(seed: number) {
  let v = PINE_CACHE.get(seed);
  if (v) return v;
  const r = rng(seed);
  const trunk = 'M40 70C44 58 36 50 42 40S56 28 52 18M44 44C56 40 66 42 80 36M42 34C32 30 22 32 12 28M50 24C60 20 70 22 84 16';
  const heads: [number, number, number][] = [
    [82, 33, 13],
    [12, 25, 11],
    [86, 13, 12],
    [52, 14, 10],
    [64, 38, 9],
  ];
  let needles = '';
  let clumps = '';
  for (const [cx, cy, s] of heads) {
    clumps += `M${f1(cx - s)} ${f1(cy)}Q${f1(cx)} ${f1(cy - s * 0.55)} ${f1(cx + s)} ${f1(cy)}Q${f1(cx)} ${f1(cy + s * 0.25)} ${f1(cx - s)} ${f1(cy)}Z`;
    for (let i = 0; i < 11; i++) {
      const a = Math.PI * (1.05 + (i / 10) * 0.9) + (r() - 0.5) * 0.12;
      const l = s * (0.7 + r() * 0.35);
      needles += `M${f1(cx)} ${f1(cy + 1)}L${f1(cx + Math.cos(a) * l)} ${f1(cy + 1 + Math.sin(a) * l * 0.55)}`;
    }
  }
  v = { trunk, needles, clumps };
  PINE_CACHE.set(seed, v);
  return v;
}

export function InkPine({ className, seed = 3 }: DecoProps) {
  const p = pine(seed);
  return (
    <svg className={className} viewBox="0 0 100 70" preserveAspectRatio="xMinYMax meet" aria-hidden="true" focusable="false">
      <path d={p.trunk} stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" fill="none" opacity="0.85" />
      <path d={p.clumps} fill="currentColor" opacity="0.35" />
      <path d={p.needles} stroke="currentColor" strokeWidth="0.8" strokeLinecap="round" fill="none" opacity="0.9" />
    </svg>
  );
}

/** Vệt núi nhỏ sau tiêu đề cột (như concept: chữ "Library" có dải núi mờ phía sau-phải). */
export function TitleWash({ className, seed = 5 }: DecoProps) {
  const id = useId().replace(/:/g, '');
  const rs = mountains(seed, 320, 90).slice(0, 2);
  return (
    <svg className={className} viewBox="0 0 320 90" preserveAspectRatio="none" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={`${id}t`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="currentColor" stopOpacity="0" />
          <stop offset="0.35" stopColor="currentColor" stopOpacity="1" />
          <stop offset="1" stopColor="currentColor" stopOpacity="0" />
        </linearGradient>
      </defs>
      {rs.map((r, i) => (
        <path key={i} d={r.fill} fill={`url(#${id}t)`} opacity={r.op * 1.2} />
      ))}
    </svg>
  );
}

// ---- icon nét mực ----

export type DvIcoName =
  | 'open'
  | 'save'
  | 'run'
  | 'play'
  | 'pause'
  | 'first'
  | 'last'
  | 'step'
  | 'loop'
  | 'plus'
  | 'copy'
  | 'trash'
  | 'eye'
  | 'eyeOff'
  | 'lock'
  | 'move'
  | 'rotate'
  | 'target'
  | 'grid'
  | 'up'
  | 'down'
  | 'right'
  | 'list'
  | 'colLib'
  | 'colInsp'
  | 'colDock'
  | 'fold'
  | 'search'
  | 'clear'
  | 'sword'
  | 'trail'
  | 'dots'
  | 'ring'
  | 'sound'
  | 'shake'
  | 'hit'
  | 'flash'
  | 'hourglass'
  | 'camera'
  | 'film'
  | 'knob'
  | 'probe'
  | 'note'
  | 'scene'
  | 'user'
  | 'beast'
  | 'gem';

const ICO: Record<DvIcoName, ReactElement> = {
  open: <path d="M3 7h6l2 2h10v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1zM3 11h18" />,
  save: <path d="M5 4h11l3 3v13H5zM8 4v5h7V4M8 20v-6h8v6" />,
  run: <path d="M7 5l12 7-12 7z" />,
  play: <path d="M8 5l11 7-11 7z" fill="currentColor" />,
  pause: <path d="M8.5 5v14M15.5 5v14" strokeWidth="2.6" />,
  first: <path d="M6 5v14M18 5 9 12l9 7z" fill="currentColor" />,
  last: <path d="M18 5v14M6 5l9 7-9 7z" fill="currentColor" />,
  step: <path d="M6 5l8 7-8 7zM18 5v14" fill="currentColor" />,
  loop: <path d="M17 3l3 3-3 3M4 11V9a3 3 0 0 1 3-3h13M7 21l-3-3 3-3M20 13v2a3 3 0 0 1-3 3H4" />,
  plus: <path d="M4 4h16v16H4zM12 8v8M8 12h8" />,
  copy: <path d="M9 9h11v11H9zM5 15H4V4h11v1" />,
  trash: <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6" />,
  eye: <path d="M2 12s4-6.5 10-6.5S22 12 22 12s-4 6.5-10 6.5S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z" />,
  eyeOff: <path d="M2 12s4-6.5 10-6.5S22 12 22 12s-4 6.5-10 6.5S2 12 2 12zM4 4l16 16" />,
  lock: <path d="M7 11V8a5 5 0 0 1 10 0v3M6 11h12v9H6zM12 14v3" />,
  move: <path d="M12 3v18M3 12h18M12 3 9.5 5.5M12 3l2.5 2.5M12 21l-2.5-2.5M12 21l2.5-2.5M3 12l2.5-2.5M3 12l2.5 2.5M21 12l-2.5-2.5M21 12l-2.5 2.5" />,
  rotate: <path d="M20 12a8 8 0 1 1-2.3-5.6M20 4v5h-5" />,
  target: <path d="M12 5a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM12 10a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM12 2v4M12 18v4M2 12h4M18 12h4" />,
  grid: <path d="M4 4h16v16H4zM4 9.3h16M4 14.7h16M9.3 4v16M14.7 4v16" />,
  up: <path d="m6 15 6-6 6 6" />,
  down: <path d="m6 9 6 6 6-6" />,
  right: <path d="m9 6 6 6-6 6" />,
  list: <path d="M8 6h12M8 12h12M8 18h12M4 6h.5M4 12h.5M4 18h.5" />,
  colLib: <path d="M3 4h18v16H3zM9 4v16" />,
  colInsp: <path d="M3 4h18v16H3zM15 4v16" />,
  colDock: <path d="M3 4h18v16H3zM3 15h18" />,
  fold: <path d="M3 4h18v16H3zM3 9h18M9 14l3-3 3 3" />,
  search: <path d="M10 4a6 6 0 1 0 0 12 6 6 0 0 0 0-12zM15 15l5 5" />,
  clear: <path d="M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM9 9l6 6M15 9l-6 6" />,
  sword: <path d="M5 19l3-3M7 17l-2 2M9 15l9-9V4h-2l-9 9M14 8l2 2" />,
  trail: <path d="M4 19c7 0 11-6 16-14M4 14c5 0 8-3 11-8" />,
  dots: <path d="M6 8h.5M11 5h.5M15 9h.5M8 13h.5M16 15h.5M12 18h.5M19 6h.5" strokeWidth="3" />,
  ring: <path d="M12 6c5 0 9 2.7 9 6s-4 6-9 6-9-2.7-9-6 4-6 9-6zM12 10c2 0 3.5.9 3.5 2s-1.5 2-3.5 2-3.5-.9-3.5-2 1.5-2 3.5-2z" />,
  sound: <path d="M4 10h4l5-4v12l-5-4H4zM16 9a4 4 0 0 1 0 6M19 6a8 8 0 0 1 0 12" />,
  shake: <path d="M2 12h4l2-5 3 10 3-8 2 3h6" />,
  hit: <path d="M12 3l2 6 6-2-4 5 4 5-6-2-2 6-2-6-6 2 4-5-4-5 6 2z" />,
  flash: <path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z" />,
  hourglass: <path d="M6 3h12M6 21h12M8 3c0 5 8 6 8 9s-8 4-8 9M16 3c0 5-8 6-8 9s8 4 8 9" />,
  camera: <path d="M3 8h12v9H3zM15 11l5-3v9l-5-3" />,
  film: <path d="M4 4h16v16H4zM8 4v16M16 4v16M4 8h4M4 12h4M4 16h4M16 8h4M16 12h4M16 16h4" />,
  knob: <path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0M14 4v4M8 10v4M16 16v4" />,
  probe: <path d="M3 20h18M5 16l4-5 4 3 6-8" />,
  note: <path d="M5 4h14v16H5zM8 8h8M8 12h8M8 16h5" />,
  scene: <path d="M3 19 9 8l3 5 3-4 6 10zM15 5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3z" />,
  user: <path d="M12 4a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zM5 21c1-5 4-7 7-7s6 2 7 7" />,
  beast: <path d="M5 10l2-5 3 4h4l3-4 2 5-1 5-3 4H9l-3-4zM10 13h.5M14 13h.5" />,
  gem: <path d="M7 4h10l4 5-9 11L3 9zM3 9h18M9 4l3 16M15 4l-3 16" />,
};

/** Icon nét mực 24×24 (`currentColor`), cỡ mặc định 16 px. */
export function DvIco({ name, size = 16 }: { name: DvIcoName; size?: number }) {
  return (
    <svg className="dv-ico" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      {ICO[name]}
    </svg>
  );
}

/** Icon của loại sự kiện timeline FX (Thanh thời gian). */
export function eventIco(type: string): DvIcoName {
  switch (type) {
    case 'mesh':
    case 'kiem':
      return 'sword';
    case 'trail':
    case 'bolt':
      return 'trail';
    case 'particles':
    case 'particle':
      return 'dots';
    case 'decal':
      return 'ring';
    case 'sound':
    case 'soundAt':
      return 'sound';
    case 'shake':
      return 'shake';
    case 'impact':
      return 'hit';
    case 'flash':
    case 'vignette':
      return 'flash';
    case 'hitstop':
    case 'slowmo':
      return 'hourglass';
    case 'camera':
      return 'camera';
    default:
      return 'film';
  }
}
