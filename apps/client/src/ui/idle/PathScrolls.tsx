import { type ReactNode, useState } from 'react';
import { IDLE_SPECIAL_PATH, IDLE_SPECIAL_UNLOCK_LEVEL, specialPathReady } from '@dtl/shared';
import { t } from '@dtl/content';
import { BrushButton } from '../u2/tm';
import { type IdleApi } from './api';
import { I } from './common';
import { TmArt, pathArtId } from './TmArt';

type ScrollState = 'now' | 'lock' | 'open';

/**
 * Tab Hướng Tu (vòng #C18): mỗi hướng tu là một "cuộn họa" — trục cuộn mực trên/dưới, giấy loang, núi xa vẽ mờ góc phải; ấn chân dung lớn
 * bên trái (chữ đầu tên luôn có, tranh hướng tu nhòe lên trên khi ô atlas tải được, như `.ld-por` #C15), tên thư pháp, một dòng mô tả,
 * trạng thái (đang tu / khóa tới cấp / đủ cấp). Đổi hướng tu (nhận Lâm Thồn) thì thẻ hiện tại dựng lại từ sương và ấn đóng xuống.
 * Hành vi nhận hướng tu giữ nguyên (`api.setPath`, server kiểm cấp).
 */
export function PathScrolls({ api, level, path }: { api: IdleApi; level: number; path: string }) {
  // hướng tu lúc mở tab: khác nó = vừa đổi hướng (thẻ hiện tại dựng lại theo `key`, ấn đóng xuống)
  const [initial] = useState(path);
  return (
    <section className="cu-path" data-testid="idle-path-scrolls">
      <PathScroll key={path} path={path} state="now" stamp={path !== initial} eyebrow={I('cult.path.now')} />
      {path !== IDLE_SPECIAL_PATH && <SpecialPathCard api={api} level={level} path={path} />}
    </section>
  );
}

/** Ấn chân dung: chữ đầu tên (luôn có) dưới tranh hướng tu (chỉ hiện khi ô atlas đã tải); `tag` = dải mực ghi cấp mở dưới ấn. */
function PathSeal({ path, tag }: { path: string; tag?: string }) {
  const name = t('path.' + path + '.name');
  return (
    <span className="cu-scroll-por">
      <span className="cu-scroll-seal">{name.charAt(0)}</span>
      {/* không `round`: tranh `path_*` tự vẽ vành kim + hoa văn ở mép; vành CSS + cắt tròn của `.is-round` thành vòng đôi và cụt hoa văn (#C50) */}
      <TmArt id={pathArtId(path)} size={64} fallback="sword" />
      {tag && <span className="cu-scroll-tag">{tag}</span>}
    </span>
  );
}

function PathScroll({ path, state, eyebrow, tag, stamp, children, ...rest }: { path: string; state: ScrollState; eyebrow: string; tag?: string; stamp?: boolean; children?: ReactNode; 'data-testid'?: string }) {
  return (
    <article className="cu-scroll tm-mist-rise" data-state={state} data-stamp={stamp || undefined} data-testid={rest['data-testid'] ?? 'idle-pathline'}>
      <svg className="cu-scroll-mtn" viewBox="0 0 160 60" aria-hidden="true" preserveAspectRatio="xMaxYMax meet">
        <path className="far" d="M0 60V44Q18 34 34 40T66 26T98 30T128 8T160 18V60Z" />
        <path className="near" d="M30 60V52Q58 40 84 48T128 40T160 44V60Z" />
      </svg>
      <PathSeal path={path} tag={tag} />
      <div className="cu-scroll-b">
        <small className="cu-scroll-eye">{eyebrow}</small>
        <h4 className="cu-scroll-name">{t('path.' + path + '.name')}</h4>
        <p className="cu-scroll-desc">{t('path.' + path + '.desc')}</p>
        {children}
      </div>
    </article>
  );
}

/** Thẻ hướng tu đặc biệt (Tuyệt Thức Kiếm Tu, Lâm Thồn): khóa tới cấp 30, nhận một lần qua `idle.path` (server kiểm cấp). */
function SpecialPathCard({ api, level, path }: { api: IdleApi; level: number; path: string }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(false);
  const ready = specialPathReady({ level, path });
  const take = async () => {
    if (busy || !api.setPath || !ready) return;
    setBusy(true);
    const r = await Promise.resolve(api.setPath(IDLE_SPECIAL_PATH));
    setBusy(false);
    setErr(!r.ok);
  };
  return (
    <PathScroll path={IDLE_SPECIAL_PATH} state={ready ? 'open' : 'lock'} eyebrow={I('cult.special.title')} tag={ready ? undefined : I('up.level', { n: IDLE_SPECIAL_UNLOCK_LEVEL })} data-testid="idle-special-path">
      <div className="cu-scroll-foot">
        <BrushButton disabled={!ready || busy || !api.setPath} onClick={() => void take()} data-testid="idle-special-take">
          {I('cult.special.take')}
        </BrushButton>
      </div>
      <small className="cu-scroll-note">{ready ? I('cult.special.ready') : I('cult.special.locked', { level: IDLE_SPECIAL_UNLOCK_LEVEL })}</small>
      {err && <small className="idle-dim">{I('cult.special.err')}</small>}
    </PathScroll>
  );
}
