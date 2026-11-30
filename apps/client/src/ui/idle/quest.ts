// Số liệu thuần cho Nhật Khóa / Tuần Khóa (P7-1): nhãn nhiệm vụ, định dạng thời gian còn lại. Server quyết định tiến độ/rương (view.quest).
import type { QuestRow } from '@dtl/shared';
import { I, fmtTime } from './common';

export const questLabel = (r: Pick<QuestRow, 'event' | 'target'>): string => I('quest.ev.' + r.event, { n: r.target });
export const questResets = (endsAt: number, now: number): string => I('quest.resets', { t: fmtTime(Math.max(0, (endsAt - now) / 1000)) });
