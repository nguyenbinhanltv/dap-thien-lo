import { useEffect, useState } from 'react';
import { realmName } from '@dtl/content';
import { Tabs } from '../u2';
import { type IdleApi, idleApi, useIdleView } from './api';
import { I, fmt } from './common';
import { Harvest } from './Harvest';
import type { HarvestReport } from './model';
import { BuildScreen } from './BuildScreen';
import { ForgeScreen } from './ForgeScreen';
import { BattleHud } from './BattleHud';
import { LinkBanner } from './LinkBanner';
import { PathPicker, isFreshChar } from './PathPicker';
import { StageScreen } from './StageScreen';
import { UpgradeScreen } from './UpgradeScreen';
import { ArenaScreen } from './arena/ArenaScreen';
import './idle.css';

export type IdleTab = 'upgrade' | 'build' | 'forge' | 'stage' | 'arena';
const TABS: IdleTab[] = ['upgrade', 'build', 'forge', 'stage'];

/**
 * Vỏ UI của game idle (`?game=idle`): đầu trang (cảnh giới, Linh Thạch, lực chiến) + tab màn + màn Thu Hoạch khi mở.
 * Dùng giấy Thủy Mặc (token `--u-tm-*`), tái dùng khung tab/nút của kit u2. Dữ liệu qua `IdleApi` (cục bộ trước P4).
 */
export function IdleApp({ api = idleApi(), initialTab = 'upgrade', claim = true }: { api?: IdleApi; initialTab?: IdleTab; claim?: boolean }) {
  const v = useIdleView(api);
  const [tab, setTab] = useState<IdleTab>(initialTab);
  const [report, setReport] = useState<HarvestReport | null>(null);
  useEffect(() => {
    if (claim) void Promise.resolve(api.claimHarvest()).then(setReport);
  }, [api, claim]);
  /** Ải cần mở sẵn khi sang tab Thí Luyện (nút "Đến Ải Chủ" ở màn Nâng cấp). */
  const [focusStage, setFocusStage] = useState<string | undefined>();
  const [picked, setPicked] = useState(false);
  // `?path=` trong URL = đã chọn sẵn (trang xem/công cụ chụp): không hiện màn chọn.
  const choosing = !picked && !!api.setPath && !v.pathLocked && isFreshChar(v) && !new URLSearchParams(location.search).has('path');
  const lc = v.lc.lc;
  return (
    <div className="idle-ui idle-shell" data-testid="idle-shell">
      <LinkBanner api={api} />
      <header className="idle-head">
        <div>
          <b className="idle-title">{realmName(v.level)}</b>
          <span className="idle-dim"> · {I('up.level', { n: v.level })}</span>
        </div>
        <div className="idle-head-res">
          <span title={I('hdr.stone')}>
            {I('hdr.stone')} <b>{fmt(v.linhThach)}</b>
          </span>
          <span title={I('hdr.lc')}>
            {I('hdr.lc')} <b data-testid="idle-lc">{fmt(lc)}</b>
          </span>
        </div>
      </header>
      <Tabs label={I('nav')} value={tab} onChange={(id) => setTab(id as IdleTab)} tabs={(api.arena ? [...TABS, 'arena' as const] : TABS).map((id) => ({ id, label: I('tab.' + id) }))} />
      <div className="idle-body">{tab === 'upgrade' && <UpgradeScreen api={api} goStage={(id) => { setFocusStage(id); setTab('stage'); }} />}
        {tab === 'build' && <BuildScreen api={api} />}
        {tab === 'forge' && <ForgeScreen api={api} />}
        {tab === 'stage' && <StageScreen api={api} focusStage={focusStage} />}
        {tab === 'arena' && api.arena && <ArenaScreen api={api.arena} />}</div>
      {choosing && <PathPicker api={api} current={v.path} onDone={() => setPicked(true)} />}
      <BattleHud api={api} />
      {report && <Harvest report={report} onClose={() => {
        setReport(null);
        api.ackHarvest?.();
      }} />}
    </div>
  );
}
