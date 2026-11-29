import { useMemo, useState } from 'react';
import { kmCap, kmCost, type IdleErr, type IdleMeridian, type IdleViewState } from '@dtl/shared';
import { realmName } from '@dtl/content';
import { Button } from '../u2/win';
import { type IdleApi, useIdleView } from './api';
import { I, Row, Sec, bossName, fmt, pct } from './common';
import { GATES, IDLE_DATA, buildOfState } from './model';
import { PathLine } from './PathPicker';

const KM_LINES: (keyof IdleMeridian)[] = ['cong', 'thu', 'menh'];

export function statRows(v: IdleViewState): [string, string][] {
  const b = buildOfState(v).stats;
  return [
    ['hp', fmt(b.hp)],
    ['mp', fmt(b.mp)],
    ['atk', fmt(b.atk)],
    ['def', fmt(b.def)],
    ['crit', pct(b.critChance)],
    ['critmul', '×' + b.critMul.toFixed(2).replace('.', ',')],
    ['cdr', pct(b.cdr)],
    ['lifesteal', pct(b.lifesteal)],
    ['dps', fmt(v.lc.dps)],
    ['ehp', fmt(v.lc.ehp)],
  ];
}

/** Màn Nâng cấp: cảnh giới + Tu Vi, Kinh Mạch (bể hút Linh Thạch), bảng chỉ số và lực chiến. */
export function UpgradeScreen({ api, goStage }: { api: IdleApi; goStage: (stageId?: string) => void }) {
  const v = useIdleView(api);
  const [err, setErr] = useState<IdleErr | null>(null);
  const cap = kmCap(v);
  const gate = GATES.get(v.level);
  const gated = !!gate && !v.bossDone.includes(gate);
  const stats = useMemo(() => statRows(v), [v]);
  return (
    <div className="idle-screen" data-testid="idle-upgrade">
      <Sec title={I('up.realm')}>
        <div className="idle-realm">
          <b className="idle-realm-name">{realmName(v.level)}</b>
          <span>{I('up.level', { n: v.level })}</span>
        </div>
        {v.tuViNeed > 0 ? (
          <div className="idle-bar" role="progressbar" aria-label={I('res.tuvi')} aria-valuemin={0} aria-valuemax={v.tuViNeed} aria-valuenow={Math.floor(v.tuVi)}>
            <i style={{ width: `${Math.min(100, (v.tuVi / v.tuViNeed) * 100)}%` }} />
            <span>
              {I('res.tuvi')} {fmt(v.tuVi)} / {fmt(v.tuViNeed)}
            </span>
          </div>
        ) : (
          <p className="idle-note">{I('up.maxed')}</p>
        )}
        {gated && gate && (
          <p className="idle-note idle-warn" data-testid="idle-gated">
            {I('up.gated', { boss: bossName(gate) })}{' '}
            <Button size="s" onClick={() => goStage(IDLE_DATA.bosses.find((b) => b.id === gate)?.stage)}>
              {I('up.gotoboss')}
            </Button>
          </p>
        )}
      </Sec>
      <Sec title={I('up.km')} aside={<small>{I('up.km.hint', { cap })}</small>}>
        {KM_LINES.map((k) => {
          const lv = v.km[k];
          const full = lv >= cap;
          const cost = kmCost(lv);
          return (
            <div className="idle-km" key={k} data-testid={'idle-km-' + k}>
              <div>
                <b>{I('km.' + k)}</b>{' '}
                <span className="idle-dim">
                  {lv} / {cap}
                </span>
                <div className="idle-dim">{I('km.' + k + '.fx')}</div>
              </div>
              <Button
                size="s"
                variant="primary"
                disabled={full || v.linhThach < cost}
                onClick={() => {
                  void Promise.resolve(api.km(k)).then((r) => setErr(r.ok ? null : r.err));
                }}
              >
                {full ? I('km.cap') : I('km.buy', { cost: fmt(cost) })}
              </Button>
            </div>
          );
        })}
        {err && (
          <p className="idle-note idle-warn" role="alert">
            {I('err.' + err)}
          </p>
        )}
      </Sec>
      <PathLine path={v.path} />
      <Sec title={I('up.stats')} aside={<small>{I('hdr.lc')} {fmt(v.lc.lc)}</small>}>
        <div className="idle-grid2">
          {stats.map(([k, val]) => (
            <Row key={k} label={I('stat.' + k)}>
              {val}
            </Row>
          ))}
        </div>
      </Sec>
    </div>
  );
}
