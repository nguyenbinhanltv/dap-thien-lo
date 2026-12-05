import { afterEach, describe, expect, it, vi } from 'vitest';
import { DvShot, shotRect, SHOT_TIMEOUT_MS } from './shot';

describe('chụp ảnh sân (__dienvo.shot)', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('vùng ô sân quy ra điểm canvas (DPR 2), ô hỏng / quá nhỏ = cả canvas', () => {
    const css = { left: 0, top: 0, width: 1000, height: 500 };
    expect(shotRect(2000, 1000, css, { left: 250, top: 50, right: 750, bottom: 450 })).toEqual([500, 100, 1000, 800]);
    expect(shotRect(2000, 1000, css, null)).toEqual([0, 0, 2000, 1000]);
    expect(shotRect(2000, 1000, css, { left: 10, top: 10, right: 12, bottom: 12 })).toEqual([0, 0, 2000, 1000]);
    // ô tràn ra ngoài canvas bị kẹp
    expect(shotRect(1000, 500, css, { left: -50, top: -50, right: 2000, bottom: 2000 })).toEqual([0, 0, 1000, 500]);
  });

  function deps() {
    const drawImage = vi.fn();
    const out = { width: 0, height: 0, getContext: () => ({ drawImage }), toDataURL: vi.fn((type: string) => `data:${type};base64,AAA`) };
    const canvas = { width: 2000, height: 1000, getBoundingClientRect: () => ({ left: 0, top: 0, width: 1000, height: 500 }) };
    const shot = new DvShot({
      canvas: canvas as unknown as HTMLCanvasElement,
      cell: () => ({ left: 250, top: 50, right: 750, bottom: 450 }) as DOMRect,
      draws: () => 42,
      make: () => out as unknown as HTMLCanvasElement,
    });
    return { shot, drawImage, out };
  }

  it('chụp ở khung vẽ kế: ô sân, thu nhỏ, kiểu ảnh, draw call', async () => {
    const { shot, drawImage, out } = deps();
    const p = shot.take({ scale: 0.5, type: 'image/jpeg', quality: 0.8 });
    expect(shot.pending).toBe(1);
    shot.post();
    const r = await p;
    expect(r).toMatchObject({ w: 500, h: 400, region: 'cell', type: 'image/jpeg', draws: 42 });
    expect(r.dataUrl.startsWith('data:image/jpeg')).toBe(true);
    expect(drawImage).toHaveBeenCalledWith(expect.anything(), 500, 100, 1000, 800, 0, 0, 500, 400);
    expect(out.toDataURL).toHaveBeenCalledWith('image/jpeg', 0.8);
    expect(shot.pending).toBe(0);
    expect(shot.shots).toBe(1);
  });

  it('cả canvas', async () => {
    const { shot } = deps();
    const p = shot.take({ region: 'full', scale: 0.25 });
    shot.post();
    expect(await p).toMatchObject({ w: 500, h: 250, region: 'full' });
  });

  it('không ai gọi thì post không làm gì', () => {
    const { shot, drawImage } = deps();
    shot.post();
    expect(drawImage).not.toHaveBeenCalled();
  });

  it('đối số sai bị từ chối ngay', async () => {
    const { shot } = deps();
    await expect(shot.take({ scale: 0 })).rejects.toThrow(/scale/);
    await expect(shot.take({ scale: 2 })).rejects.toThrow(/scale/);
    await expect(shot.take({ quality: 1.5 })).rejects.toThrow(/quality/);
  });

  it('không có khung nào vẽ → từ chối khi hết giờ; đóng phòng → từ chối việc chờ', async () => {
    vi.useFakeTimers();
    const { shot } = deps();
    const p = shot.take();
    const q = expect(p).rejects.toThrow(new RegExp(`${SHOT_TIMEOUT_MS} ms`));
    vi.advanceTimersByTime(SHOT_TIMEOUT_MS + 1);
    await q;
    expect(shot.pending).toBe(0);
    const p2 = shot.take();
    shot.dispose();
    await expect(p2).rejects.toThrow(/đã đóng/);
  });
});
