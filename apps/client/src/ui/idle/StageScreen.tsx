import { useMemo, useState, type CSSProperties } from 'react';
import { canEnter, rewardScale, type IdleErr } from '@dtl/shared';
import { GLOSSARY, realmName } from '@dtl/content';
import { BrushButton, ClaimGlint, InkRange, JadeToggle, PaperCard, PulseText, TmIcon, useSelectPulse } from '../u2/tm';
import { type IdleApi, useIdleView } from './api';
import { I, bossName, fmt, oreName, stageName, term } from './common';
import { IDLE_DATA, nextTier, stageOf } from './model';
import { claimableCount, defaultRealm, homeBoss, milestoneRows, pushCeiling, realmChips, stageNodes } from './stagepage';
import './stage.css';
import { bossGo } from './bossGo';
import { StickyFoot } from './StickyFoot';
import { useScrollStrip } from './ScrollStrip';
import { EmptyArt, useArtVar } from './ScreenArt';

const realmLabel = (realm: number): string => (GLOSSARY.realms as string[])[realm] ?? String(realm);

/**
 * Trang Chọn Ải (U3a, theo ảnh concept 06): chip cảnh giới → đường nút Ải (khóa kèm nguyên nhân, tiến Tầng) → chi tiết: thanh trượt Tầng,
 * thưởng/giờ kỳ vọng, hàng Mốc Thưởng (khi server hỗ trợ), Tự Đẩy Tầng, Ải Chủ, nút Thí Luyện tại đây. Số liệu thuần ở `stagepage.ts`;
 * server luôn quyết định (`farmStart`, `boss`, `milestones.claim`). Đạp Thiên Tháp nằm ở trang Thiên Thử.
 * Trang "đáp lại" (vòng tinh chỉnh #17–#18, cơ chế ở `ui/u2/tm/side.tsx`): thẻ Ải / chip cảnh giới vừa chọn nhún, đổi cảnh giới thì đường thẻ nổi lên từ
 * sương lần lượt, đổi Tầng thì con số Tầng + các số thưởng nảy (tăng) / chìm (giảm); đổi Ải thì các con số dựng lại theo `key`, không nảy nhầm.
 */
export function StageScreen({ api, focusStage }: { api: IdleApi; focusStage?: string }) {
  const v = useIdleView(api);
  const [pick, setPick] = useState<{ stage: string; tier: number }>(() => {
    const first = focusStage ?? v.farm?.stage;
    return first ? { stage: first, tier: focusStage ? 1 : (v.farm?.tier ?? 1) } : { stage: stageNodes(v, defaultRealm(v))[0]!.stage.id, tier: 1 };
  });
  const [realm, setRealm] = useState(() => stageOf(pick.stage).realm);
  /** Số lần đã đổi cảnh giới: 0 = trang vừa mở (đường thẻ hiện cùng trang, không nổi riêng). */
  const [swaps, setSwaps] = useState(0);
  const [err, setErr] = useState<IdleErr | null>(null);
  const [got, setGot] = useState<string | null>(null);
  const st = v as unknown as Parameters<typeof canEnter>[0];
  const chips = useMemo(() => realmChips(v), [v]);
  const nodes = useMemo(() => stageNodes(v, realm), [v, realm]);
  const stage = stageOf(pick.stage);
  const node = nodes.find((n) => n.stage.id === stage.id) ?? nodes[0]!;
  const unlocked = node.open;
  const top = nextTier(v, stage);
  const tier = Math.min(Math.max(1, pick.tier), top);
  const rw = stage.reward;
  const sc = rewardScale(stage, tier);
  const hb = homeBoss(v, stage.id);
  const farmingHere = v.farm?.stage === stage.id && v.farm.tier === tier;
  const claimed = api.milestones?.claimed(stage.id) ?? [];
  const rows = useMemo(() => (api.milestones ? milestoneRows(v, stage, claimed) : []), [api, v, stage, claimed]);
  const run = (p: { ok: boolean; err?: IdleErr } | Promise<{ ok: boolean; err?: IdleErr }>) => void Promise.resolve(p).then((r) => setErr(r.ok ? null : (r.err ?? 'internal')));
  const claim = (t: number) => {
    void Promise.resolve(api.milestones!.claim(stage.id, t)).then((r) => {
      if (r.ok) {
        setErr(null);
        setGot(I('stage2.ms.got', { stone: fmt(r.reward.linhThach), ore: Object.entries(r.reward.ores).map(([k, n]) => `${fmt(n)} ${oreName(k)}`).join(' · ') }) + ((r.reward.tickets ?? 0) > 0 ? ' · ' + I('stage2.ms.tickets', { n: r.reward.tickets ?? 0 }) : ''));
      } else {
        setGot(null);
        setErr(r.err);
      }
    });
  };
  const pickStage = (id: string) => setPick({ stage: id, tier: 1 });
  const cap = Math.min(top, pushCeiling(v, stage));
  /**
   * Tranh Ải Thủy Mặc (art.json `stage`, theo id Ải): lớp trên cùng của đầu thẻ chi tiết. Bên dưới luôn có núi mực + ấn số Ải dựng bằng CSS
   * (vòng #C27), nên tranh không tải (CDN, thiếu ô) thì đầu thẻ vẫn là một bức tranh xong, không còn khối giấy trống.
   */
  const art = useArtVar('stage', stage.id, '--ss2-art');
  const path = useSelectPulse<HTMLDivElement>(stage.id);
  const chipRow = useSelectPulse<HTMLDivElement>(String(realm), false);
  useScrollStrip(chipRow, String(realm)); // màn hẹp: hàng chip là MỘT dòng cuộn ngang có mép sương, chip đang chọn luôn trong tầm nhìn
  const swapRealm = (r: number) => {
    if (r === realm) return;
    path.current?.scrollTo({ left: 0 }); // đường thẻ của cảnh giới mới bắt đầu từ Ải đầu
    setRealm(r);
    setSwaps((n) => n + 1);
  };

  return (
    <div className="idle-screen ss2" data-testid="idle-stage">
      <div ref={chipRow} className="ss2-chips idle-strip tm-weighty" role="tablist" aria-label={term('stage')}>
        {chips.map((c) => (
          <BrushButton key={c.realm} variant="text" size="s" selected={c.realm === realm} locked={!c.open} title={c.open ? undefined : I('stage2.realm.locked', { name: realmLabel(c.realm) })} onClick={() => swapRealm(c.realm)}>
            {realmLabel(c.realm)}
          </BrushButton>
        ))}
      </div>
      {v.farm && (
        <p className="idle-dim ss2-now">
          {I('stage.farming', { stage: stageName(v.farm.stage), tier: v.farm.tier })}
        </p>
      )}

      <div ref={path} className="ss2-path tm-weighty" role="list">
        {nodes.map((n, i) => (
          <span className={swaps > 0 ? 'ss2-node tm-mist-rise' : 'ss2-node'} style={{ '--ss2-i': i } as CSSProperties} role="listitem" key={n.stage.id}>
            {i > 0 && <i className="ss2-link" data-open={n.open ? '1' : undefined} />}
            <PaperCard selected={n.stage.id === stage.id} locked={!n.open} onClick={() => pickStage(n.stage.id)} dot={n.current} dotLabel={I('stage2.current')} data-testid={'idle-stage-' + n.stage.id}>
              <span className="ss2-no">{n.open ? <b>{n.stage.order}</b> : <TmIcon name="lock" size={16} />}</span>
              <b>{stageName(n.stage.id)}</b>
              <small>{n.open ? I('stage.best', { n: n.best, max: n.stage.tiers }) : n.needs ? I('stage.need', { stage: stageName(n.needs) }) : I('stage.locked')}</small>
            </PaperCard>
          </span>
        ))}
      </div>

      <section className="ss2-card" aria-live="polite">
        <header className="ss2-hero" style={{ ...art, '--ss2-flip': stage.order % 2 ? 1 : -1 } as CSSProperties} data-art={art ? '1' : undefined} data-lock={unlocked ? undefined : '1'}>
          <span key={stage.id} className="ss2-scape" aria-hidden="true">
            <i />
          </span>
          <span key={'seal:' + stage.id} className="ss2-seal" aria-hidden="true">
            {unlocked ? stage.order : <TmIcon name="lock" size={16} />}
          </span>
          <span className="ss2-title">
            <b>{stageName(stage.id)}</b>
            <small>{I('stage.enemy', { n: Math.round(stage.enemyLevel + stage.levelPerTier * (tier - 1)) })} · {realmName(Math.round(stage.enemyLevel))}</small>
          </span>
        </header>
        {!unlocked ? (
          <EmptyArt kind="locked" className="is-compact">{I('stage.need', { stage: stage.requires ? stageName(stage.requires) : '' })}</EmptyArt>
        ) : (
          <>
            <div className="ss2-tier tm-weighty" role="group" aria-label={term('tier')}>
              <BrushButton variant="text" size="s" aria-label={I('stage.prev')} disabled={tier <= 1} onClick={() => setPick({ stage: stage.id, tier: tier - 1 })}>
                ‹
              </BrushButton>
              <InkRange className="ss2-range" min={1} max={Math.max(1, top)} value={tier} aria-label={term('tier')} aria-valuetext={`${term('tier')} ${tier} / ${stage.tiers}`} onChange={(e) => setPick({ stage: stage.id, tier: Number(e.target.value) })} />
              <BrushButton variant="text" size="s" aria-label={I('stage.next')} disabled={tier >= top} onClick={() => setPick({ stage: stage.id, tier: tier + 1 })}>
                ›
              </BrushButton>
              <PulseText key={stage.id} value={tier} data-testid="idle-tier">
                {term('tier')} {tier} / {stage.tiers}
              </PulseText>
              <BrushButton variant="text" size="s" disabled={tier >= top} onClick={() => setPick({ stage: stage.id, tier: top })}>
                {I('stage.max')}
              </BrushButton>
            </div>
            <p className="idle-dim" data-testid="idle-reward">
              {I('stage.reward')}: {I('res.tuvi')} <PulseText as="span" key={stage.id + ':tv'} value={(rw.tuVi ?? 0) * sc}>{fmt((rw.tuVi ?? 0) * sc)}</PulseText> · {I('hdr.stone')}{' '}
              <PulseText as="span" key={stage.id + ':lt'} value={(rw.linhThach ?? 0) * sc}>{fmt((rw.linhThach ?? 0) * sc)}</PulseText>
              {Object.entries(rw.ores ?? {}).map(([k, [a, b]]) => (
                <span key={stage.id + ':' + k}>
                  {' · '}
                  {oreName(k)} <PulseText as="span" value={((a + b) / 2) * sc}>{fmt(((a + b) / 2) * sc)}</PulseText>
                </span>
              ))}
            </p>
            {rows.length > 0 && (
              <div className="ss2-ms tm-weighty" role="group" aria-label={I('hud2.ms')}>
                <span className="ss2-ms-h">
                  {I('hud2.ms')}
                  {claimableCount(rows) > 0 && <i className="tm-dot" aria-hidden="true" />}
                </span>
                {rows.map((r) => (
                  <ClaimGlint key={stage.id + ':' + r.tier} claimed={r.claimed}>
                    <BrushButton variant="text" size="s" selected={r.reached && !r.claimed} locked={!r.reached} disabled={r.claimed} dot={r.reached && !r.claimed} dotLabel={I('dot.label')} title={r.claimed ? I('stage2.ms.claimed') : r.reached ? I('stage2.ms.claim') : I('stage2.ms.need')} onClick={() => claim(r.tier)} data-testid={'idle-ms-' + r.tier}>
                      {r.boss ? term('stageBoss') : `T${r.tier}`}
                      {r.claimed ? ' ✓' : ''}
                    </BrushButton>
                  </ClaimGlint>
                ))}
              </div>
            )}
            {got && (
              <p key={got} className="idle-note tm-mist-rise" role="status" data-testid="idle-ms-got">
                {got}
              </p>
            )}
            {api.autoPush && (
              <label className="ss2-auto">
                <JadeToggle checked={api.autoPush.on()} onChange={(e) => void api.autoPush!.set(e.target.checked)} />
                <span>{I('hud2.auto')}</span>
                <small className="idle-dim">{I('stage2.auto.cap', { n: cap })}</small>
              </label>
            )}
          </>
        )}
        {err && (
          <p className="idle-note idle-warn" role="alert">
            {I('err.' + err)}
          </p>
        )}
      </section>

      {hb && unlocked && (
        <section className="ss2-boss tm-weighty" data-testid="idle-boss">
          <span>
            <b>{bossName(hb.boss.id)}</b>
            <small className="idle-dim">{hb.boss.breakthrough ? term('breakthrough') + ' · ' : ''}{hb.done ? I('stage.boss.done') : hb.ready ? I('stage.boss.ready', { n: hb.boss.tier }) : I('stage.boss.need', { n: hb.boss.tier })}</small>
          </span>
          <BrushButton variant="gold" size="s" icon="sword" disabled={hb.done} locked={!hb.ready && !hb.done} onClick={() => run(bossGo(api, stage.id, hb.boss.tier))}>
            {I('stage.boss.go')}
          </BrushButton>
        </section>
      )}

      {unlocked && (
        <StickyFoot className="ss2-act tm-weighty">
          {farmingHere ? (
            <BrushButton variant="ink" size="l" onClick={() => run(api.farmStop())}>
              {I('stage.stop')}
            </BrushButton>
          ) : (
            <BrushButton variant="gold" size="l" icon="thi" disabled={!canEnter(st, IDLE_DATA, stage, tier)} onClick={() => run(api.farmStart(stage.id, tier))} data-testid="idle-farm-go">
              {I('stage2.here')}
            </BrushButton>
          )}
        </StickyFoot>
      )}
    </div>
  );
}
