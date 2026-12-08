import { type ReactNode, useState } from 'react';
import { IDLE_LT_MODEL, IDLE_LT_UNLOCK_LEVEL, modelUnlocked } from '@dtl/shared';
import { t } from '@dtl/content';
import { BrushButton } from '../u2/tm';
import { type IdleApi } from './api';
import { I } from './common';
import { TmArt, modelArtId, pathArtId } from './TmArt';

type ScrollState = 'now' | 'lock' | 'open';

/**
 * Tab Hướng Tu (vòng #C18): mỗi thẻ là một "cuộn họa" — trục cuộn mực trên/dưới, giấy loang, núi xa vẽ mờ góc phải; ấn chân dung lớn
 * bên trái (chữ đầu tên luôn có, tranh nhòe lên trên khi ô atlas tải được, như `.ld-por` #C15), tên thư pháp, một dòng mô tả, trạng thái.
 * Thẻ đầu là hướng tu đã định (chỉ còn Kiếm tu); thẻ sau là hình Lâm Thồn (08/12: chỉ đổi model, cùng chiêu/Pháp Lệnh/chỉ số với Kiếm tu):
 * mở ở cấp 30, đổi qua lại tự do qua `api.setModel` (server kiểm cấp). Đổi hình thì thẻ dựng lại từ sương và ấn đóng xuống.
 */
export function PathScrolls({ api, level, path, model }: { api: IdleApi; level: number; path: string; model?: string }) {
  // hình lúc mở tab: khác nó = vừa đổi hình (thẻ dựng lại theo `key`, ấn đóng xuống)
  const [initial] = useState(model);
  return (
    <section className="cu-path" data-testid="idle-path-scrolls">
      <PathScroll path={path} state="now" eyebrow={I('cult.path.now')} />
      <ModelCard key={model ?? 'kiem_tu'} api={api} level={level} using={model === IDLE_LT_MODEL} stamp={model !== initial} />
    </section>
  );
}

/** Ấn chân dung: chữ đầu tên (luôn có) dưới tranh (chỉ hiện khi ô atlas đã tải); `tag` = dải mực ghi cấp mở dưới ấn. */
function ScrollSeal({ name, art, tag }: { name: string; art: string; tag?: string }) {
  return (
    <span className="cu-scroll-por">
      <span className="cu-scroll-seal">{name.charAt(0)}</span>
      {/* không `round`: tranh `path_*` tự vẽ vành kim + hoa văn ở mép; vành CSS + cắt tròn của `.is-round` thành vòng đôi và cụt hoa văn (#C50) */}
      <TmArt id={art} size={64} fallback="sword" />
      {tag && <span className="cu-scroll-tag">{tag}</span>}
    </span>
  );
}

function Scroll({ name, desc, art, state, eyebrow, tag, stamp, children, ...rest }: { name: string; desc: string; art: string; state: ScrollState; eyebrow: string; tag?: string; stamp?: boolean; children?: ReactNode; 'data-testid'?: string }) {
  return (
    <article className="cu-scroll tm-mist-rise" data-state={state} data-stamp={stamp || undefined} data-testid={rest['data-testid'] ?? 'idle-pathline'}>
      <svg className="cu-scroll-mtn" viewBox="0 0 160 60" aria-hidden="true" preserveAspectRatio="xMaxYMax meet">
        <path className="far" d="M0 60V44Q18 34 34 40T66 26T98 30T128 8T160 18V60Z" />
        <path className="near" d="M30 60V52Q58 40 84 48T128 40T160 44V60Z" />
      </svg>
      <ScrollSeal name={name} art={art} tag={tag} />
      <div className="cu-scroll-b">
        <small className="cu-scroll-eye">{eyebrow}</small>
        <h4 className="cu-scroll-name">{name}</h4>
        <p className="cu-scroll-desc">{desc}</p>
        {children}
      </div>
    </article>
  );
}

function PathScroll({ path, state, eyebrow }: { path: string; state: ScrollState; eyebrow: string }) {
  return <Scroll name={t('path.' + path + '.name')} desc={t('path.' + path + '.desc')} art={pathArtId(path)} state={state} eyebrow={eyebrow} />;
}

/** Thẻ hình Lâm Thồn: khóa tới cấp 30; đủ cấp thì dùng / về hình Kiếm tu tự do qua `idle.model` (server kiểm cấp, không tốn gì). */
function ModelCard({ api, level, using, stamp }: { api: IdleApi; level: number; using: boolean; stamp: boolean }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(false);
  const ready = modelUnlocked(level, IDLE_LT_MODEL);
  const swap = async () => {
    if (busy || !api.setModel || !ready) return;
    setBusy(true);
    const r = await Promise.resolve(api.setModel(using ? 'kiem_tu' : IDLE_LT_MODEL));
    setBusy(false);
    setErr(!r.ok);
  };
  const note = using ? I('cult.model.using') : ready ? I('cult.model.ready') : I('cult.model.locked', { level: IDLE_LT_UNLOCK_LEVEL });
  return (
    <Scroll
      name={I('cult.model.name')}
      desc={I('cult.model.desc')}
      art={modelArtId(IDLE_LT_MODEL)}
      state={using ? 'now' : ready ? 'open' : 'lock'}
      stamp={stamp}
      eyebrow={I('cult.model.title')}
      tag={ready ? undefined : I('up.level', { n: IDLE_LT_UNLOCK_LEVEL })}
      data-testid="idle-model-card"
    >
      <div className="cu-scroll-foot">
        <BrushButton disabled={!ready || busy || !api.setModel} onClick={() => void swap()} data-testid="idle-model-take">
          {using ? I('cult.model.back') : I('cult.model.take')}
        </BrushButton>
      </div>
      <small className="cu-scroll-note">{note}</small>
      {err && <small className="idle-dim">{I('cult.model.err')}</small>}
    </Scroll>
  );
}
