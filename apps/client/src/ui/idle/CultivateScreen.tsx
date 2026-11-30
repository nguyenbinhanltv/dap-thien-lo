import { useMemo, useState } from 'react';
import { IDLE_GEAR_SLOTS, IDLE_SPECIAL_PATH, IDLE_SPECIAL_UNLOCK_LEVEL, specialPathReady, type IdleErr, type IdleMeridian } from '@dtl/shared';
import { realmName, t } from '@dtl/content';
import { BrushBar, BrushButton, InkRing, PaperCard, TmIcon, type TmIconName } from '../u2/tm';
import { type IdleApi, useIdleView } from './api';
import { ItemCard } from './BuildScreen';
import { I, bossName, fmt, signed, slotName, term } from './common';
import { type KmMode, KM_STAT, buyKm, groupStats, kmGreedy, kmPreview, kmRows } from './cultivate';
import { GATES, IDLE_DATA } from './model';
import { PathLine } from './PathPicker';
import { TacticsPanel } from './TacticsPanel';
import { CompanionPanel } from './CompanionPanel';
import { statRows } from './UpgradeScreen';
import './cultivate.css';

export type CultivateTab = 'stat' | 'km' | 'gear' | 'tactic' | 'path' | 'comp';
const TABS: CultivateTab[] = ['stat', 'km', 'gear', 'tactic', 'path', 'comp'];
const KM_ICON: Record<keyof IdleMeridian, TmIconName> = { cong: 'sword', thu: 'seal', menh: 'user' };
const MODES: KmMode[] = [1, 10, 'max'];

/**
 * Trang Tu Luyện (U4, theo đề xuất UI/UX 30/11 §4.1): thẻ Cảnh giới (Tu Vi, Đột Phá) + năm tab con — Chỉ Số (3 nhóm gấp được), Kinh Mạch
 * (×1/×10/Tối Đa, xem trước → sau + Δ lực chiến, Nâng Tối Đa gộp ba tuyến), Trang Bị (8 ô), Pháp Lệnh (chip, ▲▼), Hướng Tu.
 * Số liệu thuần ở `cultivate.ts`; mỗi cấp nâng vẫn là một lệnh `api.km` (server kiểm lại, trừ Linh Thạch).
 */
export function CultivateScreen({ api, goStage, initial = 'km' }: { api: IdleApi; goStage: (stageId?: string) => void; initial?: CultivateTab }) {
  const v = useIdleView(api);
  const [tab, setTab] = useState<CultivateTab>(initial);
  const [mode, setMode] = useState<KmMode>(1);
  const [err, setErr] = useState<IdleErr | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const gate = GATES.get(v.level);
  const gated = !!gate && !v.bossDone.includes(gate);
  const rows = useMemo(() => kmRows(v, mode), [v, mode]);
  const previews = useMemo(() => (tab === 'km' ? rows.map((r) => kmPreview(v, r.line, r.plan.n)) : []), [tab, rows, v]);
  const greedy = useMemo(() => kmGreedy(v), [v]);
  const groups = useMemo(() => groupStats(statRows(v)), [v]);

  const done = (r: { done: number; err: IdleErr | null }) => {
    setErr(r.err);
    setNote(r.done > 0 ? I('cult.bought', { n: r.done }) : null);
    setBusy(false);
  };
  const buyLine = (line: keyof IdleMeridian, n: number) => {
    if (busy || n <= 0) return;
    setBusy(true);
    void buyKm(api, line, n).then(done);
  };
  const buyAll = () => {
    if (busy || greedy.total <= 0) return;
    setBusy(true);
    void (async () => {
      let total = 0;
      let e: IdleErr | null = null;
      for (const k of ['cong', 'thu', 'menh'] as const) {
        if (greedy.counts[k] <= 0) continue;
        const r = await buyKm(api, k, greedy.counts[k]);
        total += r.done;
        if (r.err) {
          e = r.err;
          break;
        }
      }
      done({ done: total, err: e });
    })();
  };

  return (
    <div className="idle-screen cu" data-testid="idle-upgrade">
      <section className="cu-realm">
        <div className="cu-realm-h">
          <b data-testid="idle-realm">{realmName(v.level)}</b>
          <span className="idle-dim">{I('up.level', { n: v.level })}</span>
        </div>
        {v.tuViNeed > 0 ? (
          <BrushBar value={v.tuVi} max={v.tuViNeed} label={I('res.tuvi')} tone="gold" text={`${I('res.tuvi')} ${fmt(v.tuVi)} / ${fmt(v.tuViNeed)}`} />
        ) : (
          <p className="idle-note">{I('up.maxed')}</p>
        )}
        {gated && gate && (
          <p className="idle-note cu-gate" data-testid="idle-gated">
            <span>{I('up.gated', { boss: bossName(gate) })}</span>
            <BrushButton variant="gold" size="s" icon="sword" onClick={() => goStage(IDLE_DATA.bosses.find((b) => b.id === gate)?.stage)}>
              {I('up.gotoboss')}
            </BrushButton>
          </p>
        )}
      </section>

      <div className="cu-tabs" role="tablist" aria-label={term('cultivate')}>
        {TABS.filter((id) => id !== 'comp' || (api.compSet && v.companion)).map((id) => (
          <BrushButton key={id} variant="text" size="s" selected={tab === id} dot={id === 'comp' && !!v.badges?.companion} dotLabel={I('dot.label')} onClick={() => setTab(id)} data-testid={'idle-cult-' + id}>
            {id === 'stat' ? I('cult.tab.stat') : id === 'km' ? term('meridian') : id === 'gear' ? I('tab.build') : id === 'tactic' ? term('tactic') : id === 'comp' ? I('cult.tab.comp') : I('cult.tab.path')}
          </BrushButton>
        ))}
      </div>

      {tab === 'stat' && (
        <section className="cu-stat" data-testid="idle-stats">
          <div className="cu-stat-top">
            <InkRing size={56} tone="gold">
              <span className="cu-lc">{fmt(v.lc.lc)}</span>
            </InkRing>
            <span>
              <b>{I('hdr.lc')}</b>
              <small className="idle-dim">
                {I('stat.dps')} {fmt(v.lc.dps)} · {I('stat.ehp')} {fmt(v.lc.ehp)}
              </small>
            </span>
          </div>
          {groups.map((g) => (
            <details key={g.id} open className="cu-grp">
              <summary>{I('cult.grp.' + g.id)}</summary>
              <div className="cu-grid">
                {g.rows.map(([k, val]) => (
                  <div className="idle-row" key={k}>
                    <span>{I('stat.' + k)}</span>
                    <b>{val}</b>
                  </div>
                ))}
              </div>
            </details>
          ))}
        </section>
      )}

      {tab === 'km' && (
        <section className="cu-km" data-testid="idle-km">
          <div className="cu-km-h">
            <small className="idle-dim">{I('up.km.hint', { cap: rows[0]?.cap ?? 0 })}</small>
            <span className="cu-mode" role="group" aria-label={I('cult.mode')}>
              {MODES.map((m) => (
                <BrushButton key={String(m)} variant="text" size="s" selected={mode === m} onClick={() => setMode(m)}>
                  {m === 'max' ? I('cult.max') : `×${m}`}
                </BrushButton>
              ))}
            </span>
          </div>
          {rows.map((r, i) => {
            const pv = previews[i];
            return (
              <div className="cu-row" key={r.line} data-testid={'idle-km-' + r.line}>
                <InkRing size={44}>
                  <TmIcon name={KM_ICON[r.line]} size={20} />
                </InkRing>
                <div className="cu-row-b">
                  <b>
                    {I('km.' + r.line)} <span className="idle-dim">{r.lv} / {r.cap}</span>
                  </b>
                  <small className="idle-dim">{I('km.' + r.line + '.fx')}</small>
                  {pv && (
                    <small className="cu-delta">
                      {I('stat.' + KM_STAT[r.line])} {fmt(pv.before)} → <b>{fmt(pv.after)}</b> · {I('hdr.lc')} {signed(Math.round(pv.dLc))}
                    </small>
                  )}
                </div>
                <BrushButton
                  variant={r.plan.n > 0 ? 'gold' : 'ink'}
                  size="s"
                  disabled={busy}
                  locked={r.full || r.plan.n <= 0}
                  title={r.full ? I('km.cap') : r.plan.n <= 0 ? I('err.linh_thach') : undefined}
                  dot={r.plan.n > 0}
                  dotLabel={I('dot.label')}
                  onClick={() => buyLine(r.line, r.plan.n)}
                >
                  {r.full ? I('km.cap') : r.plan.n > 0 ? I('cult.buy.n', { n: r.plan.n, cost: fmt(r.plan.cost) }) : I('cult.buy.none')}
                </BrushButton>
              </div>
            );
          })}
          {note && (
            <p className="idle-note" role="status" data-testid="idle-km-note">
              {note}
            </p>
          )}
          <div className="cu-km-act">
            <BrushButton variant="gold" size="l" icon="up" disabled={busy} locked={greedy.total <= 0} title={greedy.total <= 0 ? I('err.linh_thach') : undefined} onClick={buyAll} data-testid="idle-km-max">
              {greedy.total > 0 ? I('cult.buymax.n', { n: greedy.total, cost: fmt(greedy.cost) }) : I('cult.buymax')}
            </BrushButton>
          </div>
        </section>
      )}

      {tab === 'gear' && (
        <section className="cu-gear" data-testid="idle-build">
          <div className="cu-gear-h">
            <b>{I('build.gear')}</b>
            <small className="idle-dim">
              {I('hdr.lc')} {fmt(v.lc.lc)}
            </small>
          </div>
          <div className="cu-gear-grid">
            {IDLE_GEAR_SLOTS.map((k) => {
              const it = v.items[k];
              return (
                <PaperCard key={k} locked={!it} data-testid={'idle-slot-' + k}>
                  {it ? <ItemCard slot={k} it={it} level={v.level} /> : <small className="idle-dim">{slotName(k)}: {I('build.empty')}</small>}
                </PaperCard>
              );
            })}
          </div>
          <p className="idle-note">{I('build.hint')}</p>
        </section>
      )}

      {tab === 'tactic' && <TacticsPanel api={api} />}
      {tab === 'comp' && <CompanionPanel api={api} />}

      {tab === 'path' && (
        <section className="cu-path">
          <PathLine path={v.path} />
          <p className="idle-note">{v.pathLocked ? I('cult.path.locked') : I('cult.path.free')}</p>
          {v.path !== IDLE_SPECIAL_PATH && <SpecialPathCard api={api} level={v.level} path={v.path} />}
        </section>
      )}

      {err && (
        <p className="idle-note idle-warn" role="alert">
          {I('err.' + err)}
        </p>
      )}
    </div>
  );
}

/** Thẻ hướng tu đặc biệt (Tuyệt Thức Kiếm Tu, Lâm Thồn): khóa tới cấp 30, nhận một lần qua `idle.path` (server kiểm cấp). */
function SpecialPathCard({ api, level, path }: { api: IdleApi; level: number; path: string }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(false);
  const ready = specialPathReady({ level, path });
  const take = async () => {
    if (busy || !api.setPath || !ready) return;
    setBusy(true);
    const r = await Promise.resolve(api.setPath(IDLE_SPECIAL_PATH));
    setBusy(false);
    setErr(!r.ok);
  };
  return (
    <PaperCard locked={!ready} data-testid="idle-special-path">
      <h4>{I('cult.special.title')}</h4>
      <p>
        <b>{t('path.' + IDLE_SPECIAL_PATH + '.name')}</b>
      </p>
      <small className="idle-dim">{t('path.' + IDLE_SPECIAL_PATH + '.desc')}</small>
      <p className="idle-note">{ready ? I('cult.special.ready') : I('cult.special.locked', { level: IDLE_SPECIAL_UNLOCK_LEVEL })}</p>
      <BrushButton disabled={!ready || busy || !api.setPath} onClick={() => void take()} data-testid="idle-special-take">
        {I('cult.special.take')}
      </BrushButton>
      {err && <small className="idle-dim">{I('cult.special.err')}</small>}
    </PaperCard>
  );
}
