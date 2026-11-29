import { describe, expect, it } from 'vitest';
import { avoidRects, DEFAULT_INSET, edgePlace, INDICATOR_EXTENT } from './offscreen';

// Chiếu phối cảnh fov 60°, khung 1600×900.
const W = 1600;
const H = 900;
const P11 = 1 / Math.tan(Math.PI / 6);
const P00 = P11 / (W / H);

describe('edgePlace', () => {
  it('ẩn khi điểm nằm giữa khung nhìn', () => {
    expect(edgePlace(0, 0, -20, P00, P11, W, H)).toBeNull();
    expect(edgePlace(5, 2, -20, P00, P11, W, H)).toBeNull();
  });

  it('bám mép phải khi điểm lệch xa sang phải', () => {
    const at = edgePlace(100, 0, -20, P00, P11, W, H)!;
    expect(at).not.toBeNull();
    expect(at.x).toBeCloseTo(W - DEFAULT_INSET.right);
    expect(Math.abs(at.angle)).toBeLessThan(0.01);
  });

  it('điểm sau lưng camera hơi thấp → mép dưới, không bị lật lên trên', () => {
    const at = edgePlace(0.5, -3, 15, P00, P11, W, H)!;
    expect(at.y).toBeCloseTo(H - DEFAULT_INSET.bottom);
    expect(at.angle).toBeGreaterThan(0);
  });

  it('điểm sau lưng lệch trái → nửa trái màn hình', () => {
    const at = edgePlace(-10, -1, 10, P00, P11, W, H)!;
    expect(at.x).toBeLessThan(W / 2);
  });

  it('ngay sau lưng (vx = vy = 0) → chỉ xuống', () => {
    const at = edgePlace(0, 0, 10, P00, P11, W, H)!;
    expect(at.y).toBeCloseTo(H - DEFAULT_INSET.bottom);
    expect(at.angle).toBeCloseTo(Math.PI / 2);
  });

  it('luôn nằm trong khung lề', () => {
    for (let a = 0; a < Math.PI * 2; a += 0.3) {
      for (const vz of [-5, 5]) {
        const at = edgePlace(Math.cos(a) * 50, Math.sin(a) * 50, vz, P00, P11, W, H);
        if (!at) continue;
        expect(at.x).toBeGreaterThanOrEqual(DEFAULT_INSET.left - 1e-6);
        expect(at.x).toBeLessThanOrEqual(W - DEFAULT_INSET.right + 1e-6);
        expect(at.y).toBeGreaterThanOrEqual(DEFAULT_INSET.top - 1e-6);
        expect(at.y).toBeLessThanOrEqual(H - DEFAULT_INSET.bottom + 1e-6);
      }
    }
  });
});

describe('avoidRects', () => {
  const chat = { left: 14, top: 708, right: 374, bottom: 886 };
  const rightCol = { left: 1396, top: 14, right: 1586, bottom: 260 };
  it('mép trái bị khung chat che → trượt lên trên chat', () => {
    const at = { x: DEFAULT_INSET.left, y: 720, angle: Math.PI };
    avoidRects(at, [chat, rightCol], W, H);
    expect(at.y).toBeCloseTo(chat.top - INDICATOR_EXTENT.down);
    expect(at.x).toBe(DEFAULT_INSET.left);
  });
  it('mép phải dưới cột bản đồ nhỏ → trượt xuống dưới cột', () => {
    const at = { x: W - DEFAULT_INSET.right, y: 120, angle: 0 };
    avoidRects(at, [chat, rightCol], W, H);
    expect(at.y).toBeCloseTo(rightCol.bottom + INDICATOR_EXTENT.up);
  });
  it('mép dưới trên khung chat → trượt ngang sang phải chat', () => {
    const at = { x: 200, y: H - DEFAULT_INSET.bottom, angle: Math.PI / 2 };
    avoidRects(at, [chat], W, H);
    expect(at.x).toBeCloseTo(chat.right + INDICATOR_EXTENT.side);
  });
  it('không chạm khối nào thì giữ nguyên', () => {
    const at = { x: 800, y: H - DEFAULT_INSET.bottom, angle: Math.PI / 2 };
    avoidRects(at, [chat, rightCol], W, H);
    expect(at).toEqual({ x: 800, y: H - DEFAULT_INSET.bottom, angle: Math.PI / 2 });
  });
});

describe('spreadFrom (M-4): chỉ báo trùng chỗ', () => {
  it('đẩy ngang khỏi chỉ báo đã đặt, không đụng chỉ báo xa', async () => {
    const { spreadFrom } = await import('./offscreen');
    const placed = [{ x: 640, y: 40 }];
    const a = { x: 640, y: 40, angle: 0 };
    spreadFrom(a, placed, 1, 1280);
    expect(a.x).toBeGreaterThan(640 + 40);
    const far = { x: 200, y: 40, angle: 0 };
    spreadFrom(far, placed, 1, 1280);
    expect(far.x).toBe(200);
    const other = { x: 640, y: 400, angle: 0 };
    spreadFrom(other, placed, 1, 1280);
    expect(other.x).toBe(640);
  });
  it('sát mép phải thì trượt sang trái, không ra khỏi khung', async () => {
    const { spreadFrom, DEFAULT_INSET } = await import('./offscreen');
    const edge = 1280 - DEFAULT_INSET.right;
    const a = { x: edge, y: 40, angle: 0 };
    spreadFrom(a, [{ x: edge, y: 40 }], 1, 1280);
    expect(a.x).toBeLessThan(edge);
    expect(a.x).toBeGreaterThanOrEqual(DEFAULT_INSET.left);
  });
});
