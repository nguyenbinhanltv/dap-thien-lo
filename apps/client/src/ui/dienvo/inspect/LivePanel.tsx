import { useEffect, useState } from 'react';
import { t } from '@dtl/content';
import { BrushButton } from '../../u2/tm';
import { sourcesOf, type LiveData } from '../../../game/dienvo/liveData';
import type { DvSel } from '../../../game/dienvo/selection';

const fileName = (p: string): string => p.slice(p.lastIndexOf('/') + 1);

function LiveRow({ live, path }: { live: LiveData; path: string }) {
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const n = live.doc(path) ? live.patches(path).length : 0;
  const save = (): void => {
    setBusy(true);
    void live
      .save(path)
      .then((r) => setMsg(r.ok ? (r.unchanged ? t('dienvo.live.unchanged') : t('dienvo.live.saved', { file: fileName(path) })) : t('dienvo.live.err', { err: r.err ?? '' })))
      .finally(() => setBusy(false));
  };
  return (
    <li className="dv-live-row" data-testid="dienvo-live-row" data-path={path} data-n={n}>
      <span className="dv-live-f" title={path}>
        {fileName(path)}
        <small>{n ? t('dienvo.live.n', { n }) : t('dienvo.live.clean')}</small>
      </span>
      <BrushButton size="s" variant="text" disabled={!n || busy} onClick={save} data-testid="dienvo-live-save">
        {t('dienvo.live.save')}
      </BrushButton>
      <button type="button" className="dv-k-reset" disabled={!n || busy} title={t('dienvo.live.revert')} aria-label={t('dienvo.live.revert')} onClick={() => live.revert(path)} data-testid="dienvo-live-revert">
        ↺
      </button>
      {msg && (
        <small className="dv-live-msg" role="status">
          {msg}
        </small>
      )}
    </li>
  );
}

/**
 * Dòng "Lưu vào JSON" của Thanh tra (DV2-1c): CHỈ hiện khi đối tượng đang chọn đến từ file JSON nạp lại tức thì được (chiêu → timeline
 * FX `data/fx/<id>.json`, `sourcesOf` ở game/dienvo/liveData.ts). Mỗi file: số thay đổi sống chưa lưu, Lưu (ghi qua cổng dev
 * `/__dienvo/json`, chỉ máy này) và Hoàn lại.
 */
export function LivePanel({ live, sel }: { live: LiveData; sel: DvSel | null }) {
  const [, bump] = useState(0);
  useEffect(() => live.on(() => bump((x) => x + 1)), [live]);
  const paths = sourcesOf(sel);
  if (!paths.length) return null;
  return (
    <section className="dv-live" aria-label={t('dienvo.live.title')} data-testid="dienvo-live">
      <h4 className="dv-ps-h">{t('dienvo.live.title')}</h4>
      <ul>
        {paths.map((p) => (
          <LiveRow key={p} live={live} path={p} />
        ))}
      </ul>
      <p className="dv-hint">{t('dienvo.live.hint')}</p>
    </section>
  );
}
