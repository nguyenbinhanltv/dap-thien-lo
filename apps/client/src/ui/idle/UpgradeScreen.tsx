import { useState } from 'react';
import { realmName } from '@dtl/content';
import { Button } from '../u2/win';
import { type IdleApi, levelInfo, useIdleSave } from './api';
import { I, Row, Sec, bossName, fmt, pct } from './common';
import { MERIDIAN_KEYS, buildOf, meridianCap, meridianCost } from './model';

export function buildStats(api: IdleApi): [string, string][] {
  const b = buildOf(api.get()).stats;
  const p = api.power();
  return [
    ['hp', fmt(b.hp)],
    ['mp', fmt(b.mp)],
    ['atk', fmt(b.atk)],
    ['def', fmt(b.def)],
    ['crit', pct(b.critChance)],
    ['critmul', '×' + b.critMul.toFixed(2).replace('.', ',')],
    ['cdr', pct(b.cdr)],
    ['lifesteal', pct(b.lifesteal)],
    ['dps', fmt(p.dps)],
    ['ehp', fmt(p.ehp)],
  ];
}

/** Màn Nâng cấp: cảnh giới + Tu Vi, Kinh Mạch (bể hút Linh Thạch), bảng chỉ số và lực chiến. */
export function UpgradeScreen({ api, goStage }: { api: IdleApi; goStage: () => void }) {
  const s = useIdleSave(api);
  const [err, setErr] = useState<string | null>(null);
  const li = levelInfo(s);
  const cap = meridianCap(s.level);
  const power = api.power();
  const stats = buildStats(api);
  return (
    <div className="idle-screen" data-testid="idle-upgrade">
      <Sec title={I('up.realm')}>
        <div className="idle-realm">
          <b className="idle-realm-name">{realmName(s.level)}</b>
          <span>{I('up.level', { n: s.level })}</span>
        </div>
        {li.need > 0 ? (
          <div className="idle-bar" role="progressbar" aria-label={I('res.tuvi')} aria-valuemin={0} aria-valuemax={li.need} aria-valuenow={Math.floor(s.tuVi)}>
            <i style={{ width: `${Math.min(100, (s.tuVi / li.need) * 100)}%` }} />
            <span>
              {I('res.tuvi')} {fmt(s.tuVi)} / {fmt(li.need)}
            </span>
          </div>
        ) : (
          <p className="idle-note">{I('up.maxed')}</p>
        )}
        {li.gated && li.gate && (
          <p className="idle-note idle-warn" data-testid="idle-gated">
            {I('up.gated', { boss: bossName(li.gate) })}{' '}
            <Button size="s" onClick={goStage}>
              {I('up.gotoboss')}
            </Button>
          </p>
        )}
      </Sec>
      <Sec title={I('up.km')} aside={<small>{I('up.km.hint', { cap })}</small>}>
        {MERIDIAN_KEYS.map((k) => {
          const lv = s.meridian[k];
          const full = lv >= cap;
          const cost = meridianCost(lv);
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
                disabled={full || s.linhThach < cost}
                onClick={() => {
                  const r = api.buyMeridian(k);
                  setErr(r.ok ? null : r.error);
                }}
              >
                {full ? I('km.cap') : I('km.buy', { cost: fmt(cost) })}
              </Button>
            </div>
          );
        })}
        {err && (
          <p className="idle-note idle-warn" role="alert">
            {I(err.replace(/^idle\./, ''))}
          </p>
        )}
      </Sec>
      <Sec title={I('up.stats')} aside={<small>{I('hdr.lc')} {fmt(power.lc)}</small>}>
        <div className="idle-grid2">
          {stats.map(([k, v]) => (
            <Row key={k} label={I('stat.' + k)}>
              {v}
            </Row>
          ))}
        </div>
      </Sec>
    </div>
  );
}
