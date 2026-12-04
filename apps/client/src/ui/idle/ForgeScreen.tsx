import { type CSSProperties, useEffect, useMemo, useRef, useState } from 'react';
import { IDLE_FORGE_BATCH_MAX, type IdleErr } from '@dtl/shared';
import { BrushButton, InkIconButton, InkRing, PaperCard, TmIcon, type TmIconName } from '../u2/tm';
import { type ForgeMade, type IdleApi, useIdleView } from './api';
import { ItemCard } from './BuildScreen';
import { GearIcon } from './GearIcon';
import { CachLay, howLines } from './CachLay';
import { sourcesOfOre } from './challenge';
import { I, bpName, fmt, oreName, pct, qualityName, signed, slotName, term } from './common';
import { codexEntries, defaultSlot, forgeSlots, oddsSegments } from './forge';
import { AlchPanel } from './AlchPanel';
import './forge.css';
import { useScrollStrip } from './ScrollStrip';
import { StickyFoot } from './StickyFoot';
import { TmArt } from './TmArt';
import { EmptyArt } from './ScreenArt';

interface Outcome {
  slot: string;
  /** Đồ Phổ đã luyện (tranh món trên ấn kết quả). */
  bpId: string;
  made: ForgeMade[];
  dLc: number;
  /** Đếm lần luyện: đổi `key` của phiếu kết quả để nhịp ấn đóng xuống chạy lại mỗi lần (chỉ hình). */
  n: number;
}

/** Hai công tắc giữ chỗ (khóa tới khi server có): [biểu tượng, khóa thuật ngữ]. */
const SOON: Array<[TmIconName, string]> = [
  ['luyen', 'autoForge'],
  ['bag', 'autoKeep'],
];

/** Băng chuyền ô Luyện Bảo: tách thành component con để `useScrollStrip` luôn gắn mới khi đóng/mở Đồ Phổ Lục. */
function ForgeBelt({ list, curSlot, onPick, onStep }: { list: ReturnType<typeof forgeSlots>; curSlot: string; onPick: (s: string) => void; onStep: (d: number) => void }) {
  const beltRef = useRef<HTMLDivElement | null>(null);
  useScrollStrip(beltRef, curSlot, true);
  return (
    <div className="forge-belt" role="group" aria-label={term('forge')}>
      <span className="forge-arrow forge-arrow-l">
        <InkIconButton icon="left" label={I('forge.prev')} size={30} onClick={() => onStep(-1)} />
      </span>
      <div ref={beltRef} className="forge-belt-row idle-strip tm-weighty">
        {list.map((s) => (
          <PaperCard key={s.slot} selected={s.slot === curSlot} locked={!s.bp} dot={!s.why} dotLabel={I('dot.label')} onClick={() => onPick(s.slot)} data-testid={'idle-bp-' + s.slot} className="forge-belt-card">
            <GearIcon id={s.bp?.id ?? `dp_${s.slot}_r0`} slot={s.slot} size={40} />
            <span className="forge-belt-txt">
              <b>{slotName(s.slot)}</b>
              <small>{s.bp ? I('forge.lv', { n: s.progress?.level ?? 0, max: s.bp.maxLevel }) : I('forge.locked')}</small>
            </span>
          </PaperCard>
        ))}
      </div>
      <span className="forge-arrow forge-arrow-r">
        <InkIconButton icon="right" label={I('forge.next')} size={30} onClick={() => onStep(1)} />
      </span>
    </div>
  );
}

/**
 * Trang Luyện Bảo (U2, theo trang Forge của đề xuất UI/UX): băng chuyền ô ngang → thẻ thông tin Đồ Phổ tốt nhất đã mở (cấp, mảnh, thanh phẩm chất,
 * chi phí) → **nút Luyện to** → kết quả (món mới, Δ lực chiến do server tính). Công tắc Tự Luyện Bảo / Tự Chọn Giữ là chỗ giữ (khóa) tới khi server có.
 * 🔍 mở Đồ Phổ Lục (bộ sưu tập). Số liệu thuần ở `forge.ts`; rèn thật luôn do `api.forge` (server kiểm lại).
 */
export function ForgeScreen({ api, onGoStage }: { api: IdleApi; onGoStage?: (stageId: string) => void }) {
  const v = useIdleView(api);
  const list = useMemo(() => forgeSlots(v), [v]);
  const [slot, setSlot] = useState(() => defaultSlot(list));
  const [batch, setBatch] = useState(1);
  const [out, setOut] = useState<Outcome | null>(null);
  const [err, setErr] = useState<IdleErr | null>(null);
  const [codex, setCodex] = useState(false);
  const [room, setRoom] = useState(false);
  // Mở Luyện Bảo = đã xem Đồ Phổ mới: báo server tắt chấm báo (chỉ server thật có `seen`).
  const newBp = v.badges?.newBp.length ?? 0;
  useEffect(() => {
    if (newBp > 0) api.seen?.('bp');
  }, [newBp, api]);
  const cur = list.find((s) => s.slot === slot) ?? list[0]!;
  const idx = list.indexOf(cur);
  const step = (d: number) => setSlot(list[(idx + d + list.length) % list.length]!.slot);
  const item = v.items[cur.slot];
  const segs = oddsSegments(cur.odds);
  const run = () => {
    void Promise.resolve(api.forge(cur.slot, batch)).then((r) => {
      if (r.ok) {
        setOut((o) => ({ slot: cur.slot, bpId: cur.bp?.id ?? `dp_${cur.slot}_r0`, made: r.made, dLc: r.lcAfter - r.lcBefore, n: (o?.n ?? 0) + 1 }));
        setErr(null);
      } else setErr(r.err);
    });
  };
  const entries = useMemo(() => (codex ? codexEntries(v) : []), [codex, v]);
  const tools = (
    <span className="forge-tools">
      {api.alchStart && v.alch && (
        <InkIconButton icon="elixir" label={I('alch.open')} size={36} dot={(v.badges?.alch ?? 0) > 0} dotLabel={I('dot.label')} onClick={() => setRoom(true)} data-testid="idle-alch-open" />
      )}
      <InkIconButton icon={codex ? 'left' : 'scroll'} label={codex ? I('forge.codex.back') : term('blueprintCodex')} size={36} onClick={() => setCodex((c) => !c)} data-testid="idle-codex-toggle" />
    </span>
  );

  if (room) return <AlchPanel api={api} onBack={() => setRoom(false)} />;
  return (
    <div className="idle-screen idle-forge2" data-testid="idle-forge">
      {codex ? (
        <section className="forge-codex tm-mist-rise" data-testid="idle-codex" aria-label={term('blueprintCodex')}>
          <header className="forge-codex-h">
            <h4>{term('blueprintCodex')}</h4>
            {tools}
          </header>
          <div className="forge-codex-grid">
            {entries.map((e) => (
              <PaperCard key={e.bp.id} locked={!e.unlocked} selected={e.bp.id === cur.bp?.id}>
                <GearIcon id={e.bp.id} slot={e.bp.slot} size={48} />
                <b>{bpName(e.bp.id)}</b>
                <small>{slotName(e.bp.slot)}</small>
                <small>{e.unlocked ? I('forge.lv', { n: e.level, max: e.bp.maxLevel }) : I('forge.locked')}</small>
                <small>{e.progress.maxed ? I('forge.maxed') : I('forge.shards.n', { have: e.progress.have, need: e.progress.need })}</small>
              </PaperCard>
            ))}
          </div>
        </section>
      ) : (
        <div className="idle-screen forge-main tm-mist-rise">
          <div className="forge-bar">
            <div className="forge-top">
              <span className="forge-lc" title={I('hdr.lc')}>
                <InkRing size={44} tone="gold">
                  <TmIcon name="luyen" size={18} />
                </InkRing>
                <span>
                  {I('hdr.lc')} <b>{fmt(v.lc.lc)}</b>
                </span>
              </span>
              {tools}
            </div>
            <ForgeBelt list={list} curSlot={cur.slot} onPick={setSlot} onStep={step} />
          </div>

          {out && (
            <div key={out.n} className="forge-result" role="status" data-testid="idle-forged">
              <span className="forge-result-h">{I('forge.made', { n: out.made.length })}</span>
              <ul className="forge-made">
                {out.made.map((m, i) => (
                  <li key={i} className="forge-made-i" style={{ '--fr-i': i } as CSSProperties}>
                    <span className="forge-made-seal">
                      <GearIcon id={out.bpId} slot={out.slot} size={34} />
                    </span>
                    <b data-q={m.item.q}>{qualityName(m.item.q)}</b>
                    {m.equipped && <small className="forge-worn">{I('forge.worn')}</small>}
                  </li>
                ))}
              </ul>
              <span className="forge-dlc" data-up={out.dLc > 0 || undefined} style={{ '--fr-i': out.made.length } as CSSProperties}>
                {I('hdr.lc')} <b>{signed(Math.round(out.dLc))}</b>
              </span>
            </div>
          )}
          {err && (
            <p className="idle-note idle-warn" role="alert">
              {I('err.' + err)}
            </p>
          )}

          <section className="forge-card" aria-live="polite">
            <header>
              <b>{cur.bp ? bpName(cur.bp.id) : slotName(cur.slot)}</b>
              <span className="forge-state" data-have={cur.bp ? '1' : '0'}>
                {cur.bp ? I('forge.state.have') : I('forge.state.none')}
              </span>
            </header>
            {item && <ItemCard slot={cur.slot} it={item} level={v.level} />}
            {cur.bp && cur.progress ? (
              <>
                <div className="idle-bar idle-bar-s" role="progressbar" aria-label={I('forge.shards')} aria-valuemin={0} aria-valuemax={cur.progress.need || 1} aria-valuenow={cur.progress.maxed ? 1 : cur.progress.have}>
                  <i style={{ width: `${cur.progress.maxed ? 100 : Math.min(100, (cur.progress.have / Math.max(1, cur.progress.need)) * 100)}%` }} />
                  <span>{cur.progress.maxed ? I('forge.maxed') : I('forge.shards.n', { have: cur.progress.have, need: cur.progress.need })}</span>
                </div>
                <div className="forge-odds" role="group" aria-label={I('forge.odds')}>
                  {/* dải nét cọ: độ đậm mực theo bậc, chỉ kim ở bậc cao (không sắc cầu vồng); số đọc ở hàng chú thích ngay dưới */}
                  <div key={cur.slot} className="forge-odds-bar" aria-hidden="true">
                    {segs.map((s) => (
                      <i key={s.q} data-q={s.q} style={{ flexGrow: s.w }} title={`${qualityName(s.q)} ${pct(s.p, s.p < 0.1 ? 1 : 0)}`} />
                    ))}
                  </div>
                  <ul className="forge-odds-key">
                    {segs.map((s) => (
                      <li key={s.q} data-q={s.q}>
                        <i aria-hidden="true" />
                        {qualityName(s.q)} <b>{pct(s.p, s.p < 0.1 ? 1 : 0)}</b>
                      </li>
                    ))}
                  </ul>
                </div>
              </>
            ) : (
              <EmptyArt kind="locked">{I('forge.locked')}</EmptyArt>
            )}
          </section>

          {cur.why === 'ore' && cur.bp && onGoStage && <CachLay lines={howLines(sourcesOfOre(v, cur.bp.ore), onGoStage)} />}
          <StickyFoot className="forge-act tm-weighty">
            <div className="forge-auto">
              {/* hai nút khóa "sắp có": màn hẹp chỉ còn biểu tượng + ổ khóa nhỏ, chữ vẫn nằm trong nút cho trình đọc màn hình (forge.css) */}
              {SOON.map(([icon, name]) => (
                <BrushButton key={name} variant="text" size="s" locked title={I('forge.soon')} icon={icon} className="forge-soon">
                  <span className="forge-soon-i">
                    <TmIcon name={icon} size={20} />
                  </span>
                  <span className="forge-soon-t">{term(name)}</span>
                </BrushButton>
              ))}
              <span className="forge-batch" role="group" aria-label={I('forge.batch')}>
                {[1, IDLE_FORGE_BATCH_MAX].map((n) => (
                  <BrushButton key={n} variant="text" size="s" selected={batch === n} onClick={() => setBatch(n)}>
                    ×{n}
                  </BrushButton>
                ))}
              </span>
            </div>
            <div className="forge-go">
              {cur.bp && cur.cost && (
                <span className="forge-cost" data-short={cur.why ?? undefined}>
                  {/* màn hẹp: tên tài nguyên thành biểu tượng (cùng biểu tượng với thanh Khoáng / hàng trên cùng), tên vẫn còn cho trình đọc màn hình */}
                  <span data-short={cur.why === 'ore' ? '1' : undefined}>
                    <span className="forge-cost-i">
                      <TmArt id={cur.bp.ore} size={20} fallback="ore" />
                    </span>
                    {fmt(cur.cost.ore * batch)} <span className="forge-cost-u">{oreName(cur.bp.ore)}</span>
                  </span>
                  <span data-short={cur.why === 'linh_thach' ? '1' : undefined}>
                    <span className="forge-cost-i">
                      <TmIcon name="stone" size={14} />
                    </span>
                    {fmt(cur.cost.linhThach * batch)} <span className="forge-cost-u">{I('hdr.stone')}</span>
                  </span>
                </span>
              )}
              <BrushButton variant="gold" size="l" icon="luyen" disabled={!!cur.why} dot={!cur.why} dotLabel={I('dot.label')} title={cur.why ? I('err.' + cur.why) : undefined} onClick={run} data-testid="idle-forge-go">
                {I('forge.do')}
              </BrushButton>
            </div>
          </StickyFoot>
        </div>
      )}
    </div>
  );
}
