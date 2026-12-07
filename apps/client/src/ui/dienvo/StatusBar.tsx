import { useEffect, useState } from 'react';
import { t } from '@dtl/content';
import { FLAGS } from '../../base/flags';
import type { DienVoCtx } from '../../game/dienvo/mount';
import { fmtSec, resultOf, statusChips, type DvLive, type DvResult } from '../../game/dienvo/status';

const live = (ctx: DienVoCtx): DvLive => ctx.live();

const resultText = (r: DvResult): string => (r === 'live' ? t('dienvo.status.live') : r === 'win' ? t('dienvo.status.win') : r === 'lose' ? t('dienvo.status.lose') : t('dienvo.status.draw'));

/**
 * Thanh trạng thái gọn (Đ2): đấu trường · hướng tu · cấp · chiêu · hạt giống · kết quả · thời lượng; dòng dưới là nhãn trận đang phát (`dienvo-run`).
 * `/dienvo?gm=1`: nhãn trận server đẩy + kết quả + thời lượng (không có kịch bản cục bộ). DV2-0a: nằm đầu Thanh tra của mô-đun Trận.
 */
export function StatusBar({ ctx }: { ctx: DienVoCtx }) {
  const [l, setL] = useState<DvLive>(() => live(ctx));
  const [, bump] = useState(0);
  useEffect(() => ctx.scene.onChange(() => bump((n) => n + 1)), [ctx]);
  useEffect(() => {
    const id = window.setInterval(() => setL(live(ctx)), 250);
    return () => window.clearInterval(id);
  }, [ctx]);
  const r = resultOf(l);
  const chips = FLAGS.dienvoGm
    ? [
        { key: 'result', text: resultText(r) },
        { key: 'time', text: fmtSec(l.time) },
      ]
    : statusChips(ctx.scene.running, l);
  return (
    <div className="dv-status" data-testid="dienvo-status">
      <div className="dv-chips">
        {chips.map((c) => (
          <span key={c.key} className="dv-chip" data-k={c.key} data-r={c.key === 'result' ? r : undefined} data-testid={`dienvo-st-${c.key}`}>
            {c.text}
          </span>
        ))}
      </div>
      <p className="dv-run" data-testid="dienvo-run">
        {FLAGS.dienvoGm ? (ctx.stage?.status().label ?? '') : ctx.scene.label()}
      </p>
    </div>
  );
}
