import { useEffect, useState } from 'react';
import { realmName } from '@dtl/content';
import { Tabs } from '../u2';
import { type IdleApi, idleApi, useIdleSave } from './api';
import { I, fmt } from './common';
import { Harvest } from './Harvest';
import type { HarvestReport } from './model';
import { UpgradeScreen } from './UpgradeScreen';
import './idle.css';

export type IdleTab = 'upgrade' | 'build' | 'forge' | 'stage';
const TABS: IdleTab[] = ['upgrade'];

/**
 * Vỏ UI của game idle (`?game=idle`): đầu trang (cảnh giới, Linh Thạch, lực chiến) + tab màn + màn Thu Hoạch khi mở.
 * Dùng giấy Thủy Mặc (token `--u-tm-*`), tái dùng khung tab/nút của kit u2. Dữ liệu qua `IdleApi` (cục bộ trước P4).
 */
export function IdleApp({ api = idleApi(), initialTab = 'upgrade', claim = true }: { api?: IdleApi; initialTab?: IdleTab; claim?: boolean }) {
  const s = useIdleSave(api);
  const [tab, setTab] = useState<IdleTab>(initialTab);
  const [report, setReport] = useState<HarvestReport | null>(null);
  useEffect(() => {
    if (claim) setReport(api.claimHarvest());
  }, [api, claim]);
  const lc = api.power().lc;
  return (
    <div className="idle-ui idle-shell" data-testid="idle-shell">
      <header className="idle-head">
        <div>
          <b className="idle-title">{realmName(s.level)}</b>
          <span className="idle-dim"> · {I('up.level', { n: s.level })}</span>
        </div>
        <div className="idle-head-res">
          <span title={I('hdr.stone')}>
            {I('hdr.stone')} <b>{fmt(s.linhThach)}</b>
          </span>
          <span title={I('hdr.lc')}>
            {I('hdr.lc')} <b data-testid="idle-lc">{fmt(lc)}</b>
          </span>
        </div>
      </header>
      <Tabs label={I('nav')} value={tab} onChange={(id) => setTab(id as IdleTab)} tabs={TABS.map((id) => ({ id, label: I('tab.' + id) }))} />
      <div className="idle-body">{tab === 'upgrade' && <UpgradeScreen api={api} goStage={() => setTab('stage')} />}</div>
      {report && <Harvest report={report} onClose={() => setReport(null)} />}
    </div>
  );
}
