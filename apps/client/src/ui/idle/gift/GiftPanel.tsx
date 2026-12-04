import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { GIFT_ITEM, giftOpenReward, type GiftErr } from '@dtl/shared';
import { BrushButton } from '../../u2/tm';
import { I, fmtTime, herbName, term } from '../common';
import { TmArt } from '../TmArt';
import { sealGlyph } from '../TacticsPanel';
import { type GiftApi, useGiftView } from './giftApi';
import './gift.css';

/** Khoảnh khắc ấn (chỉ hình, sau khi lệnh thành công): mở thư (ấn sáp vỡ đôi + "+1" đóng xuống) / tặng (ấn mực đóng lên thư gửi đi). */
type Fx = { kind: 'open' | 'sent'; name: string; to?: number; n: number };

const DAY_MS = 86_400_000;

/** Ấn chữ đầu tên (vòng mực đôi; `split` = hai nửa ấn, vỡ ra khi mở thư). Trang trí thuần. */
function Seal({ name, className, split }: { name: string; className: string; split?: boolean }) {
  const g = sealGlyph(name);
  const t = [...g].map((ch, j) => <i key={j}>{ch}</i>);
  return (
    <span className={className} data-n={g.length} aria-hidden="true">
      {split ? (
        <>
          <b className="gp-half gp-half-l">{t}</b>
          <b className="gp-half gp-half-r">{t}</b>
        </>
      ) : (
        t
      )}
    </span>
  );
}

/** Hạn thư còn lại: ≥ 1 ngày thì đếm ngày, dưới một ngày thì giờ / phút. */
const expText = (ms: number): string => (ms >= DAY_MS ? I('time.d', { n: Math.floor(ms / DAY_MS) }) : fmtTime(ms / 1000));

/**
 * Tặng Lễ / Đạo Hữu (P7-7, kit `tm`, cuối Bảo Các; vòng tinh chỉnh #C42 "Cổ Tịch Sống", kiểu ở `gift.css`).
 * Đầu trang: tên thư pháp + hai ô (Tín Vật trong túi · lượt tặng hôm nay). Hộp thư: mỗi thư quà là một phong thư giấy dán ấn sáp mực chữ đầu tên
 * người gửi (người gửi → nội dung "Trong thư: Tín Vật ×1" → hạn), nút "Nhận" nặng tay; mở thư thì ấn vỡ đôi và "ghi chép" mực loang ghi lại.
 * Đạo hữu là các dòng cuộn giấy (ấn tên · tên + cấp · chấm ngọc hoạt động · nút "Tặng"; đã tặng hôm nay = ấn "Đã tặng" đóng lên dòng).
 * Hộp thư / danh sách trống là một tranh mực nhỏ (phong thư khép / vòng ensō) thay cho một dòng chữ.
 * Chỉ tặng được Tín Vật; hạn mức/số dư do server kiểm (view.sendLeft, claimLeft, tinVat). Không hiện email hay tài nguyên của người khác.
 */
export function GiftPanel({ api }: { api: GiftApi }) {
  const v = useGiftView(api);
  const [err, setErr] = useState<GiftErr | null>(null);
  const [fx, setFx] = useState<Fx | null>(null);
  const [busy, setBusy] = useState(false);
  const seq = useRef(0);
  useEffect(() => {
    void api.refresh();
  }, [api]);
  if (!v) return null;
  const item = herbName(GIFT_ITEM);
  const reward = giftOpenReward().tinVat;
  const claimOne = async (id: number, from: string): Promise<boolean> => {
    const r = await api.claim(id);
    if (!r.ok) {
      setErr(r.err);
      return false;
    }
    setErr(null);
    setFx({ kind: 'open', name: from, n: ++seq.current });
    return true;
  };
  const claim = (id: number, from: string): void => {
    if (busy) return;
    setBusy(true);
    void claimOne(id, from).finally(() => setBusy(false));
  };
  const claimAll = async (): Promise<void> => {
    if (busy) return;
    setBusy(true);
    const rows = [...v.inbox];
    for (const [i, row] of rows.entries()) {
      if (!(await claimOne(row.id, row.from))) break;
      // giãn cách chống dồn dập của server
      if (i < rows.length - 1) await new Promise((res) => setTimeout(res, 1600));
    }
    setBusy(false);
  };
  const send = (to: number, name: string): void => {
    if (busy) return;
    setBusy(true);
    void api
      .send(to)
      .then((r) => {
        setErr(r.ok ? null : r.err);
        if (r.ok) setFx({ kind: 'sent', name, to, n: ++seq.current });
      })
      .finally(() => setBusy(false));
  };
  const capped = v.claimLeft <= 0;
  return (
    <section className="gp tm-weighty tm-mist-rise" data-testid="idle-gift" aria-label={term('gift')}>
      <header className="gp-h" data-fx={fx?.kind === 'open' || undefined}>
        <b className="gp-title">{term('gift')}</b>
        <dl className="gp-stats" title={I('gift.status', { left: v.sendLeft, tin: v.tinVat })}>
          <div className="gp-st-tin" data-zero={v.tinVat < 1 || undefined}>
            <dt>
              <TmArt id={GIFT_ITEM} size={22} fallback="seal" kind="token" />
              {item}
            </dt>
            <dd key={'t' + (fx?.n ?? 0)}>{v.tinVat}</dd>
          </div>
          <div className="gp-st-left" data-zero={v.sendLeft <= 0 || undefined}>
            <dt>{I('gift.sendLeft')}</dt>
            <dd>{v.sendLeft}</dd>
          </div>
        </dl>
      </header>

      <div className="gp-sec">
        <small className="gp-kicker">{I('gift.inbox', { n: v.inbox.length })}</small>
        {v.inbox.length > 1 && (
          <BrushButton variant="ink" size="s" icon="bag" locked={capped || busy} onClick={() => void claimAll()} data-testid="idle-gift-claim-all">
            {I('gift.claimAll')}
          </BrushButton>
        )}
      </div>
      {fx?.kind === 'open' && (
        <p className="gp-note" key={fx.n} data-fx="open" role="status" data-testid="idle-gift-note">
          <Seal name={fx.name} className="gp-seal gp-seal-broken" split />
          <span className="gp-note-t">{I('gift.opened', { name: fx.name, n: reward, item })}</span>
          <i className="gp-note-stamp" aria-hidden="true">
            +{reward}
          </i>
        </p>
      )}
      {v.inbox.length === 0 ? (
        <div className="gp-empty" data-kind="letter">
          <span className="gp-empty-art" aria-hidden="true" />
          <small>{I('gift.empty')}</small>
        </div>
      ) : (
        <ol className="gp-inbox">
          {v.inbox.map((r, i) => (
            <li key={r.id} className="gp-letter tm-mist-rise" style={{ '--gp-i': i } as CSSProperties} data-lock={capped || undefined} aria-label={I('gift.from', { name: r.from })} data-testid={'idle-gift-in-' + r.id}>
              <Seal name={r.from} className="gp-seal" />
              <span className="gp-letter-t">
                <small className="gp-letter-k">{I('gift.letter')}</small>
                <b className="gp-from">{r.from}</b>
                <span className="gp-in">
                  <TmArt id={GIFT_ITEM} size={20} fallback="seal" kind="token" />
                  {I('gift.reward', { item, n: reward })}
                </span>
                <small className="gp-exp">{I('gift.exp', { t: expText(r.expiresAt - v.now) })}</small>
              </span>
              <BrushButton variant="gold" icon="bag" locked={capped || busy} title={capped ? I('err.claim_cap') : undefined} onClick={() => claim(r.id, r.from)} data-testid={'idle-gift-claim-' + r.id}>
                {I('gift.claim')}
              </BrushButton>
            </li>
          ))}
        </ol>
      )}

      <div className="gp-sec">
        <small className="gp-kicker">{term('friends')}</small>
      </div>
      {fx?.kind === 'sent' && (
        <p className="gp-note" key={fx.n} data-fx="sent" role="status" data-testid="idle-gift-note">
          <Seal name={fx.name} className="gp-seal gp-seal-ink" />
          <span className="gp-note-t">{I('gift.sent', { name: fx.name })}</span>
        </p>
      )}
      {v.friends.length === 0 ? (
        <div className="gp-empty" data-kind="friends">
          <span className="gp-empty-art" aria-hidden="true" />
          <small>{I('gift.none')}</small>
        </div>
      ) : (
        <ol className="gp-friends">
          {v.friends.map((f, i) => {
            const why = f.sentToday ? I('err.pair_cap') : v.tinVat < 1 ? I('err.no_tin_vat') : v.sendLeft <= 0 ? I('err.send_cap') : undefined;
            return (
              <li
                key={f.id}
                className="gp-friend tm-mist-rise"
                style={{ '--gp-i': i } as CSSProperties}
                data-active={f.active || undefined}
                data-sent={f.sentToday || undefined}
                data-fx={fx?.kind === 'sent' && fx.to === f.id ? 'sent' : undefined}
                data-testid={'idle-friend-' + f.id}
              >
                <Seal name={f.name} className="gp-seal gp-seal-s" />
                <span className="gp-who">
                  <b>{f.name}</b>
                  <small>
                    {I('gift.lv', { n: f.level })}
                    {f.active && <span className="gp-on">{I('gift.active')}</span>}
                  </small>
                </span>
                {f.sentToday && (
                  <i className="gp-sent" key={'s' + (fx?.to === f.id ? fx.n : 0)} aria-hidden="true">
                    {I('gift.sentMark')}
                  </i>
                )}
                <BrushButton variant="ink" icon="plus" locked={!!why || busy} title={why} onClick={() => send(f.id, f.name)} data-testid={'idle-gift-send-' + f.id}>
                  {I('gift.send')}
                </BrushButton>
              </li>
            );
          })}
        </ol>
      )}
      {err && (
        <p className="idle-note idle-warn gp-err" role="alert">
          {I('err.' + err)}
        </p>
      )}
    </section>
  );
}
