import { useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent } from 'react';
import { t } from '@dtl/content';
import { InkRange, JadeSwitch } from '../../u2/tm';
import { FINE, PALETTE, clampNum, fmtVal, hexOf, palOf, parseNum, scrubValue, snap, stepOf } from './num';
import { kindOf, type KnobSpec, type KnobVal } from './source';

// Bộ điều khiển chuẩn của Thanh tra (DV2-1b): số (thanh trượt + ô số + kéo nhãn, Shift = tinh), màu (chỉ bảng màu dự án),
// danh sách, bật/tắt, vec3; hàng núm có chấm kim "đã đổi" + nút đặt lại. Mọi lần sửa đi qua `onEdit` (gộp hoàn tác), kết thúc cử chỉ gọi `onCommit`.

export interface FieldProps<V extends KnobVal = KnobVal> {
  spec: KnobSpec;
  value: V;
  /** Sửa (có thể gọi liên tục khi kéo; các lần liên tục gộp một bước hoàn tác). */
  onEdit(v: V): void;
  /** Kết thúc cử chỉ (thả chuột, Enter, rời ô): niêm bước hoàn tác. */
  onCommit(): void;
  label: string;
  id: string;
}

/** Kéo chuột trên nhãn để chỉnh nhanh: mỗi 4 px một bước, Shift = 1/10 bước. Bấm không kéo = vào ô số như nhãn thường. */
function useScrub(spec: KnobSpec, value: number, onEdit: (v: number) => void, onCommit: () => void) {
  const drag = useRef<{ x: number; v: number; id: number } | null>(null);
  // vừa kéo xong: bỏ cú click của nhãn (không nhảy tiêu điểm vào ô số, để Ctrl+Z vẫn là hoàn tác của Thanh tra)
  const moved = useRef(false);
  return {
    onClick(e: MouseEvent<HTMLElement>) {
      if (moved.current) e.preventDefault();
      moved.current = false;
    },
    onPointerDown(e: PointerEvent<HTMLElement>) {
      if (e.button !== 0) return;
      e.preventDefault();
      e.currentTarget.setPointerCapture?.(e.pointerId);
      drag.current = { x: e.clientX, v: value, id: e.pointerId };
      moved.current = false;
    },
    onPointerMove(e: PointerEvent<HTMLElement>) {
      const d = drag.current;
      if (!d || d.id !== e.pointerId) return;
      const v = scrubValue(spec, d.v, e.clientX - d.x, e.shiftKey);
      if (Math.abs(e.clientX - d.x) > 2) moved.current = true;
      if (v !== value) onEdit(v);
    },
    onPointerUp(e: PointerEvent<HTMLElement>) {
      if (!drag.current) return;
      drag.current = null;
      e.currentTarget.releasePointerCapture?.(e.pointerId);
      onCommit();
    },
  };
}

/** Ô số: gõ rồi Enter/rời ô thì áp (kẹp min/max), Esc bỏ; ↑/↓ một bước (Shift = 1/10). */
function NumInput({ spec, value, onEdit, onCommit, id, label }: FieldProps<number>) {
  const [draft, setDraft] = useState<string | null>(null);
  const apply = (): void => {
    if (draft === null) return;
    const v = parseNum(draft);
    setDraft(null);
    if (v !== null) onEdit(clampNum(spec, v));
    onCommit();
  };
  const onKey = (e: KeyboardEvent<HTMLInputElement>): void => {
    if (e.key === 'Enter') {
      apply();
      e.currentTarget.select();
    } else if (e.key === 'Escape') {
      setDraft(null);
      e.currentTarget.blur();
    } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
      const st = stepOf(spec) * (e.shiftKey ? FINE : 1);
      setDraft(null);
      onEdit(snap(spec, value + (e.key === 'ArrowUp' ? st : -st), st));
    }
  };
  return (
    <input
      id={id}
      className="dv-k-num"
      inputMode="decimal"
      aria-label={label}
      value={draft ?? fmtVal(spec, value)}
      onChange={(e) => setDraft(e.currentTarget.value)}
      onFocus={(e) => e.currentTarget.select()}
      onBlur={apply}
      onKeyDown={onKey}
      onKeyUp={(e) => (e.key === 'ArrowUp' || e.key === 'ArrowDown' ? onCommit() : undefined)}
      data-testid="dienvo-knob-num"
    />
  );
}

export function NumField(p: FieldProps<number>) {
  const { spec, value, onEdit, onCommit, label, id } = p;
  const scrub = useScrub(spec, value, onEdit, onCommit);
  const ranged = spec.min !== undefined && spec.max !== undefined;
  return (
    <>
      <label htmlFor={id} className="dv-k-l" data-scrub="true" title={t('dienvo.inspect.scrub_hint')} {...scrub}>
        {label}
      </label>
      <span className="dv-k-c">
        {ranged && (
          <InkRange
            className="dv-k-range"
            min={spec.min}
            max={spec.max}
            step={stepOf(spec)}
            value={value}
            aria-label={label}
            tabIndex={-1}
            onChange={(e) => onEdit(Number(e.currentTarget.value))}
            onPointerUp={onCommit}
            onKeyUp={onCommit}
          />
        )}
        <NumInput {...p} />
        {spec.unit && <small className="dv-k-unit">{spec.unit}</small>}
      </span>
    </>
  );
}

const AXES = ['x', 'y', 'z'] as const;

function AxisNum({ spec, value, i, onAxis, onCommit, id, label }: { spec: KnobSpec; value: number; i: number; onAxis(i: number, v: number): void; onCommit(): void; id: string; label: string }) {
  const edit = (v: number): void => onAxis(i, v);
  const scrub = useScrub(spec, value, edit, onCommit);
  const ax = AXES[i]!;
  return (
    <span className="dv-k-ax">
      <label htmlFor={`${id}-${ax}`} data-scrub="true" title={t('dienvo.inspect.scrub_hint')} {...scrub}>
        {ax.toUpperCase()}
      </label>
      <NumInput spec={spec} value={value} onEdit={edit} onCommit={onCommit} id={`${id}-${ax}`} label={`${label} ${ax.toUpperCase()}`} />
    </span>
  );
}

export function Vec3Field({ spec, value, onEdit, onCommit, label, id }: FieldProps<readonly [number, number, number]>) {
  const onAxis = (i: number, v: number): void => {
    const n = [value[0], value[1], value[2]] as [number, number, number];
    n[i] = v;
    onEdit(n);
  };
  return (
    <>
      <span className="dv-k-l">{label}</span>
      <span className="dv-k-c dv-k-vec">
        {value.map((v, i) => (
          <AxisNum key={AXES[i]} spec={spec} value={v} i={i} onAxis={onAxis} onCommit={onCommit} id={id} label={label} />
        ))}
        {spec.unit && <small className="dv-k-unit">{spec.unit}</small>}
      </span>
    </>
  );
}

/** Màu: chỉ chọn trong bảng màu dự án (assets/palette.json); giá trị ngoài bảng (giá trị gốc trong code) vẫn hiện, ghi "ngoài bảng". */
export function ColorField({ value, onEdit, onCommit, label, id }: FieldProps<number>) {
  const [open, setOpen] = useState(false);
  const cur = palOf(value);
  return (
    <>
      <span className="dv-k-l">{label}</span>
      <span className="dv-k-c dv-k-color">
        <button type="button" id={id} className="dv-k-sw" aria-expanded={open} aria-label={label} onClick={() => setOpen((o) => !o)} data-testid="dienvo-knob-color">
          <i style={{ background: hexOf(value) }} aria-hidden="true" />
          <span>{cur ? cur.id : `${hexOf(value)} · ${t('dienvo.inspect.color_off')}`}</span>
        </button>
        {open && (
          <span className="dv-k-pal" role="listbox" aria-label={t('dienvo.inspect.color_pick')}>
            {PALETTE.map((c) => (
              <button
                key={c.id}
                type="button"
                role="option"
                aria-selected={c.value === value}
                title={`${c.id} ${c.hex}`}
                style={{ background: c.hex }}
                onClick={() => {
                  onEdit(c.value);
                  onCommit();
                  setOpen(false);
                }}
              />
            ))}
          </span>
        )}
      </span>
    </>
  );
}

/** `optionLabel` (tùy chọn): nhãn hiển thị của từng lựa chọn (mặc định là chính giá trị). */
export function EnumField({ spec, value, onEdit, onCommit, label, id, optionLabel }: FieldProps<string> & { optionLabel?: (o: string) => string }) {
  return (
    <>
      <label htmlFor={id} className="dv-k-l">
        {label}
      </label>
      <span className="dv-k-c">
        <select
          id={id}
          className="dv-k-sel"
          value={value}
          onChange={(e) => {
            onEdit(e.currentTarget.value);
            onCommit();
          }}
        >
          {(spec.options ?? [value]).map((o) => (
            <option key={o} value={o}>
              {optionLabel ? optionLabel(o) : o}
            </option>
          ))}
        </select>
      </span>
    </>
  );
}

export function BoolField({ value, onEdit, onCommit, label, id }: FieldProps<boolean>) {
  return (
    <>
      <label htmlFor={id} className="dv-k-l">
        {label}
      </label>
      <span className="dv-k-c">
        <JadeSwitch
          id={id}
          className="dv-k-sw-b"
          checked={value}
          onChange={(e) => {
            onEdit(e.currentTarget.checked);
            onCommit();
          }}
        />
      </span>
    </>
  );
}

/** Nhãn núm: khóa i18n của spec (`dienvo.knob.*`) nếu có, không thì tên khóa. */
export const knobLabel = (spec: KnobSpec, key: string): string => (spec.label ? t(spec.label) : key);

/** Một hàng núm: điều khiển theo loại + chấm kim "đã đổi" + nút đặt lại (chỉ hiện khi đã đổi). */
export function KnobRow({
  group,
  k,
  spec,
  value,
  dirty,
  onEdit,
  onCommit,
  onReset,
}: {
  group: string;
  k: string;
  spec: KnobSpec;
  value: KnobVal;
  dirty: boolean;
  onEdit(v: KnobVal): void;
  onCommit(): void;
  onReset(): void;
}) {
  const id = `dv-k-${group}-${k}`.replace(/[^a-zA-Z0-9_-]/g, '_');
  const label = knobLabel(spec, k);
  const kind = kindOf(spec);
  const common = { spec, onCommit, label, id };
  return (
    <div className="dv-k" data-dirty={dirty} data-kind={kind} data-knob={`${group}/${k}`} data-testid="dienvo-knob">
      {kind === 'bool' ? (
        <BoolField {...common} value={value as boolean} onEdit={onEdit} />
      ) : kind === 'enum' ? (
        <EnumField {...common} value={String(value)} onEdit={onEdit} />
      ) : kind === 'color' ? (
        <ColorField {...common} value={value as number} onEdit={onEdit} />
      ) : kind === 'vec3' ? (
        <Vec3Field {...common} value={value as readonly [number, number, number]} onEdit={onEdit} />
      ) : (
        <NumField {...common} value={value as number} onEdit={onEdit} />
      )}
      <span className="dv-k-end">
        {dirty && (
          <>
            <i className="dv-k-dot" title={t('dienvo.inspect.dirty')} aria-label={t('dienvo.inspect.dirty')} role="img" data-testid="dienvo-knob-dirty" />
            <button type="button" className="dv-k-reset" title={t('dienvo.inspect.reset')} aria-label={t('dienvo.inspect.reset_one', { name: label })} onClick={onReset} data-testid="dienvo-knob-reset">
              ↺
            </button>
          </>
        )}
      </span>
    </div>
  );
}
