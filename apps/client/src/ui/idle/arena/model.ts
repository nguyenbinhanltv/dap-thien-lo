// Phần thuần (không DOM) của màn Luận Đạo Đài: đếm ngược, tóm tắt thưởng, dựng thanh máu từ nhật ký một lượt (client chỉ phát lại sự kiện server gửi).
import { TICKS_PER_SEC, type PvpReward, type PvpRound } from '@dtl/shared';

export const DAY_MS = 86_400_000;

export const daysLeft = (endsAt: number, now: number): number => Math.max(0, Math.ceil((endsAt - now) / DAY_MS));
export const minutesLeft = (until: number, now: number): number => Math.max(0, Math.ceil((until - now) / 60_000));

/** Các phần thưởng khác 0, theo thứ tự hiển thị: [khóa i18n, số lượng]. */
export function rewardParts(r: PvpReward): [key: 'dao_bai' | 'stone' | 'ore', n: number][] {
  const out: [key: 'dao_bai' | 'stone' | 'ore', n: number][] = [];
  if (r.daoBai) out.push(['dao_bai', r.daoBai]);
  if (r.linhThach) out.push(['stone', r.linhThach]);
  if (r.ores) out.push(['ore', r.ores]);
  return out;
}

/** Thanh máu hai phe (0..1) tại `tick`, dựng lại từ `hit/heal/death` của lượt. Team 0 = phe A của lượt. */
export function roundHp(round: PvpRound, tick: number): { a: number; b: number } {
  const hp = new Map<number, number>();
  let max = [0, 0];
  for (const e of round.entities) {
    hp.set(e.idx, e.hpMax);
    max[e.team] = (max[e.team] ?? 0) + e.hpMax;
  }
  const team = new Map(round.entities.map((e) => [e.idx, e.team] as const));
  const cap = new Map(round.entities.map((e) => [e.idx, e.hpMax] as const));
  for (const ev of round.events) {
    if (ev.t > tick) break;
    if (ev.e === 'hit' && ev.b !== undefined) hp.set(ev.b, Math.max(0, (hp.get(ev.b) ?? 0) - (ev.v ?? 0)));
    else if (ev.e === 'heal' && ev.a !== undefined) hp.set(ev.a, Math.min(cap.get(ev.a) ?? 0, (hp.get(ev.a) ?? 0) + (ev.v ?? 0)));
    else if (ev.e === 'death' && ev.b !== undefined) hp.set(ev.b, 0);
  }
  const sum = [0, 0];
  for (const [idx, v] of hp) sum[team.get(idx) ?? 1] = (sum[team.get(idx) ?? 1] ?? 0) + v;
  max = max.map((m) => (m > 0 ? m : 1));
  return { a: (sum[0] ?? 0) / (max[0] as number), b: (sum[1] ?? 0) / (max[1] as number) };
}

export const roundTicks = (round: PvpRound): number => Math.max(1, Math.round(round.seconds * TICKS_PER_SEC));
