import { useEffect, useState } from 'react';
import { t } from '@dtl/content';
import { BrushButton } from '../u2/tm';
import type { Scene } from '../../game/dienvo/scene';
import { clearLayers, isLayerOff, isScreenOff, layersOf, scopeLayers, setLayerOff, setScreenOff, timelineIdsOf } from '../../game/dienvo/layers';

/** Nhóm Lớp VFX: chọn timeline của chiêu đang thử, tắt từng lớp (sự kiện) hoặc mọi hiệu ứng lên màn hình; áp từ lần phát kế (bấm Phát lại). */
export function LayersGroup({ scene, restart }: { scene: Scene; restart: () => void }) {
  const [, bump] = useState(0);
  const skill = scene.s.skill;
  const ids = skill ? timelineIdsOf(skill) : [];
  const [tl, setTl] = useState('');
  useEffect(() => scene.onChange(() => bump((n) => n + 1)), [scene]);
  // rời nhóm (thu gọn bảng, đóng phòng tập) thì bật lại mọi lớp: lớp đã tắt không được kéo sang việc khác
  useEffect(() => () => clearLayers(), []);
  useEffect(() => {
    setTl(ids[0] ?? '');
    clearLayers();
    scopeLayers(ids[0] ?? null);
  }, [skill, scene.s.arena]);
  const rows = tl ? layersOf(tl) : [];
  const toggle = (idx: number): void => {
    setLayerOff(idx, !isLayerOff(idx));
    bump((n) => n + 1);
  };
  return (
    <section className="dv-group" data-testid="dienvo-layers">
      <h4>{t('dienvo.layers.title')}</h4>
      {!skill && <p className="dv-hint">{t('dienvo.layers.pick')}</p>}
      {skill && ids.length === 0 && <p className="dv-hint">{t('dienvo.layers.none')}</p>}
      {ids.length > 0 && (
        <>
          <select className="dv-wide" value={tl} onChange={(e) => { clearLayers(); scopeLayers(e.target.value); setTl(e.target.value); }} data-testid="dienvo-layers-tl">
            {ids.map((id) => (
              <option key={id} value={id}>
                {id}
              </option>
            ))}
          </select>
          <div className="dv-row">
            <BrushButton size="s" variant="ink" selected={isScreenOff()} onClick={() => { setScreenOff(!isScreenOff()); bump((n) => n + 1); }} data-testid="dienvo-layers-screen">
              {t('dienvo.layers.screen')}
            </BrushButton>
            <BrushButton size="s" variant="text" onClick={() => { clearLayers(); bump((n) => n + 1); }} data-testid="dienvo-layers-clear">
              {t('dienvo.layers.clear')}
            </BrushButton>
            <BrushButton size="s" variant="gold" onClick={restart} data-testid="dienvo-layers-apply">
              {t('dienvo.layers.apply')}
            </BrushButton>
          </div>
          <ul className="dv-layers" data-testid="dienvo-layers-list">
            {rows.map((r) => (
              <li key={r.idx}>
                <label>
                  <input type="checkbox" checked={!isLayerOff(r.idx)} onChange={() => toggle(r.idx)} data-testid={`dienvo-layer-${r.idx}`} />
                  <span>{`${r.idx} · ${r.type} · ${r.t.toFixed(2)}s`}</span>
                </label>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
