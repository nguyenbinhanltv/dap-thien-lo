import { useState } from 'react';
import { canEnter, rewardScale, stageUnlocked, type IdleErr, type IdleStageDef } from '@dtl/shared';
import { realmName } from '@dtl/content';
import { Button } from '../u2/win';
import { type IdleApi, useIdleView } from './api';
import { I, Sec, bossName, fmt, oreName, stageName, term } from './common';
import { TowerPanel } from './tower/TowerPanel';
import { IDLE_DATA, IDLE_STAGES, nextTier, stageOf } from './model';

/** Màn Thí Luyện: chọn Ải/Tầng để cày liên tục, thử Ải Chủ, thấy phần thưởng kỳ vọng; Đạp Thiên Tháp chờ mở. */
export function StageScreen({ api, focusStage }: { api: IdleApi; focusStage?: string }) {
  const v = useIdleView(api);
  const [pick, setPick] = useState<{ stage: string; tier: number }>(() => (focusStage && IDLE_STAGES.some((x) => x.id === focusStage) ? { stage: focusStage, tier: 1 } : v.farm ? { ...v.farm } : { stage: IDLE_STAGES[0]!.id, tier: 1 }));
  const [err, setErr] = useState<IdleErr | null>(null);
  const st = v as unknown as Parameters<typeof canEnter>[0];
  const stage = stageOf(pick.stage);
  const unlocked = stageUnlocked(st, IDLE_DATA, stage);
  const top = nextTier(v, stage);
  const tier = Math.min(Math.max(1, pick.tier), top);
  const rw = stage.reward;
  const sc = rewardScale(stage, tier);
  const boss = IDLE_DATA.bosses.find((b) => b.stage === stage.id && !v.bossDone.includes(b.id)) ?? IDLE_DATA.bosses.find((b) => b.stage === stage.id);
  const bossReady = !!boss && unlocked && (v.best[stage.id] ?? 0) >= boss.tier;
  const bossDone = !!boss && v.bossDone.includes(boss.id);
  const farmingHere = v.farm?.stage === stage.id && v.farm.tier === tier;
  const run = (p: { ok: boolean; err?: IdleErr } | Promise<{ ok: boolean; err?: IdleErr }>) => void Promise.resolve(p).then((r) => setErr(r.ok ? null : (r.err ?? 'internal')));
  const row = (s: IdleStageDef) => {
    const open = stageUnlocked(st, IDLE_DATA, s);
    return (
      <button type="button" key={s.id} className="idle-stage" data-sel={s.id === stage.id ? '1' : undefined} data-locked={open ? undefined : '1'} aria-pressed={s.id === stage.id} onClick={() => setPick({ stage: s.id, tier: Math.min(pick.tier, nextTier(v, s)) })} data-testid={'idle-stage-' + s.id}>
        <b>{stageName(s.id)}</b>
        <small>
          {realmName(s.enemyLevel)} · {open ? I('stage.best', { n: v.best[s.id] ?? 0, max: s.tiers }) : I('stage.locked')}
        </small>
      </button>
    );
  };
  return (
    <div className="idle-screen" data-testid="idle-stage">
      <Sec title={term('stage')} aside={v.farm ? <small>{I('stage.farming', { stage: stageName(v.farm.stage), tier: v.farm.tier })}</small> : undefined}>
        <div className="idle-stages">{IDLE_STAGES.map(row)}</div>
      </Sec>
      <Sec title={stageName(stage.id)} aside={<small>{I('stage.enemy', { n: Math.round(stage.enemyLevel + stage.levelPerTier * (tier - 1)) })}</small>}>
        {!unlocked ? (
          <p className="idle-note">{I('stage.need', { stage: stage.requires ? stageName(stage.requires) : '' })}</p>
        ) : (
          <>
            <div className="idle-tierpick">
              <Button size="s" aria-label={I('stage.prev')} disabled={tier <= 1} onClick={() => setPick({ stage: stage.id, tier: tier - 1 })}>
                ◀
              </Button>
              <b data-testid="idle-tier">{term('tier')} {tier} / {stage.tiers}</b>
              <Button size="s" aria-label={I('stage.next')} disabled={tier >= top} onClick={() => setPick({ stage: stage.id, tier: tier + 1 })}>
                ▶
              </Button>
              <Button size="s" disabled={tier >= top} onClick={() => setPick({ stage: stage.id, tier: top })}>
                {I('stage.max')}
              </Button>
            </div>
            <p className="idle-dim" data-testid="idle-reward">
              {I('stage.reward')}: {I('res.tuvi')} {fmt((rw.tuVi ?? 0) * sc)} · {I('hdr.stone')} {fmt((rw.linhThach ?? 0) * sc)}
              {Object.entries(rw.ores ?? {}).map(([k, [a, b]]) => ` · ${oreName(k)} ${fmt(((a + b) / 2) * sc)}`)}
            </p>
            <div className="idle-actions idle-actions-left">
              {farmingHere ? (
                <Button size="s" onClick={() => run(api.farmStop())}>
                  {I('stage.stop')}
                </Button>
              ) : (
                <Button size="s" variant="primary" disabled={!canEnter(st, IDLE_DATA, stage, tier)} onClick={() => run(api.farmStart(stage.id, tier))}>
                  {I('stage.farm')}
                </Button>
              )}
            </div>
          </>
        )}
        {err && (
          <p className="idle-note idle-warn" role="alert">
            {I('err.' + err)}
          </p>
        )}
      </Sec>
      {boss && (
        <Sec title={term('stageBoss')} aside={<small>{boss.breakthrough ? term('breakthrough') : ''}</small>}>
          <div className="idle-km" data-testid="idle-boss">
            <div>
              <b>{bossName(boss.id)}</b>
              <div className="idle-dim">{bossDone ? I('stage.boss.done') : bossReady ? I('stage.boss.ready', { n: boss.tier }) : I('stage.boss.need', { n: boss.tier })}</div>
            </div>
            <Button size="s" variant="primary" disabled={!bossReady || bossDone} onClick={() => run(api.boss(stage.id, boss.tier))}>
              {I('stage.boss.go')}
            </Button>
          </div>
        </Sec>
      )}
      <TowerPanel api={api} />
    </div>
  );
}
