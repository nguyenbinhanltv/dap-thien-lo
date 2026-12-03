// Thủy Mặc: phản ứng trúng đòn của nhân vật/quái = mực thấm vào từ VIỀN thân rồi rút ra theo nhiễu, thân tối đi nhẹ; chí mạng thêm sợi kim tuyến ở mép mực.
// Thay cho chớp phẳng (đổi material sang màu be một màu) vốn xóa hết chất liệu và lấn hình nhân vật trên giấy. Không đỏ, không phát quang mạnh,
// không thêm draw call: một uniform theo TỪNG VẬT THỂ (`onObjectUpdate` đọc `mesh.userData`), nên material dùng chung giữa nhiều con vẫn chớp riêng.
import { color, float, Fn, If, mix, mx_noise_float, normalView, output, positionLocal, positionViewDirection, smoothstep, uniform, vec4 } from 'three/tsl';
import type * as THREE from 'three/webgpu';
import { THUYMAC } from './env';

/** Thời gian mực rút hết (giây). Ngắn để đòn dồn dập không phủ thân liên tục. */
export const TM_HURT_DUR = 0.22;
/** Khóa trên `mesh.userData`: mức trúng đòn 0..1 và cờ chí mạng (0/1). */
export const TM_HURT_KEY = 'tmHurt';
export const TM_HURT_CRIT_KEY = 'tmHurtCrit';
/** Độ tối thân tối đa (tỉ lệ bớt) và độ phủ tối đa của mực ở viền. */
export const TM_HURT_DARKEN = 0.2;
export const TM_HURT_INK = 0.78;

/** Mức trúng đòn từ thời gian còn lại (hàm thuần, khớp `HitReact`): 1 lúc vừa trúng, tắt tuyến tính về 0. */
export function tmHurtLevel(left: number): number {
  return Math.min(1, Math.max(0, left / TM_HURT_DUR));
}

type ObjFrame = { object?: THREE.Object3D | null };
const hurtU = uniform(0).onObjectUpdate(({ object }: ObjFrame) => (object?.userData[TM_HURT_KEY] as number | undefined) ?? 0);
const critU = uniform(0).onObjectUpdate(({ object }: ObjFrame) => (object?.userData[TM_HURT_CRIT_KEY] as number | undefined) ?? 0);

/** Khóa trên `material.userData`: material đã gắn lớp mực (khác khóa mức trên mesh). */
export const TM_HURT_PATCHED = 'tmHurtPatched';

/** Material đã gắn `tmHurtInk` chưa (để `HitReact` chọn chớp mực hay đổi material). */
export function hasTmHurt(m: THREE.Material | THREE.Material[] | null | undefined): boolean {
  return !!m && !Array.isArray(m) && m.userData[TM_HURT_PATCHED] === true;
}

/**
 * Gắn lớp mực trúng đòn vào material (gọi một lần lúc dựng, trước lần vẽ đầu). Bọc `output` nên giữ nguyên ánh sáng/viền sáng/`emissiveNode` sẵn có;
 * khi mức = 0 trả nguyên `output` (nhánh `If` theo uniform của lần vẽ: không tính nhiễu lúc không trúng đòn).
 * `height`: chiều cao thân theo đơn vị của model, để hạt nhiễu cùng cỡ (~1/7 thân) bất kể asset dựng theo đơn vị nào.
 * Lưu ý: bọc `outputNode` đã có (gọi SAU các lớp khác như `tmBossReadable`); đừng gọi cùng `toonBands*` (hàm đó cũng ghi `outputNode`).
 */
export function tmHurtInk<M extends THREE.NodeMaterial>(m: M, height = 1): M {
  if (m.userData[TM_HURT_PATCHED]) return m;
  const h = hurtU;
  const freq = 7 / Math.max(0.05, height);
  // Bọc `outputNode` sẵn có (vd. lớp đọc rõ của boss, `bossRead.ts`) nếu đã gắn, không thì kết quả chiếu sáng `output`.
  const src = (m.outputNode as typeof output | null) ?? output;
  const ink = Fn(() => {
    const col = src.rgb.toVar();
    If(h.greaterThan(0), () => {
      const fres = float(1).sub(normalView.dot(positionViewDirection).abs().clamp(0, 1));
      // Nhiễu theo không gian model (bám thân khi chạy): mép mực loang chứ không thành vành tròn đều.
      const n = mx_noise_float(positionLocal.mul(freq)).mul(0.5).add(0.5);
      const v = fres.mul(0.9).add(n.mul(0.35));
      // Vừa trúng: mực ăn vào dải viền rộng (fres ≳ 0,3, camera iso nhìn từ trên nên viền thân hẹp); rút dần ra mép rồi biến mất theo hạt nhiễu
      // (ngưỡng trượt, không cắt alpha cứng).
      const thr = float(1.02).sub(h.mul(0.58));
      const inkRaw = smoothstep(thr, thr.add(0.1), v);
      const amt = inkRaw.mul(h.mul(3).min(1)).mul(TM_HURT_INK);
      // Kim tuyến: dải mảnh ngay trong mép mực, chỉ khi chí mạng (trước đây chí mạng chớp vàng cả thân).
      const gold = smoothstep(thr.sub(0.05), thr, v).sub(inkRaw).max(0).mul(critU).mul(h).mul(0.6);
      const body = col.mul(float(1).sub(h.mul(TM_HURT_DARKEN)));
      col.assign(mix(body, color(THUYMAC.ink), amt).add(color(THUYMAC.gold).mul(gold)));
    });
    return col;
  });
  m.outputNode = vec4(ink(), src.a);
  m.userData[TM_HURT_PATCHED] = true;
  m.needsUpdate = true;
  return m;
}
