import { Button } from '../u2/win';
import type { HarvestReport } from './model';
import { I, Row, bpName, fmt, fmtTime, oreName, stageName } from './common';

/** Màn Thu Hoạch offline: hiện khi mở game sau ≥ 1 phút. */
export function Harvest({ report, onClose }: { report: HarvestReport; onClose: () => void }) {
  const empty = report.runs === 0 || (report.tuVi === 0 && report.linhThach === 0);
  return (
    <div className="idle-modal" role="dialog" aria-modal="true" aria-label={I('harvest.title')} data-testid="idle-harvest">
      <div className="idle-modal-card">
        <h3>{I('harvest.title')}</h3>
        <p className="idle-dim">{I('harvest.sub', { time: fmtTime(report.seconds), runs: report.runs, stage: stageName(report.stage), tier: report.tier })}</p>
        {report.capped && <p className="idle-note">{I('harvest.capped', { cap: fmtTime(8 * 3600) })}</p>}
        {report.fellBack && <p className="idle-note idle-warn">{I('harvest.fellback', { tier: report.tier })}</p>}
        {empty ? (
          <p className="idle-note">{I('harvest.none')}</p>
        ) : (
          <div className="idle-grid2">
            <Row label={I('res.tuvi')}>{fmt(report.tuVi)}</Row>
            <Row label={I('hdr.stone')}>{fmt(report.linhThach)}</Row>
            {Object.entries(report.ores).map(([k, v]) => (
              <Row key={k} label={oreName(k)}>
                {fmt(v)}
              </Row>
            ))}
            {Object.entries(report.shards).map(([k, v]) => (
              <Row key={k} label={bpName(k)}>
                {fmt(v)}
              </Row>
            ))}
          </div>
        )}
        {report.levelsGained > 0 && <p className="idle-note idle-up">{I('harvest.levels', { n: report.levelsGained })}</p>}
        <div className="idle-actions">
          {/* hộp thoại modal: tiêu điểm vào nút nhận ngay khi hiện (Enter/Space nhận được luôn) */}
          <Button autoFocus onClick={onClose}>
            {I('harvest.claim')}
          </Button>
        </div>
      </div>
    </div>
  );
}
