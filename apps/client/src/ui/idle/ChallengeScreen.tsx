import { useMemo, useRef, useState } from 'react';
import type { IdleErr } from '@dtl/shared';
import { BrushButton, PaperCard } from '../u2/tm';
import { type IdleApi, useIdleView } from './api';
import { I, bossName, fmt, oreName, stageName, term } from './common';
import { bossCards, hiddenBosses, rewardParts } from './challenge';
import { ArenaScreen } from './arena/ArenaScreen';
import { TowerPanel } from './tower/TowerPanel';
import { SectPanel } from './sect/SectPanel';
import { PillPicker } from './PillPicker';
import { pillPick } from './pillpick';
import './challenge.css';
import { bossGo } from './bossGo';
import { StickyFoot } from './StickyFoot';
import { useScrollStrip } from './ScrollStrip';

export type ChallengeTab = 'boss' | 'sect' | 'tower' | 'arena' | 'ore';
const TABS: ChallengeTab[] = ['boss', 'sect', 'tower', 'arena', 'ore'];

/**
 * Trang Thiên Thử (U6, theo đề xuất UI/UX §4.4 và trang Challenge của ảnh tham khảo): một trang mỗi chế độ, **tab con ở đáy** —
 * Ải Chủ (thẻ Ải Chủ: cơ chế, cuồng nộ, thưởng lần đầu, nút Khiêu Chiến), Đạp Thiên Tháp, Luận Đạo, Khoáng Cảnh (khóa tới khi có thiết kế).
 * Nhật Khóa và Quét Ải chờ tin server (ghi chú u3-proto.md). Số liệu thuần ở `challenge.ts`.
 */
export function ChallengeScreen({ api, initial = 'boss', goStage }: { api: IdleApi; initial?: ChallengeTab; goStage: (stageId?: string) => void }) {
  const v = useIdleView(api);
  const [tab, setTab] = useState<ChallengeTab>(initial);
  const [err, setErr] = useState<IdleErr | null>(null);
  const [scanMsg, setScanMsg] = useState<string | null>(null);
  const cards = useMemo(() => bossCards(v), [v]);
  const hidden = hiddenBosses(v);
  // thanh tab con: màn hẹp là MỘT dòng cuộn ngang có mép sương, tab đang chọn luôn trong tầm nhìn
  const strip = useRef<HTMLDivElement | null>(null);
  useScrollStrip(strip, tab);
  return (
    <div className="idle-screen ch" data-testid="idle-challenge">
      {/* tab con: ruột mới nổi lên từ sương (Vân Mực) */}
      <div className="ch-body tm-mist-rise" key={tab}>
        {tab === 'boss' && (
          <section className="ch-boss" data-testid="idle-ch-boss">
            {cards.length === 0 && <p className="idle-note">{I('chal.none')}</p>}
            {cards.map((c) => {
              const rw = rewardParts(c.boss.firstClear);
              return (
                <PaperCard key={c.boss.id} locked={c.done} dot={c.ready} dotLabel={I('dot.label')} data-testid={'idle-boss-' + c.boss.id}>
                  <header>
                    <b>{bossName(c.boss.id)}</b>
                    {c.boss.breakthrough && <span className="ch-tag">{term('breakthrough')}</span>}
                  </header>
                  <small>
                    {stageName(c.stage.id)} · {I('hud.tier', { n: c.boss.tier })}
                  </small>
                  <div className="ch-chips">
                    {c.mechanics.map((m) => (
                      <span key={m} className="ch-chip">
                        {I('chal.mech.' + m)}
                      </span>
                    ))}
                    <span className="ch-chip">{I('chal.enrage', { n: c.boss.enrageSec })}</span>
                    {c.lc && <span className="ch-chip ch-chip-lc">{I('chal.lc', { n: fmt(c.lc) })}</span>}
                  </div>
                  <small className="idle-dim">
                    {I('chal.first')}: {[rw.linhThach ? `${fmt(rw.linhThach)} ${I('hdr.stone')}` : '', ...rw.ores.map(oreName), rw.shards ? I('chal.shards', { n: rw.shards }) : ''].filter(Boolean).join(' · ')}
                  </small>
                  <small className="ch-status">{c.done ? I('stage.boss.done') : c.ready ? I('stage.boss.ready', { n: c.boss.tier }) : I('stage.boss.need', { n: c.boss.tier })}</small>
                  {!c.done && c.ready && <PillPicker v={v} />}
                  <BrushButton
                    variant="gold"
                    size="s"
                    icon="sword"
                    disabled={c.done}
                    locked={!c.ready && !c.done}
                    title={c.ready ? undefined : I('hud2.boss.need', { n: c.boss.tier })}
                    onClick={() => {
                      const pills = pillPick.prune(v.bag);
                      void bossGo(api, c.stage.id, c.boss.tier, pills).then((r) => {
                        setErr(r.ok ? null : r.err);
                        if (r.ok && pills.length) pillPick.clear();
                      });
                    }}
                  >
                    {I('hud2.boss.go')}
                  </BrushButton>
                  {c.done && api.scan && (
                    <BrushButton
                      variant="ink"
                      size="s"
                      icon="sword"
                      locked={(v.tickets ?? 0) < 1}
                      title={(v.tickets ?? 0) < 1 ? I('err.ticket') : undefined}
                      data-testid={'idle-scan-' + c.boss.id}
                      onClick={() =>
                        void Promise.resolve(api.scan!(c.boss.id)).then((r) => {
                          if (r.ok) {
                            setErr(null);
                            setScanMsg(I('chal.scanned', { stone: fmt(r.reward.linhThach), ore: Object.entries(r.reward.ores).map(([k, n]) => `${fmt(n)} ${oreName(k)}`).join(' · ') }));
                          } else {
                            setScanMsg(null);
                            setErr(r.err);
                          }
                        })
                      }
                    >
                      {I('chal.scan')}
                    </BrushButton>
                  )}
                  {!c.ready && !c.done && (
                    <BrushButton variant="text" size="s" onClick={() => goStage(c.stage.id)}>
                      {I('up.gotoboss')}
                    </BrushButton>
                  )}
                </PaperCard>
              );
            })}
            {api.scan && (
              <p className="idle-dim ch-hidden" data-testid="idle-tickets">
                {I('chal.tickets', { n: v.tickets ?? 0 })}
              </p>
            )}
            {scanMsg && (
              <p className="idle-note" role="status" data-testid="idle-scan-got">
                {scanMsg}
              </p>
            )}
            {hidden > 0 && <p className="idle-dim ch-hidden">{I('chal.hidden', { n: hidden })}</p>}
            {err && (
              <p className="idle-note idle-warn" role="alert">
                {I('err.' + err)}
              </p>
            )}
          </section>
        )}
        {tab === 'sect' && (api.sect ? <SectPanel api={api} sect={api.sect} /> : <p className="idle-note">{I('chal.noarena')}</p>)}
        {tab === 'tower' && <TowerPanel api={api} />}
        {tab === 'arena' && (api.arena ? <ArenaScreen api={api.arena} /> : <p className="idle-note">{I('chal.noarena')}</p>)}
        {tab === 'ore' && <p className="idle-note">{I('chal.ore.soon')}</p>}
      </div>
      <StickyFoot as="nav" className="ch-tabs" aria-label={term('challenge')}>
        <div ref={strip} className="ch-strip idle-strip">
          {TABS.filter((id) => id !== 'sect' || api.sect).map((id) => (
            <BrushButton key={id} variant="text" size="s" selected={tab === id} locked={id === 'ore'} title={id === 'ore' ? I('chal.ore.soon') : undefined} onClick={() => setTab(id)} data-testid={'idle-ch-' + id}>
              {id === 'boss' ? term('stageBoss') : id === 'sect' ? I('chal.tab.sect') : id === 'tower' ? term('tower') : id === 'arena' ? term('arena') : term('oreRealm')}
            </BrushButton>
          ))}
        </div>
      </StickyFoot>
    </div>
  );
}
