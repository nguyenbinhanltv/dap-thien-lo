// HUD Biển Quái (H6): dải trên bố cục bầy quái chỉ hiện khi `hordeStore` báo trận Biển Quái; HUD chơi tay thường giữ nguyên markup.
import { afterEach, describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { actionStore, EMPTY_SNAP, type ActionHudSnap } from '../../../game/action/actionStore';
import { EMPTY_HORDE_SNAP, hordeStore, type HordeHudSnap } from '../../../game/action/hordeStore';
import { ActionHud } from './ActionHud';
import { HordeTop, HordeTram, segState, tramTier } from './HordeHud';

const SLOTS = [0, 1, 2, 3, 4].map((i) => ({ id: i < 3 ? 'skl_phi_kiem' : '', ult: i === 4 }));
const SNAP: ActionHudSnap = { ...EMPTY_SNAP, live: true, hp: 50, hpMax: 100, kills: 128, total: 912, wave: 2, waveCount: 3, stage: 'ai_nk_1', tier: 1, slots: SLOTS };
const SEA: HordeHudSnap = { ...EMPTY_HORDE_SNAP, live: true, phase: 1, phases: 3, frac: 0.4, mode: 'rise', peaks: [0.7, 0.7, 0.7] };

afterEach(() => {
  actionStore.publish(EMPTY_SNAP);
  hordeStore.reset();
});

describe('HUD Biển Quái', () => {
  it('trận chơi tay thường: không có phần tử Biển Quái nào, dải cũ còn nguyên', () => {
    actionStore.publish(SNAP);
    const html = renderToStaticMarkup(<ActionHud />);
    expect(html).not.toContain('hd-');
    expect(html).not.toContain('data-horde');
    expect(html).not.toContain('data-run');
    expect(html).toContain('data-testid="act-kills"');
    expect(html).toContain('data-testid="act-wave"');
    expect(html).toContain('class="act-ribbon"');
  });

  it('trận Biển Quái: dải thủy triều ba pha, Hạ / Còn, Trảm; dải cũ (ruy băng, Đợt) nhường chỗ; thanh kỹ năng giữ nguyên', () => {
    actionStore.publish(SNAP);
    hordeStore.publish(SEA);
    const html = renderToStaticMarkup(<ActionHud />);
    expect(html).toContain('data-horde="1"');
    expect(html).toContain('data-testid="hd-tide"');
    expect((html.match(/class="hd-seg"/g) ?? []).length).toBe(3);
    expect(html).toContain('Triều 2/3');
    expect(html).toContain('Triều dâng');
    expect(html).toContain('Hạ 128');
    expect(html).toContain('Còn 784');
    expect(html).toContain('data-testid="hd-tram"');
    expect(html).not.toContain('class="act-ribbon"');
    expect(html).not.toContain('data-testid="act-wave"');
    expect(html).not.toContain('data-testid="hd-elite"');
    for (let i = 0; i < 5; i++) expect(html).toContain(`data-testid="act-slot-${i}"`);
  });

  it('cờ `data-run="live"` (cất nút trang chủ, thu gọn cụm điều khiển) chỉ có khi trận Biển Quái đang chạy; trận xong thì mất', () => {
    actionStore.publish(SNAP);
    hordeStore.publish(SEA);
    const live = renderToStaticMarkup(<ActionHud />);
    expect(live).toContain('data-run="live"');
    expect(live).not.toContain('data-fight'); // cờ lùi khối ấn của chơi tay thường (#C12) không áp cho Biển Quái
    actionStore.publish({ ...SNAP, ended: true, winner: 'A' });
    const done = renderToStaticMarkup(<ActionHud />);
    expect(done).toContain('data-horde="1"');
    expect(done).not.toContain('data-run');
  });

  it('đỉnh tinh anh: nhãn đổi, thanh máu gộp của tinh anh; mốc tinh anh đã qua thì sáng kim', () => {
    const html = renderToStaticMarkup(<HordeTop snap={SNAP} sea={{ ...SEA, frac: 0.8, mode: 'peak', elites: 4, eliteHp: 150 }} title="Ải" />);
    expect(html).toContain('data-mode="peak"');
    expect(html).toContain('Tinh anh tới');
    expect(html).toContain('Tinh anh ×4');
    expect(html).toContain('aria-valuenow="150"');
    // pha 1 đã qua + pha 2 đã quá mốc 0,7 = 2 mốc sáng; pha 3 chưa
    expect((html.match(/data-hit="1"/g) ?? []).length).toBe(2);
    expect((html.match(/data-hit="0"/g) ?? []).length).toBe(1);
  });

  it('Ải Chủ (không có thủy triều): không vẽ dải thủy triều; có Ải Chủ thì thanh mang nhãn Ải Chủ', () => {
    const html = renderToStaticMarkup(<HordeTop snap={SNAP} sea={{ ...SEA, phases: 0, peaks: [], mode: 'peak', elites: 1, eliteHp: 200, boss: true }} title="Ải" />);
    expect(html).not.toContain('hd-tide');
    expect(html).toContain('Ải Chủ');
  });

  it('Trảm: ẩn lúc đầu (số ghi thẳng vào DOM khi chạy), bậc chữ theo chuỗi; trạng thái đoạn thủy triều', () => {
    const html = renderToStaticMarkup(<HordeTram />);
    expect(html).toContain('data-on="0"');
    expect(html).toContain('Trảm');
    expect(html).toContain('aria-hidden="true"');
    expect([0, 49, 50, 149, 150, 999].map(tramTier)).toEqual([0, 0, 1, 1, 2, 2]);
    expect([0, 1, 2].map((i) => segState(i, 1))).toEqual(['done', 'now', 'todo']);
  });
});
