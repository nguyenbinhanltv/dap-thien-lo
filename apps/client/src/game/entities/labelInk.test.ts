import { describe, expect, it } from 'vitest';
import { drawTmLabel, TM_LABEL, TM_LABEL_BOX, tmLabelFill, type LabelCtx, type LabelMark } from './labelInk';

/** Canvas giả: ghi lại màu của mọi lần tô/viền và chữ đã vẽ; bề rộng chữ = 0,5 × cỡ font × số ký tự. */
function fakeCtx() {
  const fills: string[] = [];
  const strokes: string[] = [];
  const texts: { t: string; x: number; y: number; fill: string; px: number }[] = [];
  const px = (font: string) => Number(/(\d+)px/.exec(font)![1]);
  const g = {
    font: '',
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    lineJoin: 'round',
    shadowColor: '',
    shadowBlur: 0,
    globalAlpha: 1,
    measureText: (t: string) => ({ width: t.length * px(g.font) * 0.5 }),
    fillText(t: string, x: number, y: number) {
      fills.push(String(g.fillStyle));
      texts.push({ t, x, y, fill: String(g.fillStyle), px: px(g.font) });
    },
    strokeText() {
      strokes.push(String(g.strokeStyle));
    },
    beginPath() {},
    moveTo() {},
    lineTo() {},
    quadraticCurveTo() {},
    closePath() {},
    fill() {
      fills.push(String(g.fillStyle));
    },
    stroke() {
      strokes.push(String(g.strokeStyle));
    },
  };
  return { g: g as unknown as LabelCtx, fills, strokes, texts };
}

const W = 512;
const H = 128;
const draw = (text: string, mark: LabelMark, sub = 'tầng 1') => {
  const c = fakeCtx();
  const w = drawTmLabel(c.g, { text, sub, mark }, 0, 0, W, H);
  return { ...c, w };
};

/** Hue (độ), độ bão hòa và độ sáng HSL của một mã màu `#rrggbb` (tính thẳng trên sRGB). */
function hs(hex: string): { h: number; s: number; l: number } {
  const [r, g, b] = [1, 3, 5].map((k) => parseInt(hex.slice(k, k + 2), 16) / 255) as [number, number, number];
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  if (d === 0) return { h: 0, s: 0, l };
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: h * 60, s, l };
}

describe('nhãn tên mực Thủy Mặc', () => {
  it('bảng màu không có đỏ/cam (dành cho vạch báo của địch)', () => {
    for (const [k, hex] of Object.entries(TM_LABEL)) {
      const { h, s, l } = hs(hex);
      // đỏ/cam: hue < 40° hoặc > 340° với bão hòa đáng kể (màu giấy rất sáng không tính)
      expect(s < 0.2 || l > 0.85 || (h >= 40 && h <= 340), `${k} ${hex} h=${h.toFixed(0)} s=${s.toFixed(2)}`).toBe(true);
    }
  });

  it('mọi cấp chỉ dùng màu trong bảng; tên là mực, viền chữ là giấy', () => {
    const pal = new Set<string>(Object.values(TM_LABEL));
    for (const mark of ['', 'boss', 'elite', 'dim'] as const) {
      const r = draw('Thạch Tượng', mark);
      for (const c of [...r.fills, ...r.strokes]) expect(pal.has(c), `${mark}: ${c}`).toBe(true);
      const name = r.texts.find((x) => x.t === 'Thạch Tượng')!;
      expect(name.fill).toBe(mark === 'dim' ? TM_LABEL.inkDim : TM_LABEL.ink);
      expect(r.strokes).toContain(TM_LABEL.paper);
    }
  });

  it('boss có ấn kim + gạch chân kim tuyến, tinh anh chỉ có dấu nhỏ, quái thường không có dấu', () => {
    const boss = draw('Phù Chủ', 'boss');
    const elite = draw('Phù Chủ', 'elite');
    const plain = draw('Phù Chủ', '');
    const gold = (r: { fills: string[] }) => r.fills.filter((c) => c === TM_LABEL.gold).length;
    expect(gold(boss)).toBeGreaterThanOrEqual(2); // nét gạch chân + ấn
    expect(gold(elite)).toBe(1); // chấm kim trong ô thoi rỗng
    expect(gold(plain)).toBe(0);
    expect(boss.w).toBeGreaterThan(plain.w);
    // chữ lùi sang phải nhường chỗ cho ấn, cả cụm vẫn canh giữa ô
    const bx = boss.texts.find((x) => x.t === 'Phù Chủ')!.x;
    expect(bx).toBeGreaterThan(W / 2);
    expect(plain.texts.find((x) => x.t === 'Phù Chủ')!.x).toBe(W / 2);
  });

  it('tên dài thu cỡ chữ cho vừa ô (kể cả chỗ của ấn), không bị cắt hai đầu', () => {
    const long = 'Huyết Nha Lang Vương Thống Lĩnh · Tinh anh';
    const r = draw(long, 'elite');
    expect(r.w).toBeLessThanOrEqual(W - 56 + 0.5);
    expect(r.texts.find((x) => x.t === long)!.px).toBeLessThan(56);
  });

  it('bề rộng chiếm chỗ bám theo chữ thật: tên tinh anh bỏ hậu tố "· Tinh anh" hẹp hơn hẳn, luôn trong ô', () => {
    const short = tmLabelFill(draw('Sa Nô', 'elite').w, W);
    const long = tmLabelFill(draw('Sa Nô · Tinh anh', 'elite').w, W);
    expect(short).toBeLessThan(long * 0.8);
    expect(tmLabelFill(draw('Sói', '').w, W)).toBeGreaterThanOrEqual(0.2);
    expect(long).toBeLessThanOrEqual(0.96);
  });

  it('dòng cấp nằm trên tên; cả hai nằm trong hộp né của số sát thương', () => {
    const r = draw('Sói Xám', '');
    const sub = r.texts.find((x) => x.t === 'tầng 1')!;
    const name = r.texts.find((x) => x.t === 'Sói Xám')!;
    expect(sub.y).toBeLessThan(name.y);
    const mid = H * (0.5 - TM_LABEL_BOX.up);
    const half = H * TM_LABEL_BOX.half;
    expect(sub.y - sub.px / 2).toBeGreaterThanOrEqual(mid - half - 1);
    expect(name.y + name.px / 2).toBeLessThanOrEqual(mid + half + 1);
  });
});
