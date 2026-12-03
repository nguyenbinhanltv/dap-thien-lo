import { useMemo, useState } from 'react';
import { IDLE_GEAR_SLOTS, IDLE_SPECIAL_PATH, IDLE_SPECIAL_UNLOCK_LEVEL, specialPathReady, type IdleErr, type IdleMeridian } from '@dtl/shared';
import { realmName, t } from '@dtl/content';
import { BrushBar, BrushButton, InkRing, PaperCard, TmIcon, type TmIconName } from '../u2/tm';
import { type IdleApi, useIdleView } from './api';
import { ItemCard } from './BuildScreen';
import { I, bossName, fmt, signed, slotName, term } from './common';
import { type KmMode, KM_STAT, buyKm, groupStats, kmGreedy, kmPreview, kmRows } from './cultivate';
import { GATES, IDLE_DATA } from './model';
import { PathLine } from './PathLine';
import { TacticsPanel } from './TacticsPanel';
import { TmArt, pathArtId, realmBadgeId } from './TmArt';
import { CompanionPanel } from './CompanionPanel';
import { statRows } from './UpgradeScreen';
import { realmPath } from './realmPath';
import './cultivate.css';
import { StickyFoot } from './StickyFoot';
import { EmptyArt } from './ScreenArt';

export type CultivateTab = 'stat' | 'km' | 'gear' | 'tactic' | 'path' | 'comp';
const TABS: CultivateTab[] = ['stat', 'km', 'gear', 'tactic', 'path', 'comp'];
const KM_ICON: Record<keyof IdleMeridian, TmIconName> = { cong: 'sword', thu: 'seal', menh: 'user' };
const MODES: KmMode[] = [1, 10, 'max'];
/** Icon mực đầu dòng ở sổ chỉ số (concept ns02); khóa không có thì chỉ chữ. */
const STAT_ICON: Partial<Record<string, TmIconName>> = { hp: 'stat_hp', mp: 'stat_mp', atk: 'stat_atk', def: 'stat_def', crit: 'stat_crit', critmul: 'stat_critmul', cdr: 'stat_cdr', lifesteal: 'stat_lifesteal', dps: 'stat_dps', ehp: 'stat_ehp' };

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
        <div className="cu-realm-main">
          <div className="cu-realm-h">
            <span className="cu-realm-id">
              {/* huy hiệu đại cảnh giới (tranh Thủy Mặc, atlas `tm`) */}
              <TmArt id={realmBadgeId(v.level)} size={44} fallback="tu" />
              <b className="cu-swash" data-testid="idle-realm">
                {realmName(v.level)}
              </b>
            </span>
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
        </div>
        <RealmTrail level={v.level} />
      </section>

      <div className="cu-tabs" role="tablist" aria-label={term('cultivate')}>
        {TABS.filter((id) => id !== 'comp' || (api.compSet && v.companion)).map((id) => (
          <BrushButton key={id} variant="text" size="s" selected={tab === id} dot={id === 'comp' && !!v.badges?.companion} dotLabel={I('dot.label')} onClick={() => setTab(id)} data-testid={'idle-cult-' + id}>
            {id === 'stat' ? I('cult.tab.stat') : id === 'km' ? term('meridian') : id === 'gear' ? I('tab.build') : id === 'tactic' ? term('tactic') : id === 'comp' ? I('cult.tab.comp') : I('cult.tab.path')}
          </BrushButton>
        ))}
      </div>

      {tab === 'stat' && (
        <section className="cu-stat tm-mist-rise" data-testid="idle-stats">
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
                  <div className="idle-row cu-note" key={k}>
                    <span>
                      {STAT_ICON[k] && <TmIcon name={STAT_ICON[k]} size={16} />}
                      {I('stat.' + k)}
                    </span>
                    <b>{val}</b>
                  </div>
                ))}
              </div>
            </details>
          ))}
        </section>
      )}

      {tab === 'km' && (
        <section className="cu-km tm-mist-rise" data-testid="idle-km">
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
                <TmArt id={'km_' + r.line} size={44} fallback={KM_ICON[r.line]} />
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
          <StickyFoot as="div" className="cu-km-act tm-weighty">
            <BrushButton variant="gold" size="l" icon="up" disabled={busy} locked={greedy.total <= 0} title={greedy.total <= 0 ? I('err.linh_thach') : undefined} onClick={buyAll} data-testid="idle-km-max">
              {greedy.total > 0 ? I('cult.buymax.n', { n: greedy.total, cost: fmt(greedy.cost) }) : I('cult.buymax')}
            </BrushButton>
          </StickyFoot>
        </section>
      )}

      {tab === 'gear' && (
        <section className="cu-gear tm-mist-rise" data-testid="idle-build">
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
          <EmptyArt kind="gear">{I('build.hint')}</EmptyArt>
        </section>
      )}

      {tab === 'tactic' && (
        <div className="tm-mist-rise">
          <TacticsPanel api={api} />
        </div>
      )}
      {tab === 'comp' && (
        <div className="tm-mist-rise">
          <CompanionPanel api={api} />
        </div>
      )}

      {tab === 'path' && (
        <section className="cu-path tm-mist-rise">
          <PathLine path={v.path} />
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

/**
 * "Đạo lộ" (concept ns02): đường mòn mực uốn khúc leo núi, mỗi đại cảnh giới một mốc (đã qua = chấm mực, hiện tại = chấm kim có quầng,
 * chưa tới = vòng rỗng), lầu nhỏ trên đỉnh. Trang trí thuần, rê chuột lên mốc thấy tên cảnh giới.
 */
function RealmTrail({ level }: { level: number }) {
  const { nodes, d } = useMemo(() => realmPath(level, 240, 120), [level]);
  const top = nodes[nodes.length - 1];
  return (
    <svg className="cu-trail" viewBox="0 0 240 120" aria-hidden="true" data-testid="idle-realm-trail">
      <path className="cu-trail-far" d="M0 120V76Q26 58 48 68T96 46T142 40T188 12T216 6T240 22V120Z" />
      <path className="cu-trail-near" d="M0 120V104Q36 82 78 94T146 78T204 66T240 74V120Z" />
      <path className="cu-trail-way" d={d} />
      <path className="cu-trail-line" d={d} />
      {top && <path className="cu-trail-pav" d={`M${top.x - 11} ${top.y - 9}Q${top.x} ${top.y - 15} ${top.x + 11} ${top.y - 9}ZM${top.x - 5} ${top.y - 9}h10v4h-10zM${top.x - 7} ${top.y - 15}Q${top.x} ${top.y - 20} ${top.x + 7} ${top.y - 15}Z`} />}
      {nodes.map((n) => (
        <g key={n.major} className={'cu-trail-n ' + n.state}>
          <title>{realmName(n.level)}</title>
          {n.state === 'now' && <circle className="cu-trail-halo" cx={n.x} cy={n.y} r={11} />}
          <circle cx={n.x} cy={n.y} r={n.state === 'now' ? 6 : 4} />
        </g>
      ))}
    </svg>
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
      <h4 className="cu-special-h">
        <TmArt id={pathArtId(IDLE_SPECIAL_PATH)} size={36} fallback="sword" />
        {I('cult.special.title')}
      </h4>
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
