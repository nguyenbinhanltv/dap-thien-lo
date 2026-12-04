// Tóe mực khi quái lính chết (Biển Quái, polish #C21): MỘT draw call cho mọi vết mực sát đất của cả bầy. Mỗi bản thể là một tấm nằm trên mặt đất:
//  - vết loang (`stretch` < 1,5): chấm mực tròn mép nhòe, loang nhanh từ tâm ra (0,1–0,3 s) rồi đọng; mép đậm như mực nước khô (vành cà phê), vài giọt
//    vệ tinh quanh mép, ánh ướt giấy trắng rất nhẹ ở mép đang loang lúc mới tóe; cuối đời rã theo nhiễu (không cắt đột ngột);
//  - sợi mực văng (`stretch` ≥ 1,5, chỉ ở loạt chết ≥ `INK_SPLAT.waveMin` trong một bước): nét mảnh thon dần từ gốc ra, chạy dọc hướng bật lùi, đầu có giọt.
// Chỉ mực / xám (đỏ cam là của địch), trộn thường, không bloom. Vào mặt nạ VFX của Họa Cảnh CHỈ ở điểm ảnh có mực (alphaTest bỏ phần trong suốt của
// tấm), nên Kuwahara không nhòe vết tròn thành vệt cọ tam giác mà mặt nạ cũng không phủ cả ô vuông. Tấm nghiêng theo dốc sân ở tâm vết + nhấc 6 cm.
// Vẽ TRƯỚC bóng bầy (`renderOrder` −6), kiểm độ sâu, không ghi độ sâu: quái sống (đục) luôn đè lên vết; dấu đọc trận của địch (`CrowdMarks`) vẽ sau,
// không kiểm độ sâu nên không bao giờ bị che.
// Bộ đệm vòng cấp một lần theo `capacity` (máy yếu ít hơn): sinh chỉ ghi 10 số vào chỗ cũ nhất, thời gian tính trên GPU bằng một uniform, nên mỗi khung
// không ghi mảng nào; chỉ tải bộ đệm lên GPU ở khung có vết mới. Không cấp phát mỗi lần chết.
import * as THREE from 'three/webgpu';
import { abs, attribute, color, cos, exp, float, max, mix, positionLocal, pow, sin, smoothstep, step, uniform, uv, vec2, vec3 } from 'three/tsl';
import { markVfxMask } from '../post';
import { vnoise } from '../vfx/common';

export const INK_SPLAT = {
  /** Sức chứa bộ đệm vòng (desktop / máy yếu). */
  cap: 192,
  capLow: 56,
  /** Số vết loang tối đa sinh trong MỘT bước mô phỏng (loạt chết lớn): con thứ sau bỏ, sân đã đủ mực. */
  perStep: 48,
  perStepLow: 14,
  /** Máy yếu chỉ tóe mực cho một trong bấy nhiêu con chết (bộ đệm nhỏ: ~50 con chết / giây ở 150 lính vẫn không ghi đè vết còn đang hiện). */
  everyLow: 2,
  /** Loạt chết từ bấy nhiêu con trong một bước thì văng sợi mực; số sợi (desktop / máy yếu). */
  waveMin: 10,
  strands: 4,
  strandsLow: 2,
  /** Đời vết loang / sợi mực (giây): giữ ngắn để sân không thành bãi mực làm quái lính mực khó đọc. */
  life: 1.9,
  lifeStrand: 1.4,
  /** Vết hiện trễ bấy nhiêu giây sau đòn chết: lúc xác đổ xuống và bắt đầu tan mực (`MINION_FX.dissolveFrom` × `dieSec` ≈ 0,19 s). */
  delay: 0.12,
  /** Tâm vết dời theo hướng bật lùi (m): xác trượt ≈ 0,93 m (`knock / knockDamp`). */
  slide: 0.5,
  /** Nửa cạnh tấm vết loang (m); thân mực chiếm 0,6–0,9 của nửa cạnh. Lệch cỡ ngẫu nhiên ±`rJit`. */
  r: 1.15,
  rJit: 0.22,
  /** Sợi mực: dài (m, nửa chiều dài tấm), nửa bề ngang (m). */
  strandLen: 1.1,
  strandLenJit: 0.5,
  strandHalfW: 0.16,
  /** Bộ đệm đầy: chỗ cũ nhất phải sinh ít nhất bấy nhiêu giây (đã vào pha rã, từ 45 % đời) mới bị ghi đè; non hơn thì bỏ vết mới. */
  minAge: 0.9,
  /** Nhấc tấm khỏi mặt tiếp xúc (m): sân là lưới tam giác, mặt phẳng tiếp xúc lệch vài cm ở mép tấm. */
  lift: 0.06,
  /** Độ đậm chung (0..1). */
  opacity: 0.72,
  /** Tóe mực nhỏ ở chỗ kiếm mưa của Thiên Kiếm Vũ cắm đất (#C25, `stamp`): nửa cạnh tấm (m), lệch cỡ ±`stampJit`. */
  stampR: 0.85,
  stampJit: 0.15,
} as const;

export interface InkSplatsOpts {
  /** Máy yếu (preset thấp): bộ đệm nhỏ hơn, ít vết mỗi bước, ít sợi. */
  low: boolean;
  /** Mực (sRGB) và giấy (ánh ướt lúc mới tóe). */
  ink: THREE.ColorRepresentation;
  paper: THREE.ColorRepresentation;
  /** Số ngẫu nhiên 0..1 chỉ cho hình (không phải PRNG mô phỏng). */
  rng: () => number;
}

export class InkSplats {
  readonly mesh: THREE.Mesh;
  readonly capacity: number;
  /** x, y, z (tâm, thế giới), nửa chiều dài tấm (m). */
  readonly pos: Float32Array;
  /** thời điểm sinh (giây của lớp này), hạt giống 0..1, độ dẹt (dài / ngang; ≥ 1,5 = sợi mực), góc hướng trục dài (rad, trên XZ). */
  readonly meta: Float32Array;
  /** Độ dốc mặt đất ở tâm vết (dy/dx, dy/dz): tấm nghiêng theo sân, không chìm nửa dưới đất (sân dốc ~3 cm/m). */
  readonly tilt: Float32Array;
  private readonly aPos: THREE.InstancedBufferAttribute;
  private readonly aMeta: THREE.InstancedBufferAttribute;
  private readonly aTilt: THREE.InstancedBufferAttribute;
  private readonly geo: THREE.BufferGeometry;
  private readonly mat: THREE.MeshBasicNodeMaterial;
  private readonly uTime = uniform(0);
  private readonly perStep: number;
  private readonly strandN: number;
  private readonly every: number;
  private tick = 0;
  private readonly rng: () => number;
  private time = 0;
  /** Chỗ ghi kế tiếp của bộ đệm vòng, số chỗ đã dùng, thời điểm vết sống lâu nhất còn hiện. */
  private head = 0;
  private used = 0;
  private until = -1;
  private dirty = false;
  /** Loạt chết của bước đang đọc: số con, số vết đã sinh, và mẫu cấp sẵn (x, z, dx, dz) để chọn gốc sợi mực. */
  private batch = 0;
  private batchSplats = 0;
  private readonly pick: Float32Array;
  /** Số vết loang / sợi đã sinh từ đầu (công cụ đo). */
  splats = 0;
  strands = 0;
  /** Số vết tóe kiếm cắm (`stamp`) đã sinh từ đầu (công cụ đo). */
  stamps = 0;

  constructor(o: InkSplatsOpts) {
    this.capacity = o.low ? INK_SPLAT.capLow : INK_SPLAT.cap;
    this.perStep = o.low ? INK_SPLAT.perStepLow : INK_SPLAT.perStep;
    this.strandN = o.low ? INK_SPLAT.strandsLow : INK_SPLAT.strands;
    this.every = o.low ? INK_SPLAT.everyLow : 1;
    this.rng = o.rng;
    this.pick = new Float32Array(INK_SPLAT.strands * 4);
    this.pos = new Float32Array(this.capacity * 4);
    this.meta = new Float32Array(this.capacity * 4);
    this.tilt = new Float32Array(this.capacity * 2);
    // chỗ chưa dùng: sinh ở quá khứ xa (đã hết đời, không vẽ)
    for (let i = 0; i < this.capacity; i++) this.meta[i * 4] = -1e4;
    const geo = new THREE.BufferGeometry();
    // tấm vuông đơn vị trên mặt XZ (hai tam giác), như `CrowdShadow`: uv.x ↔ x cục bộ, uv.y ↔ z cục bộ
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1]), 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), 2));
    geo.setIndex([0, 2, 1, 0, 3, 2]);
    this.aPos = new THREE.InstancedBufferAttribute(this.pos, 4);
    this.aMeta = new THREE.InstancedBufferAttribute(this.meta, 4);
    geo.setAttribute('iSplat', this.aPos);
    geo.setAttribute('iSplatM', this.aMeta);
    this.aTilt = new THREE.InstancedBufferAttribute(this.tilt, 2);
    geo.setAttribute('iSplatT', this.aTilt);
    this.geo = geo;

    const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
    m.name = 'horde-ink-splat';
    const iP = attribute('iSplat', 'vec4');
    const iM = attribute('iSplatM', 'vec4');
    const seed = iM.y;
    const stretch = max(iM.z, 1);
    const isS = step(1.5, iM.z);
    // tấm dài L = R theo trục dài, rộng R / độ dẹt; xoay theo góc trên XZ (trục x cục bộ → (cos a, sin a))
    const L = iP.w;
    const W = iP.w.div(stretch);
    const ca = cos(iM.w);
    const sa = sin(iM.w);
    // tuổi + đời tính trước vị trí: chỗ đã tan / chưa tới lúc hiện co về một điểm ở bước đỉnh (không tốn phép tô nhiễu cho tấm vô hình)
    const age = this.uTime.sub(iM.x);
    const life = mix(float(INK_SPLAT.life), float(INK_SPLAT.lifeStrand), isS);
    const alive = step(0, age).mul(step(age, life));
    const lx = positionLocal.x.mul(L).mul(alive);
    const lz = positionLocal.z.mul(W).mul(alive);
    const iT = attribute('iSplatT', 'vec2');
    const wx = lx.mul(ca).sub(lz.mul(sa));
    const wz = lx.mul(sa).add(lz.mul(ca));
    m.positionNode = vec3(wx, wx.mul(iT.x).add(wz.mul(iT.y)), wz).add(iP.xyz);

    // q ∈ [−1, 1]²: tọa độ trong tấm; nhiễu tính theo q + hạt giống (số nhỏ), không theo tọa độ thế giới (sân ở ~1300 m: hash sin() mất chính xác)
    const q = uv().mul(2).sub(1);
    const sd = seed.mul(37.0);
    const gran = vnoise(q.mul(9).add(vec2(sd, sd.mul(0.7))));

    // KHÔNG dùng `.toVar()` ở đây: ngoài `Fn` nó làm cả biểu thức về 0 (vết vô hình, #C21 đã gặp).
    // vết loang: loang nhanh từ tâm (≈ 0,1 s tới 2/3) rồi bò chậm; mép gợn theo nhiễu (thùy mực), vành đậm như mực nước khô
    const spread = float(1).sub(exp(age.mul(-11))).add(age.mul(0.03));
    const r = q.length();
    const lobe = vnoise(q.mul(2.3).add(vec2(sd.mul(1.3), sd)));
    const rr = spread.mul(float(0.58).add(lobe.mul(0.32)));
    const body = float(1).sub(smoothstep(rr.sub(0.07), rr, r));
    const ring = smoothstep(rr.sub(0.24), rr.sub(0.03), r).mul(body);
    // giọt vệ tinh: nhiễu hạt (tần cao, dùng lại `gran`) vượt ngưỡng, chỉ ngoài thân mực tới gần mép tấm
    const drops = smoothstep(0.78, 0.86, gran).mul(smoothstep(rr.mul(0.92), rr.mul(1.05), r)).mul(float(1).sub(smoothstep(0.86, 0.98, r))).mul(smoothstep(0.35, 0.7, spread));
    const aBlot = body.mul(float(0.62).add(ring.mul(0.38))).add(drops.mul(0.85));

    // sợi mực: u 0 (gốc, phía xác) → 1 (đầu); vươn ra theo thời gian, thon dần, uốn nhẹ theo nhiễu, giọt tròn ở đầu (tính theo mét để tròn thật)
    const u = q.x.mul(0.5).add(0.5);
    const grow = float(1).sub(exp(age.mul(-9)));
    const bend = vnoise(vec2(u.mul(2.6), sd)).sub(0.5).mul(0.7);
    const wid = mix(float(0.62), float(0.2), pow(u, 0.7)).add(vnoise(vec2(u.mul(7), sd.mul(1.3))).mul(0.18));
    const line = float(1).sub(smoothstep(wid.sub(0.18), wid, abs(q.y.add(bend)))).mul(float(1).sub(smoothstep(grow.sub(0.04), grow, u)));
    const tipU = grow.mul(0.94);
    const hx = u.sub(tipU).mul(2).mul(stretch);
    const head = float(1).sub(smoothstep(0.55, 0.85, vec2(hx, q.y.add(bend)).length())).mul(step(0.2, grow));
    const aStrand = max(line.mul(0.8), head.mul(0.95));

    // rã cuối đời theo nhiễu (từ 45 % đời), mép rã mềm; trước khi sinh (trễ `delay`) và sau đời: ẩn hẳn
    const e = smoothstep(life.mul(0.45), life, age);
    const n = lobe.mul(0.7).add(gran.mul(0.3));
    const th = e.mul(1.25).sub(0.2);
    const keep = smoothstep(th, th.add(0.16), n);
    const a = mix(aBlot, aStrand, isS).mul(float(0.82).add(gran.mul(0.18))).mul(keep).mul(alive).mul(INK_SPLAT.opacity);

    // màu: mực, chỗ mỏng (ruột vết) ngả xám như mực loãng; ánh ướt giấy trắng rất nhẹ ở mép đang loang lúc mới tóe (≤ 0,2 s), không bloom
    const ink = color(new THREE.Color(o.ink));
    const paper = color(new THREE.Color(o.paper));
    const wash = mix(paper, ink, 0.86);
    const wet = exp(age.mul(-14)).mul(ring).mul(float(1).sub(isS)).mul(0.55);
    m.colorNode = mix(mix(wash, ink, max(ring, isS).mul(0.7).add(0.3)), paper, wet);
    m.opacityNode = a;
    // mặt nạ VFX của Họa Cảnh: Kuwahara không nhòe vết tròn thành vệt cọ tam giác. Mặt nạ đã theo độ phủ (alpha) của điểm ảnh; alphaTest chỉ bỏ hẳn
    // phần gần trong suốt của tấm. Vết ở đây phần lớn tấm có mực; vết chiêu vùng cỡ 16 m (`AoeDecals`) thì khác, đừng chỉ thêm alphaTest rồi đưa vào mặt nạ.
    m.alphaTest = 0.05;
    markVfxMask(m);
    this.mat = m;
    this.mesh = new THREE.Mesh(geo, m);
    this.mesh.name = 'horde-ink-splat';
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = false;
    this.mesh.receiveShadow = false;
    this.mesh.matrixAutoUpdate = false;
    // sau sương sàn Thủy Mặc (−6, không hòa thứ tự theo khoảng cách), trước bóng bầy (−5) và vết chiêu vùng (−4): các lớp đó nằm trên vết mực
    this.mesh.renderOrder = -5.5;
    this.setCount(0);
  }

  /** Số bản thể đang vẽ (đã dùng của bộ đệm vòng); 0 khi không còn vết nào sống. */
  get live(): number {
    return this.mesh.visible ? this.used : 0;
  }

  private setCount(v: number): void {
    // r178 chỉ vẽ instanced khi count > 1: chỗ thừa đã "sinh ở quá khứ xa" nên không hiện
    (this.mesh as THREE.Mesh & { count: number }).count = Math.max(2, v);
    this.mesh.visible = v > 0 && this.time <= this.until;
  }

  /** Ghi một bản thể vào chỗ cũ nhất của bộ đệm vòng; bộ đệm đầy mà chỗ cũ nhất còn non (< `minAge`) thì bỏ vết mới (không giật mất vết đang hiện). */
  private put(x: number, z: number, ground: (x: number, z: number) => number, half: number, stretch: number, ang: number, delay: number, life: number): boolean {
    const o = this.head * 4;
    const p = this.pos;
    const m = this.meta;
    if (this.used === this.capacity && this.time - m[o]! < INK_SPLAT.minAge) return false;
    // mặt phẳng tiếp xúc sân ở tâm vết (sai phân trung tâm, bước ≈ nửa cỡ vết) + nhấc nhẹ: tấm không cắt vào đất ở chỗ dốc
    const h = Math.min(1, Math.max(0.3, half * 0.6));
    const y = ground(x, z);
    const t = this.head * 2;
    this.tilt[t] = (ground(x + h, z) - ground(x - h, z)) / (2 * h);
    this.tilt[t + 1] = (ground(x, z + h) - ground(x, z - h)) / (2 * h);
    p[o] = x;
    p[o + 1] = y + INK_SPLAT.lift;
    p[o + 2] = z;
    p[o + 3] = half;
    m[o] = this.time + delay;
    m[o + 1] = this.rng();
    m[o + 2] = stretch;
    m[o + 3] = ang;
    this.head = (this.head + 1) % this.capacity;
    if (this.used < this.capacity) this.used++;
    const end = this.time + delay + life;
    if (end > this.until) this.until = end;
    this.dirty = true;
    return true;
  }

  /** Bắt đầu đọc sự kiện của một bước mô phỏng. */
  begin(): void {
    this.batch = 0;
    this.batchSplats = 0;
  }

  /**
   * Một con chết ở (x, z), bật lùi theo (dx, dz) (đơn vị). `ground` = độ cao mặt đất ở tâm vết. Vết loang có trần mỗi bước; mọi con vẫn được tính
   * vào loạt (chọn gốc sợi mực rải đều trong loạt).
   */
  death(x: number, z: number, dx: number, dz: number, ground: (x: number, z: number) => number): void {
    const b = this.batch++;
    // mẫu gốc sợi mực: giữ con thứ 0, 1, 2, 3 rồi thay ngẫu nhiên (reservoir) để rải khắp loạt, không chỉ phía đầu bộ đệm sự kiện
    const slots = this.strandN;
    const j = b < slots ? b : Math.floor(this.rng() * (b + 1));
    if (j < slots) {
      const o = j * 4;
      this.pick[o] = x;
      this.pick[o + 1] = z;
      this.pick[o + 2] = dx;
      this.pick[o + 3] = dz;
    }
    if (this.batchSplats >= this.perStep || this.tick++ % this.every !== 0) return;
    this.batchSplats++;
    const S = INK_SPLAT;
    const cx = x + dx * S.slide;
    const cz = z + dz * S.slide;
    const half = S.r * (1 - S.rJit + this.rng() * S.rJit * 2);
    // hơi dẹt theo hướng bật lùi (xác trượt), < 1,5 nên vẫn là vết loang
    const hasDir = dx !== 0 || dz !== 0;
    const ang = hasDir ? Math.atan2(dz, dx) : this.rng() * Math.PI * 2;
    if (this.put(cx, cz, ground, half, hasDir ? 1.15 + this.rng() * 0.2 : 1, ang, S.delay + this.rng() * 0.05, S.life)) this.splats++;
  }

  /**
   * Tóe mực nhỏ ở (x, z) ngay khung này (#C25: kiếm mưa của Thiên Kiếm Vũ cắm đất): một vết loang tròn cỡ `stampR`, dùng chung bộ đệm vòng với vết quái chết
   * nhưng ưu tiên thấp hơn (bộ đệm đầy thì chỉ ghi vào chỗ đã hết đời); tải bộ đệm ngay (không chờ hết bước mô phỏng). Không tính vào loạt chết (không văng
   * sợi mực).
   */
  stamp(x: number, z: number, ground: (x: number, z: number) => number): void {
    const S = INK_SPLAT;
    // nhường vết quái chết (phản hồi hạ chính): bộ đệm đầy thì chỉ ghi vào chỗ đã hết đời, không chiếm chỗ đang hiện
    if (this.used === this.capacity && this.time - this.meta[this.head * 4]! < S.life) return;
    const half = S.stampR * (1 - S.stampJit + this.rng() * S.stampJit * 2);
    if (!this.put(x, z, ground, half, 1 + this.rng() * 0.12, this.rng() * Math.PI * 2, 0, S.life)) return;
    this.stamps++;
    this.commit();
  }

  /** Hết bước: loạt chết đủ lớn thì văng vài sợi mực từ các con đã chọn, theo hướng bật lùi; tải bộ đệm nếu có vết mới. */
  end(ground: (x: number, z: number) => number): void {
    const S = INK_SPLAT;
    if (this.batch >= S.waveMin) {
      const n = Math.min(this.strandN, this.batch);
      for (let j = 0; j < n; j++) {
        const o = j * 4;
        let dx = this.pick[o + 2]!;
        let dz = this.pick[o + 3]!;
        if (dx === 0 && dz === 0) {
          const a = this.rng() * Math.PI * 2;
          dx = Math.cos(a);
          dz = Math.sin(a);
        }
        // lệch hướng ±0,35 rad: các sợi không song song
        const ang = Math.atan2(dz, dx) + (this.rng() - 0.5) * 0.7;
        const len = S.strandLen + this.rng() * S.strandLenJit;
        const ox = Math.cos(ang);
        const oz = Math.sin(ang);
        // tấm đặt tâm ở giữa sợi: gốc (u = 0) ngay sau chỗ xác đổ
        const cx = this.pick[o]! + ox * (S.slide + len);
        const cz = this.pick[o + 1]! + oz * (S.slide + len);
        if (this.put(cx, cz, ground, len, len / S.strandHalfW, ang, S.delay * 0.5, S.lifeStrand)) this.strands++;
      }
    }
    if (this.dirty) this.commit();
  }

  private commit(): void {
    this.dirty = false;
    this.aPos.needsUpdate = true;
    this.aMeta.needsUpdate = true;
    this.aTilt.needsUpdate = true;
    this.setCount(this.used);
  }

  /** Mỗi khung (giây thật): một uniform thời gian; ẩn lưới khi vết cuối đã tan (0 draw lúc yên). */
  update(dt: number): void {
    this.time += dt;
    this.uTime.value = this.time;
    const vis = this.used > 0 && this.time <= this.until;
    if (vis !== this.mesh.visible) this.mesh.visible = vis;
  }

  /** Bỏ hết (đổi trận). */
  clear(): void {
    for (let i = 0; i < this.capacity; i++) this.meta[i * 4] = -1e4;
    this.head = 0;
    this.used = 0;
    this.until = -1;
    this.batch = 0;
    this.batchSplats = 0;
    this.aMeta.needsUpdate = true;
    this.setCount(0);
  }

  /** Biên dịch trước: hai bản thể hiện (cỡ 0) để lưới vào lượt biên dịch; gọi `clear()` sau. */
  warm(): void {
    this.until = this.time + 1;
    (this.mesh as THREE.Mesh & { count: number }).count = 2;
    this.mesh.visible = true;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.geo.dispose();
    this.mat.dispose();
  }
}
