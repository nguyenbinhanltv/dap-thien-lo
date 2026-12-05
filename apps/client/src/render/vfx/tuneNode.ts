// Hằng số shader chỉnh sống ở phòng tập (DV2-3b): núm số của sổ `tunables()` (base/tune.ts) đưa vào đồ thị TSL.
// - Bản dev CÓ phòng tập (`?dienvo=1`, sổ núm tồn tại): mỗi núm MỘT `uniform` dùng chung cho mọi vật liệu, đổi giá trị khi sổ báo đổi (không tốn gì mỗi khung).
// - Bản build và dev ngoài phòng tập: trả CHÍNH con số, nên đồ thị node y hệt hằng số cũ (không thêm uniform, chuỗi node không đổi); nhánh uniform nằm
//   sau `import.meta.env.DEV` nên bị loại khỏi bundle.
import { renderGroup, uniform } from 'three/tsl';
import { tuneRegistry, type TuneRegistry } from '../../base/tune';

export type KnobUniform = ReturnType<typeof uniform<number>>;

const cache = new Map<string, KnobUniform>();
let offReg: (() => void) | null = null;
let boundReg: TuneRegistry | null = null;

/**
 * Giá trị núm số `key` của nhóm `group` để dựng node TSL (`float(x)`, `.mul(x)`, `step(x, …)` nhận cả số lẫn node). `vals` = object sống `tunables()` trả;
 * `reg` chỉ để test tiêm sổ giả. Gọi lúc DỰNG vật liệu (không mỗi khung).
 */
export function knobNode(group: string, vals: Readonly<Record<string, number>>, key: string, reg: TuneRegistry | null = import.meta.env.DEV ? tuneRegistry : null): number | KnobUniform {
  if (!(import.meta.env.DEV && reg)) return vals[key]!;
  const id = `${group}/${key}`;
  let u = cache.get(id);
  if (!u) {
    // nhóm render: cập nhật một lần mỗi lượt vẽ thay vì mỗi vật thể (~12 vật liệu dùng chung)
    u = uniform(vals[key]!).setGroup(renderGroup);
    u.name = `dvKnob_${group.replace(/\W/g, '_')}_${key}`;
    cache.set(id, u);
  } else {
    // HMR nạp lại module giữ núm qua `internal.add` mà không phát sự kiện: đồng bộ lại khi dựng vật liệu
    u.value = vals[key]!;
  }
  if (boundReg !== reg) {
    offReg?.();
    boundReg = reg;
    offReg = reg.on((g, k) => {
      const x = cache.get(`${g}/${k}`);
      if (x) x.value = reg.get(g, k) as number;
    });
  }
  return u;
}

/** Uniform đã cấp (test). */
export const knobUniforms = (): ReadonlyMap<string, KnobUniform> => cache;

/** Bỏ mọi uniform đã cấp và thôi nghe sổ (test). */
export function resetKnobNodes(): void {
  offReg?.();
  offReg = null;
  boundReg = null;
  cache.clear();
}
