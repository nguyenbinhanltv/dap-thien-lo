import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { actionStore, createActionStore, EMPTY_SNAP, sameSnap, type ActionHudSnap } from '../../../game/action/actionStore';
import { cdFrac, cdText, slotKey, slotState } from './cooldown';
import { ActionHud } from './ActionHud';
import { SkillBar } from './SkillBar';

const SLOTS = [
  { id: 'skl_kiem_khi_tram', ult: false },
  { id: '', ult: false },
  { id: 'skl_kiem_khi_tram', ult: false },
  { id: '', ult: false },
  { id: 'skl_van_kiem_quy_tong', ult: true },
];
const SNAP: ActionHudSnap = { ...EMPTY_SNAP, live: true, hp: 50, hpMax: 100, kills: 7, total: 61, wave: 2, waveCount: 5, stage: 'ai_nk_1', tier: 1, slots: SLOTS };

describe('thanh kỹ năng: toán hồi chiêu', () => {
  it('cdFrac 0..1, ô trống/không hồi chiêu = 0, kẹp khi left > total', () => {
    expect(cdFrac({ left: 0, total: 8 })).toBe(0);
    expect(cdFrac({ left: 4, total: 8 })).toBe(0.5);
    expect(cdFrac({ left: 8, total: 8 })).toBe(1);
    expect(cdFrac({ left: 12, total: 8 })).toBe(1);
    expect(cdFrac({ left: 3, total: 0 })).toBe(0);
    expect(cdFrac({ left: Number.NaN, total: 8 })).toBe(0);
  });

  it('cdText: ≥ 10 s số nguyên làm tròn lên, < 10 s một chữ số thập phân, sắp xong = rỗng', () => {
    expect(cdText(0)).toBe('');
    expect(cdText(0.04)).toBe('');
    expect(cdText(0.41)).toBe('0.5');
    expect(cdText(3.2)).toBe('3.2');
    expect(cdText(9.96)).toBe('10');
    expect(cdText(12.01)).toBe('13');
  });

  it('slotState: trống / đang hồi / thiếu linh lực / sẵn sàng; nhãn phím 1–5', () => {
    expect(slotState(undefined)).toBe('empty');
    expect(slotState({ id: '', left: 0, total: 0, usable: false })).toBe('empty');
    expect(slotState({ id: 'a', left: 2, total: 8, usable: true })).toBe('cd');
    expect(slotState({ id: 'a', left: 0, total: 8, usable: false })).toBe('mp');
    expect(slotState({ id: 'a', left: 0, total: 8, usable: true })).toBe('ready');
    expect([0, 1, 2, 3, 4].map(slotKey)).toEqual(['1', '2', '3', '4', '5']);
  });
});

describe('actionStore', () => {
  it('ô chiêu lấy một lần; chỉ nhận 0..4', () => {
    const s = createActionStore();
    expect(s.takeCast()).toBe(-1);
    s.pressSlot(2);
    expect(s.takeCast()).toBe(2);
    expect(s.takeCast()).toBe(-1);
    s.pressSlot(7);
    s.pressSlot(-1);
    expect(s.takeCast()).toBe(-1);
  });

  it('onPress báo mỗi lần bấm ô hợp lệ (để UI lún/bắn mực), bỏ ô ngoài 0..4, gỡ được', () => {
    const s = createActionStore();
    const got: number[] = [];
    const off = s.onPress((i) => got.push(i));
    s.pressSlot(0);
    s.pressSlot(4);
    s.pressSlot(5);
    s.pressSlot(1.5);
    off();
    s.pressSlot(2);
    expect(got).toEqual([0, 4]);
    expect(s.takeCast()).toBe(2);
  });

  it('publish chỉ báo khi HUD thật sự đổi (máu làm tròn 0,5%)', () => {
    const s = createActionStore();
    let n = 0;
    s.subscribe(() => n++);
    s.publish(SNAP);
    s.publish({ ...SNAP, hp: 50.1 });
    expect(n).toBe(1);
    s.publish({ ...SNAP, kills: 8 });
    expect(n).toBe(2);
    expect(sameSnap(SNAP, { ...SNAP, slots: SLOTS.map((x) => ({ ...x })) })).toBe(true);
    expect(sameSnap(SNAP, { ...SNAP, slots: [...SLOTS.slice(0, 4), { id: 'x', ult: true }] })).toBe(false);
  });

  it('onFrame nhận hồi chiêu mỗi khung, gỡ được', () => {
    const s = createActionStore();
    const got: number[] = [];
    const off = s.onFrame((c) => got.push(c.length));
    s.frame([{ id: 'a', left: 1, total: 2, usable: true }]);
    off();
    s.frame([]);
    expect(got).toEqual([1]);
  });
});

describe('HUD chơi tay', () => {
  it('chưa có trận sống: không vẽ gì', () => {
    actionStore.publish(EMPTY_SNAP);
    expect(renderToStaticMarkup(<ActionHud />)).toBe('');
  });

  it('có trận: máu, số quái đã hạ, đợt, công tắc Tự động, 5 ô chiêu; không có nút tốc độ/Bỏ qua', () => {
    actionStore.publish(SNAP);
    const html = renderToStaticMarkup(<ActionHud />);
    expect(html).toContain('data-testid="act-kills"');
    expect(html).toContain('7/61');
    expect(html).toContain('2/5');
    expect(html).toContain('data-testid="act-auto"');
    expect(html).toContain('role="switch"');
    for (let i = 0; i < 5; i++) expect(html).toContain(`data-testid="act-slot-${i}"`);
    expect(html).not.toContain('×2');
    expect(html).not.toContain('idle-hud-result');
    actionStore.publish(EMPTY_SNAP);
  });

  it('cờ hiển thị `data-fight="live"` (khối ấn trang chủ lùi trên màn chạm hẹp) chỉ khi trận chơi tay chưa xong; không dùng `data-run` của Biển Quái', () => {
    actionStore.publish(SNAP);
    const live = renderToStaticMarkup(<ActionHud />);
    expect(live).toContain('data-fight="live"');
    expect(live).not.toContain('data-run');
    actionStore.publish({ ...SNAP, ended: true, winner: 'A' });
    expect(renderToStaticMarkup(<ActionHud />)).not.toContain('data-fight');
    actionStore.publish(EMPTY_SNAP);
  });

  it('thanh kỹ năng: ô trống bị khóa, ô tuyệt chiêu vòng kim tuyến, nhãn phím chỉ khi có bàn phím', () => {
    const desk = renderToStaticMarkup(<SkillBar slots={SLOTS} keys />);
    expect((desk.match(/disabled=""/g) ?? []).length).toBe(2);
    expect(desk).toContain('tm-ring-gold act-slot act-ult');
    expect((desk.match(/class="act-key"/g) ?? []).length).toBe(5);
    const touch = renderToStaticMarkup(<SkillBar slots={SLOTS} keys={false} />);
    expect(touch).not.toContain('act-key');
    // lớp trang trí phản hồi (mực bắn, đóa mực, kim tuyến) có sẵn trong mỗi ô, ẩn với trình đọc màn hình
    for (const c of ['act-splash', 'act-bloom', 'act-glint']) expect((desk.match(new RegExp(`class="${c}" aria-hidden="true"`, 'g')) ?? []).length).toBe(5);
  });
});
