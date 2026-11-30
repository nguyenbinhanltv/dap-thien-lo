import { useEffect, useState } from 'react';
import type { GiftErr } from '@dtl/shared';
import { BrushButton, PaperCard } from '../../u2/tm';
import { I, term } from '../common';
import { type GiftApi, useGiftView } from './giftApi';
import '../alch.css';

/**
 * Tặng Lễ / Đạo Hữu (P7-7, kit `tm`, trong Bảo Các): danh sách đạo hữu cả nhóm (tên, cấp, hoạt động 24 giờ) + hộp thư quà ("Nhận", "Nhận Hết").
 * Chỉ tặng được Tín Vật; hạn mức/số dư do server kiểm (view.sendLeft, claimLeft, tinVat). Không hiện email hay tài nguyên của người khác.
 */
export function GiftPanel({ api }: { api: GiftApi }) {
  const v = useGiftView(api);
  const [err, setErr] = useState<GiftErr | null>(null);
  useEffect(() => {
    void api.refresh();
  }, [api]);
  if (!v) return null;
  const run = (p: Promise<{ ok: true } | { ok: false; err: GiftErr }>) => void p.then((r) => setErr(r.ok ? null : r.err));
  const claimAll = async (): Promise<void> => {
    for (const row of v.inbox) {
      const r = await api.claim(row.id);
      if (!r.ok) return setErr(r.err);
      // giãn cách chống dồn dập của server
      await new Promise((res) => setTimeout(res, 1600));
    }
    setErr(null);
  };
  return (
    <section className="gp" data-testid="idle-gift" aria-label={term('gift')}>
      <header>
        <b>{term('gift')}</b>
        <small className="idle-dim">{I('gift.status', { left: v.sendLeft, tin: v.tinVat })}</small>
      </header>
      <div className="gp-inbox">
        <small>{I('gift.inbox', { n: v.inbox.length })}</small>
        {v.inbox.map((r) => (
          <PaperCard key={r.id} className="gp-row" data-testid={'idle-gift-in-' + r.id}>
            <span>{I('gift.from', { name: r.from })}</span>
            <BrushButton variant="gold" size="s" icon="scroll" locked={v.claimLeft <= 0} title={v.claimLeft <= 0 ? I('err.claim_cap') : undefined} onClick={() => run(api.claim(r.id))}>
              {I('gift.claim')}
            </BrushButton>
          </PaperCard>
        ))}
        {v.inbox.length > 1 && (
          <BrushButton variant="ink" size="s" onClick={() => void claimAll()} data-testid="idle-gift-claim-all">
            {I('gift.claimAll')}
          </BrushButton>
        )}
      </div>
      <small>{term('friends')}</small>
      <div className="gp-friends">
        {v.friends.map((f) => (
          <PaperCard key={f.id} className="gp-row" data-testid={'idle-friend-' + f.id}>
            <span>
              {f.name} · {I('gift.lv', { n: f.level })} {f.active ? '· ' + I('gift.active') : ''}
            </span>
            <BrushButton variant="ink" size="s" icon="plus" locked={v.sendLeft <= 0 || v.tinVat < 1 || f.sentToday} title={f.sentToday ? I('err.pair_cap') : v.tinVat < 1 ? I('err.no_tin_vat') : undefined} onClick={() => run(api.send(f.id))} data-testid={'idle-gift-send-' + f.id}>
              {I('gift.send')}
            </BrushButton>
          </PaperCard>
        ))}
        {v.friends.length === 0 && <small className="idle-dim">{I('gift.none')}</small>}
      </div>
      {err && (
        <p className="idle-note idle-warn" role="alert">
          {I('err.' + err)}
        </p>
      )}
    </section>
  );
}
