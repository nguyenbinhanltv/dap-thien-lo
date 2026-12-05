import { useEffect, useState, useSyncExternalStore } from 'react';
import { t } from '@dtl/content';
import type { DvModule } from '../../../game/dienvo/modules';
import { moduleLabel } from '../../../game/dienvo/modules';
import type { UndoStack } from '../../../game/dienvo/undo';
import { KnobRow, knobLabel } from './controls';
import { knobMatch } from './num';
import { editKnob, groupsFor, resetGroup, resetKnob, type KnobSource } from './source';
import { inFocus, knobFocus } from './focus';

const LAYERS_GROUP = 'anim.layers';

/** Vẽ lại khi nguồn phát sự kiện (sửa/đặt lại, kể cả từ hoàn tác hay `__dienvo`). */
function useSourceVersion(src: KnobSource | null): number {
  const [v, setV] = useState(0);
  useEffect(() => (src ? src.on(() => setV((n) => n + 1)) : undefined), [src]);
  return v;
}

/**
 * Mục Núm của Thanh tra (DV2-1b): các nhóm của nguồn núm thuộc mô-đun đang mở (lọc theo tiền tố, `groupsFor`), ô tìm không dấu,
 * mỗi nhóm có số núm đã đổi + nút đặt lại cả nhóm. Không có nhóm nào: báo "chưa có núm" (`dienvo-insp-soon`).
 */
export function KnobPanel({ mod, src, undo }: { mod: DvModule; src: KnobSource | null; undo: UndoStack }) {
  useSourceVersion(src);
  const [q, setQ] = useState('');
  // lọc theo lớp xử lý (DV2-2b, chỉ mô-đun Nhân vật): bấm hàng của lớp ở mục "Lớp xử lý"
  const focusRaw = useSyncExternalStore(knobFocus.on, knobFocus.get, knobFocus.get);
  const focus = mod === 'char' ? focusRaw : null;
  // `anim.layers` (bật/tắt lớp) có mục riêng "Lớp xử lý" ngay trên: không lặp ở đây
  const groups = groupsFor(src, mod).filter((g) => g.id !== LAYERS_GROUP && inFocus(focus, g.id));
  const chip = focus && (
    <p className="dv-k-focus" data-testid="dienvo-knob-focus" data-layer={focus.layer}>
      <span>{t('dienvo.layer.focus', { name: t(`dienvo.knob.layers.${focus.layer}`) })}</span>
      <button type="button" onClick={() => knobFocus.set(null)} aria-label={t('dienvo.layer.focus_clear')} title={t('dienvo.layer.focus_clear')} data-testid="dienvo-knob-focus-clear">
        ✕
      </button>
    </p>
  );
  if (focus && (!src || !groups.length))
    return (
      <div className="dv-knobs" data-testid="dienvo-knobs">
        {chip}
        <p className="dv-lib-none">{t('dienvo.layer.no_knobs')}</p>
      </div>
    );
  if (!src || !groups.length)
    return (
      <p className="dv-soon" data-testid="dienvo-insp-soon">
        {t('dienvo.inspect.knobs_soon', { name: moduleLabel(mod) })}
      </p>
    );
  const shown = groups
    .map((g) => ({ g, keys: Object.keys(g.specs).filter((k) => inFocus(focus, g.id, k) && knobMatch(q, knobLabel(g.specs[k]!, k), k, g.id)) }))
    .filter((x) => x.keys.length);
  return (
    <div className="dv-knobs" data-testid="dienvo-knobs">
      {chip}
      <input
        className="dv-search dv-k-search"
        type="search"
        value={q}
        placeholder={t('dienvo.inspect.search')}
        aria-label={t('dienvo.inspect.search')}
        onChange={(e) => setQ(e.currentTarget.value)}
        onKeyDown={(e) => (e.key === 'Escape' ? setQ('') : undefined)}
        data-testid="dienvo-knob-search"
      />
      {shown.map(({ g, keys }) => {
        const dirty = Object.keys(g.specs).filter((k) => src.isDirty(g.id, k)).length;
        return (
          <section key={g.id} className="dv-kg" data-dirty={dirty > 0} data-group={g.id}>
            <header className="dv-kg-h">
              <span className="dv-kg-n">{g.id}</span>
              {dirty > 0 && <small data-testid="dienvo-knob-gdirty">{t('dienvo.inspect.dirty_n', { n: dirty })}</small>}
              <button
                type="button"
                className="dv-k-reset"
                disabled={!dirty}
                title={t('dienvo.inspect.reset_group')}
                aria-label={t('dienvo.inspect.reset_group_of', { name: g.id })}
                onClick={() => resetGroup(src, undo, g)}
                data-testid="dienvo-knob-reset-group"
              >
                ↺
              </button>
            </header>
            {keys.map((k) => (
              <KnobRow
                key={k}
                group={g.id}
                k={k}
                spec={g.specs[k]!}
                value={src.get(g.id, k)}
                dirty={src.isDirty(g.id, k)}
                onEdit={(v) => editKnob(src, undo, g.id, k, v)}
                onCommit={() => undo.seal()}
                onReset={() => resetKnob(src, undo, g.id, k)}
              />
            ))}
          </section>
        );
      })}
      {!shown.length && <p className="dv-lib-none">{t('dienvo.inspect.none')}</p>}
    </div>
  );
}
