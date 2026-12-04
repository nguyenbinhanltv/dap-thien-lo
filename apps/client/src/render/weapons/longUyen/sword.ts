// "Âm Dương Long Uyên Kiếm": kiếm Kiếm tu (PR4), bản TSL của kiếm thủ tục người dùng gửi (4 phong cách). Một thanh = một `THREE.Group` 5 lưới
// (lưỡi, thân gộp, đĩa thái cực, hào quang, hạt) = 5 draw call; hình học + vật liệu dùng chung mọi thanh, tham số riêng nằm ở `userData` từng lưới.
// Quy ước gắn như mọi kiếm của game (`game/character/swordModel.ts`): đốc Y = 0, mũi +Y, dài `LONG_UYEN_LEN` × `lenK`.
//
// API cho PR9 (thái cực trận + tung chiêu 3 pha):
//   const lu = longUyenOf(obj)            // thanh kiếm gắn trên nhân vật (hoặc `SkinnedPlayer.longUyen`)
//   lu.setCharge(0..1)                    // tụ lực: phù văn/viền sáng, thái cực hộ thủ quay nhanh, hào quang + hạt đậm
//   lu.style                              // phong cách THỰC của thanh này (kiếm của mình theo Cài đặt, kiếm người khác luôn `thuymac`)
//   lu.setOwn(true)                       // đánh dấu kiếm của nhân vật mình (EntityManager gọi cho người chơi cục bộ + bản xem trước)
import * as THREE from 'three/webgpu';
import { LONG_UYEN_INFO, auraGeometry, bladeGeometry, bodyGeometry, emblemGeometry, motesGeometry } from './geometry';
import { longUyenMaterials, longUyenStyleFor } from './materials';
import type { LongUyenStyleKey } from './styles';

export { LONG_UYEN_INFO, LONG_UYEN_LEN } from './geometry';
export { getLongUyenStyle, longUyenStyleFor, setLongUyenStyle } from './materials';
export { DEFAULT_LONG_UYEN_STYLE, LONG_UYEN_STYLES, LONG_UYEN_STYLE_KEYS, isLongUyenStyle, type LongUyenStyle, type LongUyenStyleKey } from './styles';

interface Geos {
  blade: THREE.BufferGeometry;
  body: THREE.BufferGeometry;
  emblem: THREE.BufferGeometry;
  aura: THREE.BufferGeometry;
  motes: THREE.BufferGeometry;
}
let geos: Geos | null = null;
function sharedGeos(): Geos {
  geos ??= { blade: bladeGeometry(), body: bodyGeometry(), emblem: emblemGeometry(), aura: auraGeometry(), motes: motesGeometry() };
  return geos;
}

/** Gốc thanh → thanh (WeakMap, không để trong `userData`: `Object3D.clone` sao chép userData bằng JSON nên tham chiếu vòng sẽ ném lỗi). */
const OWNER = new WeakMap<THREE.Object3D, LongUyenSword>();

/** Tốc độ hiện/ẩn hào quang + hạt khi rút/tra kiếm (đơn vị độ hiện mỗi giây). */
const FADE_RATE = 4;
/** Tốc độ xoay thêm của thái cực hộ thủ ở charge = 1 (rad/s; bản nguồn 0,75 + 3,2·charge). */
const SPIN_BOOST = 3.2;
/** Hệ số bám tăng tốc & giảm tốc quán tính (s⁻¹) cho đĩa thái cực hộ thủ khi tụ lực / xả chiêu. */
const SPIN_ACCEL = 11;
const SPIN_DECAY = 3.6;

export class LongUyenSword {
  readonly root = new THREE.Group();
  /** Số đo (m) sau `lenK`, theo quy ước `BladeInfo`. */
  readonly info: { len: number; grip: number; guard: number; bladeStart: number };
  private meshes: THREE.Mesh[];
  private fx: THREE.Mesh[];
  private chargeV = 0;
  private spin = 0;
  private spinVel = 0;
  private fade = 1;
  private drawn = true;
  private own = false;

  constructor(lenK = 1) {
    const g = sharedGeos();
    const m = longUyenMaterials();
    const mk = (geo: THREE.BufferGeometry, mat: THREE.Material, name: string, order = 0): THREE.Mesh => {
      const mesh = new THREE.Mesh(geo, mat);
      mesh.name = name;
      mesh.frustumCulled = false;
      mesh.renderOrder = order;
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      return mesh;
    };
    const blade = mk(g.blade, m.blade, 'long-uyen-blade');
    const body = mk(g.body, m.body, 'long-uyen-body');
    const emblem = mk(g.emblem, m.emblem, 'long-uyen-emblem');
    const aura = mk(g.aura, m.aura, 'long-uyen-aura', 2);
    const motes = mk(g.motes, m.motes, 'long-uyen-motes', 3);
    this.meshes = [blade, body, emblem, aura, motes];
    this.fx = [aura, motes];
    this.root.name = 'long-uyen';
    this.root.add(...this.meshes);
    this.root.scale.setScalar(lenK);
    OWNER.set(this.root, this);
    this.info = { len: LONG_UYEN_INFO.len * lenK, grip: LONG_UYEN_INFO.grip * lenK, guard: LONG_UYEN_INFO.guard * lenK, bladeStart: LONG_UYEN_INFO.bladeStart * lenK };
    this.write();
  }

  get charge(): number {
    return this.chargeV;
  }

  /** Tụ lực 0..1 (PR9 điều khiển theo pha chiêu; 0 = nghỉ). */
  setCharge(v: number): void {
    this.chargeV = Math.min(1, Math.max(0, Number.isFinite(v) ? v : 0));
    this.write();
  }

  /** Kiếm của nhân vật mình: dùng phong cách ở Cài đặt; mặc định false = phong cách `thuymac` (đối thủ, người khác). */
  setOwn(on: boolean): void {
    if (this.own === on) return;
    this.own = on;
    this.write();
  }

  get isOwn(): boolean {
    return this.own;
  }

  /** Phong cách thực đang vẽ thanh này (cho VFX chiêu cùng màu kiếm). */
  get style(): LongUyenStyleKey {
    return longUyenStyleFor(this.own);
  }

  /** Kiếm trong tay (hào quang + hạt hiện) hay tra trên lưng (tắt dần, ẩn hẳn để không tốn draw call). */
  setDrawn(on: boolean): void {
    this.drawn = on;
  }

  /** Mỗi khung: tích phân pha xoay thái cực có quán tính mượt theo charge, mờ dần hào quang bằng đường cong smoothstep khi rút/tra. */
  update(dt: number): void {
    const d = Math.min(Math.max(dt, 0), 0.1);
    const targetVel = SPIN_BOOST * this.chargeV;
    const rate = targetVel >= this.spinVel ? SPIN_ACCEL : SPIN_DECAY;
    this.spinVel += (targetVel - this.spinVel) * (1 - Math.exp(-d * rate));
    if (this.spinVel < 1e-4) this.spinVel = 0;
    this.spin = (this.spin + d * this.spinVel) % (Math.PI * 2);
    const target = this.drawn || this.chargeV > 0 ? 1 : 0;
    this.fade = target > this.fade ? Math.min(target, this.fade + d * FADE_RATE) : Math.max(target, this.fade - d * FADE_RATE);
    for (const f of this.fx) f.visible = this.fade > 0.001;
    this.write();
  }

  private write(): void {
    const easedFade = this.fade * this.fade * (3 - 2 * this.fade);
    for (const mesh of this.meshes) {
      mesh.userData.luCharge = this.chargeV;
      mesh.userData.luSpin = this.spin;
      mesh.userData.luFade = easedFade;
      mesh.userData.luOwn = this.own ? 1 : 0;
    }
  }

  /** Gỡ khỏi cảnh. Hình học + vật liệu dùng chung (không giải phóng ở đây). */
  dispose(): void {
    this.root.removeFromParent();
    OWNER.delete(this.root);
  }
}

export function createLongUyen(lenK = 1): LongUyenSword {
  return new LongUyenSword(lenK);
}

/** Thanh Long Uyên của một Object3D (gốc thanh kiếm hoặc bất kỳ con nào bên trong; null nếu không phải). */
export function longUyenOf(o: THREE.Object3D | null | undefined): LongUyenSword | null {
  for (let p = o; p; p = p.parent) {
    const lu = OWNER.get(p);
    if (lu) return lu;
  }
  return null;
}
