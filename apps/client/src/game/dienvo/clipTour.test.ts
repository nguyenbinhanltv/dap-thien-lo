import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ClipTour, type TourLab } from './clipTour';
import type { LabModel, LabShow } from './clipLab';

/** Hàng soi giả: playhead chạy theo đồng hồ giả (1 giây thật = 1 giây clip), clip dài 0,5 s; `missing` = model không có clip đó. */
function fakeLab(missing: ReadonlySet<string> = new Set()) {
  let clip = '';
  let t = 0;
  let show: LabShow = 'all';
  const lab: TourLab & { advance(dt: number): void; shows: LabShow[]; select(name: string): Promise<void> } = {
    get t() {
      return t;
    },
    get show() {
      return show;
    },
    shows: [],
    duration: () => 0.5,
    setShow(s: LabShow) {
      show = s;
      this.shows.push(s);
    },
    state: () => ({ models: [{ g: 'lt' as LabModel, ready: true, hasA: !missing.has(clip) }] }),
    advance(dt: number) {
      t = (t + dt) % 0.5;
    },
    async select(name: string) {
      clip = name;
      t = 0;
    },
  };
  return lab;
}

describe('Phát lần lượt (ClipTour)', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('phát mỗi clip hết một lượt theo playhead, bỏ clip model không có, trả lại chế độ hiện model cũ', async () => {
    const lab = fakeLab(new Set(['b']));
    const tour = new ClipTour();
    const seen: string[] = [];
    tour.onChange(() => tour.state.running && tour.state.clip && seen.at(-1) !== tour.state.clip && seen.push(tour.state.clip));
    const tick = setInterval(() => lab.advance(0.05), 50);
    const p = tour.start('lt', 'tuyet_thuc', ['a', 'b', 'c'], { select: (n) => lab.select(n), lab });
    await vi.advanceTimersByTimeAsync(5000);
    const steps = await p;
    clearInterval(tick);
    expect(seen).toEqual(['a', 'b', 'c']);
    expect(steps.map((s) => [s.name, s.played])).toEqual([
      ['a', true],
      ['b', false],
      ['c', true],
    ]);
    expect(steps[0]!.sec).toBeGreaterThanOrEqual(0.5 - 1e-3);
    expect(lab.shows.at(-1)).toBe('all');
    expect(lab.shows).toContain('lt');
    expect(tour.state.running).toBe(false);
  });

  it('stop() dừng giữa chừng', async () => {
    const lab = fakeLab();
    const tour = new ClipTour();
    const tick = setInterval(() => lab.advance(0.05), 50);
    const p = tour.start('lt', 'tuyet_thuc', ['a', 'b', 'c'], { select: (n) => lab.select(n), lab });
    await vi.advanceTimersByTimeAsync(250);
    tour.stop();
    await vi.advanceTimersByTimeAsync(500);
    const steps = await p;
    clearInterval(tick);
    expect(steps.length).toBe(1);
    expect(tour.state.running).toBe(false);
  });
});
