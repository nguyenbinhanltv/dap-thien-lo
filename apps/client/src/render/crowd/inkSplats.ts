// Tóe mực khi quái lính chết (Biển Quái, polish #C21): MỘT draw call cho mọi vết mực sát đất của cả bầy. Mỗi bản thể là một tấm nằm trên mặt đất:
//  - vết loang (`stretch` < 1,5): chớp mực (#C37) — lúc chết hiện thành chấm mực đặc gần đen, rồi loang nhanh từ tâm ra (≈ 0,15 s) và đọng; mép sắc hai
//    tầng thùy, dải ngoài xé vệt cọ khô (phi bạch), gai mực văng thon tỏa ra ngoài + vài giọt vệ tinh, vành đậm như mực nước khô (vành cà phê), ruột nhạt
//    dần thành tàn mực loãng; ánh ướt giấy trắng rất nhẹ ở mép ngay sau chớp; cuối đời rã kiểu xói mòn (gai / mép ngoài trước, vỡ theo hạt giấy + lông cọ,
//    không cắt alpha). Loạt chết lớn hiện lần lượt từ người chơi ra ngoài (sóng mực, tối đa `cascadeMax` s), vết nửa sau loạt nhỏ lại (bớt tô chồng);
//  - sợi mực văng (`stretch` ≥ 1,5, chỉ ở loạt chết ≥ `INK_SPLAT.waveMin` trong một bước): nét mảnh thon dần từ gốc ra, chạy dọc hướng bật lùi, đầu có giọt.
// Chỉ mực / xám (đỏ cam là của địch), trộn thường, không bloom. Vào mặt nạ VFX của Họa Cảnh CHỈ ở điểm ảnh có mực (alphaTest bỏ phần trong suốt của
// tấm), nên Kuwahara không nhòe vết tròn thành vệt cọ tam giác mà mặt nạ cũng không phủ cả ô vuông. Tấm nghiêng theo dốc sân ở tâm vết + nhấc 6 cm.
// Vẽ TRƯỚC bóng bầy (`renderOrder` −5,5), kiểm độ sâu, không ghi độ sâu: quái sống (đục) luôn đè lên vết; dấu đọc trận của địch (`CrowdMarks`) vẽ sau,
// không kiểm độ sâu nên không bao giờ bị che.
// Bộ đệm vòng cấp một lần theo `capacity` (máy yếu ít hơn): sinh chỉ ghi 10 số vào chỗ cũ nhất, thời gian tính trên GPU bằng một uniform, nên mỗi khung
// không ghi mảng nào; chỉ tải bộ đệm lên GPU ở khung có vết mới. Không cấp phát mỗi lần chết.
import * as THREE from 'three/webgpu';
import { abs, attribute, color, cos, exp, float, max, min, mix, positionLocal, pow, sin, smoothstep, step, uniform, uv, vec2, vec3 } from 'three/tsl';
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
  /** Vết hiện trễ bấy nhiêu giây sau đòn chết: lúc xác bắt đầu đổ (chớp mực ngay dưới chân, trước khi xác tan ≈ 0,19 s; vết xa của loạt lớn trễ thêm
   * theo sóng `cascadeMax`, chớp lúc xác đang tan). */
  delay: 0.08,
  /** Chớp mực lúc chết (#C37): tốc độ tắt (1/s), độ đậm lúc chớp, hệ số màu mực sâu (× mực), cỡ chấm gọn ban đầu (phần của vết đã loang). */
  flashK: 11,
  flashOpacity: 1,
  flashInk: 0.45,
  core0: 0.45,
  /** Gai mực văng: ngưỡng tăng theo khoảng vượt mép (lớn = gai ngắn, nhọn nhanh). */
  spikeTaper: 1.2,
  /** Độ đậm ruột vết lúc vừa loang / lúc thành tàn mực (vành giữ đậm). */
  inner: 0.95,
  residue: 0.42,
  /** Vết to (văng mạnh): xác suất và hệ số cỡ. Lệch góc ngẫu nhiên quanh hướng bật lùi (rad). */
  bigP: 0.14,
  bigK: 1.3,
  angJit: 0.4,
  /** Loạt chết từ bấy nhiêu vết trong một bước: vết hiện lần lượt từ người chơi ra ngoài (sóng mực lan, thuần hình), trễ thêm tối đa
   * `min(cascadeMax, cascadePer × số vết)` giây ở vết xa nhất. */
  cascadeMin: 5,
  cascadePer: 0.006,
  cascadeMax: 0.18,
  /** Loạt lớn: vết sau nửa trần mỗi bước nhỏ lại (sân đã đủ mực, bớt tô chồng). */
  crowdShrink: 0.8,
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
  opacity: 0.9,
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
  /** Chỗ trong bộ đệm vòng của các vết loang sinh ở bước này (để dời thời điểm hiện theo sóng lan), và tâm sóng (người chơi). */
  private readonly batchSlot: Int32Array;
  private nSlot = 0;
  private hx = 0;
  private hz = 0;
  private hero = false;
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
    this.batchSlot = new Int32Array(this.perStep + this.strandN);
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
    const r = q.length();
    // hướng từ tâm (véc-tơ đơn vị): nhiễu theo hướng không có đường nối ở ±π như góc atan
    const dir = q.div(max(r, 0.001));
    const S = INK_SPLAT;

    // KHÔNG dùng `.toVar()` ở đây: ngoài `Fn` nó làm cả biểu thức về 0 (vết vô hình, #C21 đã gặp).
    // Chớp mực (#C37): lúc chết vết hiện thành chấm mực đặc, đen hơn mực thường (`flash` 1 → ~0 trong ≈ 0,2 s), rồi mới loang ra
    const flash = exp(age.mul(-S.flashK));
    // vết loang: từ chấm gọn `core0` loang nhanh (≈ 0,15 s tới 85 %) rồi bò chậm; mép hai tầng thùy (sắc, không tròn đều)
    const spread = float(S.core0).add(float(1 - S.core0).mul(float(1).sub(exp(age.mul(-10))))).add(age.mul(0.03));
    const lobe = vnoise(q.mul(2.3).add(vec2(sd.mul(1.3), sd)));
    // máy yếu bỏ tầng thùy nhỏ (bớt một lần nhiễu mỗi điểm ảnh)
    const lobe2 = o.low ? float(0.5) : vnoise(q.mul(6.1).add(vec2(sd.mul(0.6), sd.mul(1.9))));
    const rr = spread.mul(float(0.56).add(lobe.mul(0.3)).add(lobe2.sub(0.5).mul(0.12)));
    // mép sắc (dải nhòe 0,035 thay vì 0,07): đọc rõ hình vết từ camera 26 m
    const body = float(1).sub(smoothstep(rr.sub(0.035), rr, r));
    const ring = smoothstep(rr.sub(0.22), rr.sub(0.03), r).mul(body);
    // cọ khô (phi bạch): sợi lông cọ theo hướng tỏa xé dải ngoài của thân mực thành vệt; ruột vết giữ liền
    const bristle = vnoise(dir.mul(23).add(vec2(sd.mul(2.1), r.mul(1.7))));
    const rim = smoothstep(rr.sub(0.17), rr.sub(0.02), r);
    const dry = mix(float(1), smoothstep(0.3, 0.52, bristle), rim.mul(0.8));
    // tia mực văng: gai thon tỏa ra ngoài thân theo nhiễu hướng, vươn ra theo `grow` (cùng nhịp sợi mực), nhọn dần (ngưỡng tăng theo khoảng vượt mép)
    const grow = float(1).sub(exp(age.mul(-9)));
    const rayN = vnoise(dir.mul(6.5).add(vec2(sd.mul(3.1), sd.mul(0.4))));
    const over = max(r.sub(rr), 0).div(max(grow, 0.05));
    const th0 = over.mul(S.spikeTaper).add(0.6);
    // chỉ NGOÀI thân mực (trong thân, gai thành nan ô tỏa từ tâm)
    const spike = smoothstep(th0, th0.add(0.05), rayN).mul(smoothstep(rr.sub(0.03), rr, r)).mul(float(1).sub(smoothstep(0.88, 0.98, r)));
    // giọt vệ tinh: nhiễu hạt (tần cao, dùng lại `gran`) vượt ngưỡng, chỉ ngoài thân mực tới gần mép tấm
    const drops = smoothstep(0.78, 0.86, gran).mul(smoothstep(rr.mul(0.92), rr.mul(1.05), r)).mul(float(1).sub(smoothstep(0.86, 0.98, r))).mul(smoothstep(0.35, 0.7, spread));
    // tàn mực: ruột vết nhạt dần thành mực loãng (sân không thành bãi đen che quái lính mực), vành + gai giữ đậm tới lúc rã
    // lúc chớp: cả vết đặc (ruột = vành)
    const inner = mix(mix(float(S.inner), float(S.residue), smoothstep(0.35, 1.2, age)), float(1), flash);
    const aBlot = min(max(body.mul(dry).mul(inner.add(ring.mul(float(1).sub(inner)))), spike.mul(0.9)).add(drops.mul(0.85)), 1);

    // sợi mực: u 0 (gốc, phía xác) → 1 (đầu); vươn ra theo thời gian, thon dần, uốn nhẹ theo nhiễu, giọt tròn ở đầu (tính theo mét để tròn thật);
    // nửa ngoài khô dần (hạt giấy lộ qua nét)
    const u = q.x.mul(0.5).add(0.5);
    const bend = vnoise(vec2(u.mul(2.6), sd)).sub(0.5).mul(0.7);
    const wid = mix(float(0.62), float(0.2), pow(u, 0.7)).add(vnoise(vec2(u.mul(7), sd.mul(1.3))).mul(0.18));
    const line = float(1)
      .sub(smoothstep(wid.sub(0.18), wid, abs(q.y.add(bend))))
      .mul(float(1).sub(smoothstep(grow.sub(0.04), grow, u)))
      .mul(mix(float(1), smoothstep(0.2, 0.5, gran), u.mul(0.8)));
    const tipU = grow.mul(0.94);
    const hx = u.sub(tipU).mul(2).mul(stretch);
    const head = float(1).sub(smoothstep(0.55, 0.85, vec2(hx, q.y.add(bend)).length())).mul(step(0.2, grow));
    const aStrand = max(line.mul(0.8), head.mul(0.95));

    // rã cuối đời theo nhiễu (từ 42 % đời): gai / giọt / mép ngoài rã trước (lệch ngưỡng ngoài thân), rồi vết vỡ theo hạt giấy + vệt lông cọ (phi bạch),
    // vành rã sau cùng; sợi mực rã từ đầu về gốc. Mép rã hẹp (vỡ hạt) nhưng không bao giờ cắt cứng alpha. Trước khi sinh (trễ) và sau đời: ẩn hẳn.
    const e = smoothstep(life.mul(0.42), life, age);
    const edge = mix(float(1).sub(body).mul(0.22), u.mul(0.25), isS);
    // lông cọ chỉ góp vào nhiễu rã ngoài tâm (ở tâm mọi hướng gặp nhau: rã thành hình sao)
    const n = lobe.mul(0.45).add(gran.mul(0.35)).add(mix(float(0.5), bristle, smoothstep(0.05, 0.2, r)).mul(0.2)).sub(edge);
    const th = e.mul(1.5).sub(0.35);
    const keep = smoothstep(th, th.add(0.1), n);
    const a = mix(aBlot, aStrand, isS)
      .mul(float(0.88).add(gran.mul(0.12)))
      .mul(keep)
      .mul(alive)
      .mul(mix(float(S.opacity), float(S.flashOpacity), flash));

    // màu: mực, chỗ mỏng (ruột vết) ngả xám như mực loãng; lúc chớp: mực sâu gần đen; ánh ướt giấy trắng rất nhẹ ở mép đang loang ngay SAU chớp, không bloom
    const ink = color(new THREE.Color(o.ink));
    const paper = color(new THREE.Color(o.paper));
    const wash = mix(paper, ink, 0.86);
    const deep = ink.mul(S.flashInk);
    const wet = float(1).sub(flash).mul(exp(age.mul(-8))).mul(ring).mul(float(1).sub(isS)).mul(0.4);
    // vết tươi (≤ 0,25 s) mực đặc cả ruột; về sau ruột ngả mực loãng, vành giữ mực đặc
    const fresh = float(1).sub(smoothstep(0.25, 0.9, age));
    m.colorNode = mix(mix(mix(wash, ink, max(max(ring, isS), fresh).mul(0.7).add(0.3)), deep, flash), paper, wet);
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

  /** Bắt đầu đọc sự kiện của một bước mô phỏng. (hx, hz) = người chơi: tâm sóng mực của loạt chết lớn (không có thì lấy trọng tâm loạt). */
  begin(hx?: number, hz?: number): void {
    this.batch = 0;
    this.batchSplats = 0;
    this.nSlot = 0;
    this.hero = hx !== undefined && hz !== undefined;
    this.hx = hx ?? 0;
    this.hz = hz ?? 0;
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
    const S = INK_SPLAT;
    const cx = x + dx * S.slide;
    const cz = z + dz * S.slide;
    // cỡ lệch ±rJit, thỉnh thoảng một vết to (văng mạnh); loạt lớn: nửa sau nhỏ lại (bớt tô chồng khi 50+ con chết cùng lúc)
    let half = S.r * (1 - S.rJit + this.rng() * S.rJit * 2) * (this.rng() < S.bigP ? S.bigK : 1);
    if (this.batchSplats >= this.perStep >> 1) half *= S.crowdShrink;
    // hơi dẹt theo hướng bật lùi (xác trượt), < 1,5 nên vẫn là vết loang; góc lệch nhẹ để các vết không cùng chiều
    const hasDir = dx !== 0 || dz !== 0;
    const ang = hasDir ? Math.atan2(dz, dx) + (this.rng() - 0.5) * S.angJit : this.rng() * Math.PI * 2;
    const at = this.head;
    if (this.put(cx, cz, ground, half, hasDir ? 1.15 + this.rng() * 0.2 : 1, ang, S.delay + this.rng() * 0.05, S.life)) {
      this.batchSplats++;
      this.batchSlot[this.nSlot++] = at;
      this.splats++;
    }
  }

  /** Loạt chết lớn: dời thời điểm hiện của các vết (và sợi mực) theo khoảng cách tới tâm sóng (gần trước, xa sau) để loạt chết đọc thành sóng mực lan,
   * không bật cùng lúc. */
  private cascade(): void {
    const S = INK_SPLAT;
    if (this.batchSplats < S.cascadeMin) return;
    const k = this.nSlot;
    const p = this.pos;
    let ox = this.hx;
    let oz = this.hz;
    if (!this.hero) {
      ox = 0;
      oz = 0;
      for (let i = 0; i < k; i++) {
        ox += p[this.batchSlot[i]! * 4]!;
        oz += p[this.batchSlot[i]! * 4 + 2]!;
      }
      ox /= k;
      oz /= k;
    }
    let lo = Infinity;
    let hi = 0;
    for (let i = 0; i < k; i++) {
      const o = this.batchSlot[i]! * 4;
      const d = Math.hypot(p[o]! - ox, p[o + 2]! - oz);
      if (d < lo) lo = d;
      if (d > hi) hi = d;
    }
    const span = Math.min(S.cascadeMax, S.cascadePer * this.batchSplats);
    const inv = hi - lo > 0.5 ? 1 / (hi - lo) : 0;
    for (let i = 0; i < k; i++) {
      const o = this.batchSlot[i]! * 4;
      const add = span * (Math.hypot(p[o]! - ox, p[o + 2]! - oz) - lo) * inv;
      const t0 = this.meta[o]! + add;
      this.meta[o] = t0;
      const end = t0 + (this.meta[o + 2]! >= 1.5 ? S.lifeStrand : S.life);
      if (end > this.until) this.until = end;
    }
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
        const at = this.head;
        if (this.put(cx, cz, ground, len, len / S.strandHalfW, ang, S.delay * 0.5, S.lifeStrand)) {
          this.strands++;
          this.batchSlot[this.nSlot++] = at;
        }
      }
    }
    this.cascade();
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
