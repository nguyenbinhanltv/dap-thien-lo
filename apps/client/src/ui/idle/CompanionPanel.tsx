import { useRef, useState, type CSSProperties } from 'react';
import { COMPANION_MAX_LEVEL, type IdleErr } from '@dtl/shared';
import { BrushButton, PaperCard } from '../u2/tm';
import { type IdleApi, useIdleView } from './api';
import { I, fmt, fmtTime, term } from './common';
import { companionName } from './companion';
import './alch.css';
import './companion.css';
import { PortraitArt } from './TmArt';
import { EmptyArt } from './ScreenArt';
import { sealGlyph } from './TacticsPanel';

type Fx = { id: string; kind: 'claim' | 'set' | 'up'; n: number };

/**
 * Trang Linh Bạn (P7-4, kit `tm`; vòng tinh chỉnh #C39 "Cổ Tịch Sống", kiểu ở `companion.css`): 4 thẻ giấy chân dung. Chân dung = ấn mực chữ đầu tên
 * (luôn có) dưới tranh `PortraitArt` (chỉ hiện khi ô atlas tải được); tên thư pháp · hàng ấn cấp (chấm kim) · vai · mảnh + nét cọ tới lần nâng kế ·
 * nút + giá. Bạn đi cùng có ấn "Đi Cùng". Lệnh thành công thì thẻ đó đóng ấn (`data-fx`: nhận / đổi / nâng), chỉ là hình.
 * Chỉ hiển thị `view.companion` do server tính; mọi lệnh là `idle.comp.*` (server kiểm cấp 24, mảnh, Linh Thạch, khóa đổi 10 phút).
 */
export function CompanionPanel({ api }: { api: IdleApi }) {
  const v = useIdleView(api);
  const [err, setErr] = useState<IdleErr | null>(null);
  const [fx, setFx] = useState<Fx | null>(null);
  const seq = useRef(0);
  const c = v.companion;
  if (!c) return null;
  const run = (id: string, kind: Fx['kind'], p: ReturnType<NonNullable<IdleApi['compSet']>> | undefined) =>
    void Promise.resolve(p).then((r) => {
      setErr(r && !r.ok ? r.err : null);
      if (r?.ok) setFx({ id, kind, n: ++seq.current });
    });
  if (!c.unlocked) return <EmptyArt kind="locked">{I('comp.locked', { n: c.unlockLevel })}</EmptyArt>;
  return (
    <div className="idle-screen cp" data-testid="idle-comp">
      <div className="cp-head">
        <b className="cp-title">{term('companion')}</b>
        {c.switchLeftMs > 0 && <small className="cp-lock">{I('comp.lock', { t: fmtTime(c.switchLeftMs / 1000) })}</small>}
      </div>
      <div className="cp-grid">
        {c.models.map((m, i) => {
          const owned = m.level > 0;
          const active = c.active === m.id;
          const canUp = !!m.next && m.shards >= m.next.shards && v.linhThach >= m.next.gold;
          const showUp = !!m.next && (owned || m.shards >= 1);
          const mine = fx?.id === m.id ? fx : null;
          const k = mine ? mine.n : 0;
          const name = companionName(m.id);
          const glyph = sealGlyph(name);
          const need = m.next ? m.next.shards : 0;
          return (
            <div
              key={m.id}
              className="cp-cell tm-mist-rise"
              style={{ '--cp-i': i } as CSSProperties}
              data-own={owned || undefined}
              data-active={active || undefined}
              data-fx={mine?.kind}
              data-testid={'idle-comp-' + m.id}
            >
              <PaperCard selected={active} locked={!owned && !m.free && m.shards < 1} className="cp-card">
                <span className="cp-por" key={'p' + k}>
                  <span className="cp-seal" data-n={glyph.length} aria-hidden="true">
                    {[...glyph].map((ch, j) => (
                      <i key={j}>{ch}</i>
                    ))}
                  </span>
                  <PortraitArt id={m.id} size={64} fallback="user" tone={active ? 'gold' : undefined} />
                </span>
                {active && (
                  <span className="cp-go" key={'g' + k}>
                    {I('comp.set')}
                  </span>
                )}
                <b className="cp-name">{name}</b>
                {owned ? (
                  <span className="cp-bond">
                    <span className="cp-pips" aria-hidden="true">
                      {Array.from({ length: COMPANION_MAX_LEVEL }, (_, j) => (
                        <i key={j} data-on={j < m.level || undefined} data-new={(mine?.kind === 'up' && j === m.level - 1) || undefined} />
                      ))}
                    </span>
                    <small className="cp-lv" key={'l' + k}>
                      {I('comp.level', { n: m.level, max: COMPANION_MAX_LEVEL })}
                    </small>
                  </span>
                ) : (
                  <small className="cp-bond cp-bond-new">{m.free ? I('comp.free') : I('comp.need.shard')}</small>
                )}
                <small className="cp-role" data-role={m.role}>
                  {I('comp.role.' + m.role)}
                </small>
                <span className="cp-shard">
                  <small>{I('comp.shards', { n: m.shards })}</small>
                  {need > 0 && (
                    <i className="cp-shard-bar" aria-hidden="true" style={{ '--cp-fill': Math.min(1, m.shards / need) } as CSSProperties} />
                  )}
                </span>
                <span className="cp-acts tm-weighty">
                  {c.canClaimFirst && m.free && (
                    <BrushButton
                      variant="gold"
                      size="s"
                      dot
                      dotLabel={I('dot.label')}
                      onClick={() => run(m.id, 'claim', api.compClaim?.(m.id))}
                      data-testid={'idle-comp-claim-' + m.id}
                    >
                      {I('comp.claim')}
                    </BrushButton>
                  )}
                  {owned && !active && (
                    <BrushButton
                      variant="ink"
                      size="s"
                      locked={c.switchLeftMs > 0}
                      onClick={() => run(m.id, 'set', api.compSet?.(m.id))}
                      data-testid={'idle-comp-set-' + m.id}
                    >
                      {I('comp.set')}
                    </BrushButton>
                  )}
                  {showUp && m.next && (
                    <>
                      <BrushButton
                        variant="gold"
                        size="s"
                        icon="plus"
                        locked={!canUp}
                        title={I('comp.cost', { shards: m.next.shards, stone: fmt(m.next.gold) })}
                        onClick={() => run(m.id, 'up', api.compUp?.(m.id))}
                        data-testid={'idle-comp-up-' + m.id}
                      >
                        {owned ? I('comp.up') : I('comp.unlock')}
                      </BrushButton>
                      {owned && <small className="cp-cost">{I('comp.cost', { shards: m.next.shards, stone: fmt(m.next.gold) })}</small>}
                    </>
                  )}
                </span>
              </PaperCard>
            </div>
          );
        })}
      </div>
      <p className="idle-note cp-rule">{I('comp.rule')}</p>
      {err && (
        <p className="idle-note idle-warn cp-err" role="alert">
          {I('err.' + err)}
        </p>
      )}
    </div>
  );
}
