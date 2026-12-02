// Thanh trạng thái gọn ở đầu bảng Diễn Võ Trường (Đ2): đấu trường · hướng tu · cấp · chiêu · hạt giống · kết quả · thời lượng trận.
import { t } from '@dtl/content';
import type { Scenario } from './scene';

/** Trạng thái trận đang phát (đọc từ sân khấu: `IdleStage.status()`). */
export interface DvLive {
  ended: boolean;
  winner: string;
  /** Giây trận đã phát. */
  time: number;
}

export type DvResult = 'live' | 'win' | 'lose' | 'draw';

export function resultOf(l: DvLive): DvResult {
  if (!l.ended) return 'live';
  return l.winner === 'A' ? 'win' : l.winner === 'B' ? 'lose' : 'draw';
}

/** m:ss (giây làm tròn xuống). */
export function fmtSec(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export interface StatusChip {
  key: string;
  text: string;
}

/** Các ô của thanh trạng thái (đã i18n). */
export function statusChips(s: Scenario, l: DvLive): StatusChip[] {
  const r = resultOf(l);
  return [
    { key: 'arena', text: t(`dienvo.arena.${s.arena}`) },
    { key: 'path', text: t(`dienvo.path.${s.path}`) },
    { key: 'level', text: t('dienvo.run.level', { n: s.level }) },
    { key: 'skill', text: s.skill ? t(`skill.${s.skill}.name`) : t('dienvo.scene.skill_default') },
    { key: 'seed', text: t('dienvo.status.seed', { n: s.seed }) },
    { key: 'result', text: r === 'live' ? t('dienvo.status.live') : r === 'win' ? t('dienvo.status.win') : r === 'lose' ? t('dienvo.status.lose') : t('dienvo.status.draw') },
    { key: 'time', text: fmtSec(l.time) },
  ];
}
