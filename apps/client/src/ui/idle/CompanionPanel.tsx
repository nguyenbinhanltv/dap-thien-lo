import { useState } from 'react';
import { COMPANION_MAX_LEVEL, type IdleErr } from '@dtl/shared';
import { BrushButton, InkRing, PaperCard } from '../u2/tm';
import { type IdleApi, useIdleView } from './api';
import { I, fmt, fmtTime, term } from './common';
import { companionName } from './companion';
import './alch.css';
import { PortraitArt } from './TmArt';
import { EmptyArt } from './ScreenArt';

/**
 * Trang Linh Bạn (P7-4, kit `tm`): 4 thẻ mẫu (đang đi cùng viền kim, chưa có thì mờ), vòng cấp, mảnh/Linh Thạch để nâng, nút Đổi/Nâng/Nhận.
 * Chỉ hiển thị `view.companion` do server tính; mọi lệnh là `idle.comp.*` (server kiểm cấp 24, mảnh, Linh Thạch, khóa đổi 10 phút).
 */
export function CompanionPanel({ api }: { api: IdleApi }) {
  const v = useIdleView(api);
  const [err, setErr] = useState<IdleErr | null>(null);
  const c = v.companion;
  if (!c) return null;
  const run = (p: ReturnType<NonNullable<IdleApi['compSet']>> | undefined) => void Promise.resolve(p).then((r) => setErr(r && !r.ok ? r.err : null));
  if (!c.unlocked) return <EmptyArt kind="locked">{I('comp.locked', { n: c.unlockLevel })}</EmptyArt>;
  return (
    <div className="idle-screen cp" data-testid="idle-comp">
      <b>{term('companion')}</b>
      {c.switchLeftMs > 0 && <small className="idle-dim">{I('comp.lock', { t: fmtTime(c.switchLeftMs / 1000) })}</small>}
      <div className="cp-grid">
        {c.models.map((m) => {
          const owned = m.level > 0;
          const active = c.active === m.id;
          const canUp = !!m.next && m.shards >= m.next.shards && v.linhThach >= m.next.gold;
          return (
            <PaperCard key={m.id} selected={active} locked={!owned && !m.free && m.shards < 1} className="cp-card" data-testid={'idle-comp-' + m.id}>
              <InkRing size={48} tone={active ? 'gold' : undefined}>
                <PortraitArt id={m.id} size={42} fallback="user" />
              </InkRing>
              <b>{companionName(m.id)}</b>
              <small>{I('comp.role.' + m.role)}</small>
              <small className="idle-dim">{owned ? I('comp.level', { n: m.level, max: COMPANION_MAX_LEVEL }) : m.free ? I('comp.free') : I('comp.need.shard')}</small>
              <small className="idle-dim">{I('comp.shards', { n: m.shards })}</small>
              {c.canClaimFirst && m.free && (
                <BrushButton variant="gold" size="s" dot dotLabel={I('dot.label')} onClick={() => run(api.compClaim?.(m.id))} data-testid={'idle-comp-claim-' + m.id}>
                  {I('comp.claim')}
                </BrushButton>
              )}
              {owned && !active && (
                <BrushButton variant="ink" size="s" locked={c.switchLeftMs > 0} onClick={() => run(api.compSet?.(m.id))} data-testid={'idle-comp-set-' + m.id}>
                  {I('comp.set')}
                </BrushButton>
              )}
              {m.next && (owned || m.shards >= 1) && (
                <BrushButton variant="gold" size="s" icon="plus" locked={!canUp} title={I('comp.cost', { shards: m.next.shards, stone: fmt(m.next.gold) })} onClick={() => run(api.compUp?.(m.id))} data-testid={'idle-comp-up-' + m.id}>
                  {owned ? I('comp.up') : I('comp.unlock')}
                </BrushButton>
              )}
            </PaperCard>
          );
        })}
      </div>
      <p className="idle-note">{I('comp.rule')}</p>
      {err && (
        <p className="idle-note idle-warn" role="alert">
          {I('err.' + err)}
        </p>
      )}
    </div>
  );
}
