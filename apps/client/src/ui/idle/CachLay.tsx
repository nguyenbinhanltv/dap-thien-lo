import { BrushButton } from '../u2/tm';
import { I, stageName, term } from './common';
import type { Source } from './challenge';

export interface HowLine {
  key: string;
  text: string;
  /** Đi tới nguồn (chỉ khi nguồn dùng được ngay). */
  go?: () => void;
}

/** Từ các nguồn (`challenge.ts`) dựng tối đa `max` dòng "Cày <Ải>"; nguồn khóa không có nút Đi. */
export function howLines(src: readonly Source[], onGo: (stageId: string) => void, max = 3): HowLine[] {
  return src.slice(0, max).map((s) => ({
    key: s.stage.id,
    text: s.chance ? I('how.stage.at', { stage: stageName(s.stage.id), pct: Math.max(1, Math.round(s.chance * 100)) }) : I('how.stage', { stage: stageName(s.stage.id) }),
    go: s.open ? () => onGo(s.stage.id) : undefined,
  }));
}

/**
 * "Cách Lấy" (U6, ô "3 cách lấy" của đề xuất UI/UX): panel nhỏ liệt kê nơi kiếm thứ đang thiếu, mỗi dòng một nút Đi.
 * Dùng chung: Luyện Bảo khi thiếu Khoáng, nút ＋ tiền tệ, trang Thiên Thử.
 */
export function CachLay({ lines }: { lines: readonly HowLine[] }) {
  return (
    <aside className="how tm-weighty" data-testid="idle-how">
      <b>{term('howToGet')}</b>
      {lines.length === 0 ? (
        <small className="idle-dim">{I('how.none')}</small>
      ) : (
        <ol>
          {lines.map((l) => (
            <li key={l.key}>
              <span>{l.text}</span>
              {l.go ? (
                <BrushButton variant="text" size="s" onClick={l.go}>
                  {I('how.go')}
                </BrushButton>
              ) : (
                <small className="idle-dim">{I('stage.locked')}</small>
              )}
            </li>
          ))}
        </ol>
      )}
    </aside>
  );
}
