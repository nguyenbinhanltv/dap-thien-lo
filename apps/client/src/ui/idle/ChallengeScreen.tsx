import { useEffect, useMemo, useRef, useState } from 'react';
import type { IdleErr } from '@dtl/shared';
import { BrushButton, InkRing, PaperCard } from '../u2/tm';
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
import { PortraitArt } from './TmArt';
import { EmptyArt } from './ScreenArt';

export type ChallengeTab = 'boss' | 'sect' | 'tower' | 'arena' | 'ore';
const TABS: ChallengeTab[] = ['boss', 'sect', 'tower', 'arena', 'ore'];

/**
 * Trang Thiên Thử (U6, theo đề xuất UI/UX §4.4 và trang Challenge của ảnh tham khảo): một trang mỗi chế độ, **tab con ở đáy** —
 * Ải Chủ (thẻ Ải Chủ: cơ chế, cuồng nộ, thưởng lần đầu, nút Khiêu Chiến), Đạp Thiên Tháp, Luận Đạo, Khoáng Cảnh (khóa tới khi có thiết kế).
 * Nhật Khóa và Quét Ải chờ tin server (ghi chú u3-proto.md). Số liệu thuần ở `challenge.ts`.
 * Vòng tinh chỉnh #C3 ("Cổ Tịch Sống"): thẻ Ải Chủ có ấn `InkRing` (sẵn sàng = vòng kim thở), chip cơ chế là vệt cọ mực, hàng nút `tm-weighty` gọn
 * (chưa đủ điều kiện: "Đến Ải Chủ" đứng trước nút Khiêu Chiến khóa), thẻ đã hạ giữ nguyên độ đọc và đóng triện mực "Đã Hạ" (không son đỏ) thay cho phủ xám.
 */
export function ChallengeScreen({ api, initial = 'boss', goStage, onTab }: { api: IdleApi; initial?: ChallengeTab; goStage: (stageId?: string) => void; onTab?: (tab: ChallengeTab) => void }) {
  const v = useIdleView(api);
  const [tab, setTab] = useState<ChallengeTab>(initial);
  // vỏ trang đổi băng-rôn đầu trang theo tab con (Tháp, Luận Đạo, Tông Môn)
  useEffect(() => onTab?.(tab), [tab, onTab]);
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
            {cards.length === 0 && <EmptyArt kind="bag">{I('chal.none')}</EmptyArt>}
            {cards.map((c) => {
              const rw = rewardParts(c.boss.firstClear);
              const state = c.done ? 'done' : c.ready ? 'ready' : 'need';
              return (
                <PaperCard key={c.boss.id} className="ch-card" dot={c.ready} dotLabel={I('dot.label')}>
                  <div className="ch-card-g" data-state={state} data-testid={'idle-boss-' + c.boss.id}>
                    {/* ấn Ải Chủ: vòng mực (sẵn sàng = vòng kim thở nhẹ) quanh hình Ải Chủ */}
                    <span className="ch-ring" aria-hidden>
                      <InkRing size={52} tone={c.ready ? 'gold' : undefined}>
                        <PortraitArt id={c.boss.enemy} size={46} />
                      </InkRing>
                    </span>
                    <div className="ch-card-b">
                      <header>
                        <b className="ch-name">{bossName(c.boss.id)}</b>
                        {c.boss.breakthrough && <span className="ch-tag">{term('breakthrough')}</span>}
                      </header>
                      <small className="ch-where">
                        {stageName(c.stage.id)} · {I('hud.tier', { n: c.boss.tier })}
                      </small>
                      <div className="ch-chips">
                        {c.mechanics.map((m) => (
                          <span key={m} className="ch-chip">
                            {I('chal.mech.' + m)}
                          </span>
                        ))}
                        <span className="ch-chip ch-chip-rage">{I('chal.enrage', { n: c.boss.enrageSec })}</span>
                        {c.lc && <span className="ch-chip ch-chip-lc">{I('chal.lc', { n: fmt(c.lc) })}</span>}
                      </div>
                      <small className="ch-reward">
                        <span>{I('chal.first')}</span>
                        {[rw.linhThach ? `${fmt(rw.linhThach)} ${I('hdr.stone')}` : '', ...rw.ores.map(oreName), rw.shards ? I('chal.shards', { n: rw.shards }) : ''].filter(Boolean).join(' · ')}
                      </small>
                      {!c.done && <small className="ch-status">{c.ready ? I('stage.boss.ready', { n: c.boss.tier }) : I('stage.boss.need', { n: c.boss.tier })}</small>}
                    </div>
                    {!c.done && c.ready && (
                      <div className="ch-pills">
                        <PillPicker v={v} />
                      </div>
                    )}
                    <div className="ch-act tm-weighty">
                      {/* chưa đủ điều kiện: việc cần làm (đi cày Ải) đứng trước, nút Khiêu Chiến khóa đứng sau */}
                      {!c.ready && !c.done && (
                        <BrushButton variant="ink" size="s" icon="right" onClick={() => goStage(c.stage.id)}>
                          {I('up.gotoboss')}
                        </BrushButton>
                      )}
                      {!c.done && (
                        <BrushButton
                          variant="gold"
                          size="s"
                          icon="sword"
                          locked={!c.ready}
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
                      )}
                      {c.done && api.scan && (
                        <BrushButton
                          variant="ink"
                          size="s"
                          icon="ticket"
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
                    </div>
                    {/* Đã hạ: triện mực đóng lên góc thẻ (mực + kim, không son đỏ), thẻ vẫn đọc rõ */}
                    {c.done && (
                      <span className="ch-seal" role="img" aria-label={I('stage.boss.done')}>
                        <b>{I('chal.seal')}</b>
                      </span>
                    )}
                  </div>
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
        {tab === 'sect' && (api.sect ? <SectPanel api={api} sect={api.sect} /> : <EmptyArt kind="pvp">{I('chal.noarena')}</EmptyArt>)}
        {tab === 'tower' && <TowerPanel api={api} />}
        {tab === 'arena' && (api.arena ? <ArenaScreen api={api.arena} /> : <EmptyArt kind="pvp">{I('chal.noarena')}</EmptyArt>)}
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
