import { float, length, max, min, smoothstep, uv, vec2 } from 'three/tsl';
import { FLAGS } from '../../base/flags';
import { invSmooth, vnoise, type FxUniforms, type N } from './common';

/**
 * Vết mực loang trên đất (M4-14): khi quái chết hoặc dưới đòn nặng. Một tấm phẳng (SIGIL_GEO) áp theo
 * mặt đất; hình vết, mép loang, giọt bắn và lúc tan đều vẽ trong fragment, nên mọi vết dùng chung MỘT
 * material (`inkpool`), lấy lưới từ FxPool. Chỉ là hình riêng mỗi client, không đụng server.
 *
 * Tông: mực `attire_ink` (#29292C) ngả lam ngọc rất nhẹ cho hợp bóng `shadowTint`, không tím, không
 * đen tuyền (art bible mục 4, 8.5). Hòa trộn thường, có sương để vết xa chìm vào cảnh.
 *
 * Tham số theo lưới: `fxA` = (độ loang 0..1, độ tan 0..1, độ đậm mép 0..1, seed).
 */

/** Màu mực của vết (sRGB). */
export const INK_POOL = 0x1d2424;
/** Số vết tối đa cùng lúc; vượt thì vết cũ nhất tan nhanh. */
export const MAX_INK = 14;
/** Độ trong lớn nhất của vết chết / vệt đòn nặng. */
export const INK_ALPHA = 0.9;

export interface InkTiming {
  /** Giây loang ra hết. */
  spread: number;
  /** Giây bắt đầu tan. */
  fadeAt: number;
  /** Tổng thời lượng. */
  dur: number;
}

/** Vết khi quái chết: loang nhanh, nằm lại, tan dần theo nhiễu trong 4,5 giây cuối (tổng 11 giây). */
export const INK_DEATH: InkTiming = { spread: 0.45, fadeAt: 6.5, dur: 11 };
/** Vệt mờ dưới đòn nặng: nhỏ, ngắn. */
export const INK_HIT: InkTiming = { spread: 0.18, fadeAt: 1.8, dur: 4.5 };

/** Độ loang và độ tan ở thời điểm `t` giây (0..1 mỗi giá trị). */
export function inkPhase(t: number, T: InkTiming): { spread: number; dissolve: number } {
  const s = Math.min(1, Math.max(0, t / T.spread));
  const spread = 1 - (1 - s) * (1 - s) * (1 - s);
  const dissolve = t <= T.fadeAt ? 0 : Math.min(1, (t - T.fadeAt) / (T.dur - T.fadeAt));
  return { spread, dissolve };
}

/**
 * Chọn vết phải tan sớm khi vượt `MAX_INK`: trả chỉ số vết cũ nhất (tuổi lớn nhất) chưa bị ép tan,
 * hoặc -1 nếu chưa vượt giới hạn.
 */
export function inkEvict(ages: readonly number[], forced: readonly boolean[], max = MAX_INK): number {
  let live = 0;
  for (let i = 0; i < ages.length; i++) if (!forced[i]) live++;
  if (live < max) return -1;
  let best = -1;
  for (let i = 0; i < ages.length; i++) if (!forced[i] && (best < 0 || ages[i]! > ages[best]!)) best = i;
  return best;
}

export function inkNodes(u: FxUniforms): { color: unknown; opacity: unknown } {
  return FLAGS.thuymac ? inkNodesTm(u) : inkNodesGoc(u);
}

/** Style gốc (`?style=goc`): vết tròn méo, mép đậm, tan theo hạt nhiễu (giữ nguyên như trước vòng polish #3). */
function inkNodesGoc(u: FxUniforms): { color: unknown; opacity: unknown } {
  const q = uv().sub(0.5).mul(2);
  const d = length(q);
  const sd = u.a.w;
  // Mép không tròn: nhiễu theo hướng (vector đơn vị, không có đường nối như góc atan).
  const dir = q.div(max(d, 0.001));
  const rimN = vnoise(dir.mul(2.2).add(sd))
    .mul(0.6)
    .add(vnoise(dir.mul(5.3).add(sd.mul(1.7))).mul(0.4));
  const radius = u.a.x.mul(rimN.mul(0.38).add(0.42));
  const body = invSmooth(radius.add(0.035), radius.sub(0.035), d);
  // Giọt bắn ngoài mép: chấm nhiễu ngưỡng cao, chỉ trong vòng ngoài thân vết, hiện theo độ loang.
  const blot = vnoise(q.mul(7).add(sd.mul(2.3)));
  const drops = smoothstep(0.74, 0.8, blot)
    .mul(invSmooth(0.98, 0.6, d))
    .mul(smoothstep(radius.mul(0.85), radius.add(0.05), d))
    .mul(smoothstep(0.35, 0.9, u.a.x));
  const mask = max(body, drops);
  // Tan theo hạt nhiễu: phần hạt thấp tan trước, vết vỡ thành đốm rồi mất.
  const grain = vnoise(q.mul(8.5).add(sd))
    .mul(0.65)
    .add(vnoise(q.mul(22).add(sd.mul(0.7))).mul(0.35));
  const th = u.a.y.mul(1.1);
  const alive = smoothstep(th.sub(0.07), th, grain);
  // Mực đọng đậm ở mép (như mực loang trên giấy), giữa nhạt hơn và có vân.
  const edge = smoothstep(radius.sub(0.25), radius, d).mul(u.a.z);
  const shade = edge.mul(0.3).add(grain.mul(0.12)).add(0.66);
  const opacity = min(mask.mul(alive).mul(shade).mul(u.opacity), 1);
  const color = u.color.mul(float(1).sub(edge.mul(0.3)));
  return { color, opacity };
}

/**
 * Thủy Mặc (polish #3): mực thấm giấy xuyến. Thùy vết theo hướng sau khi uốn miền (domain warp), mép
 * nhăn bằng nhiễu tần số cao trên lưới xoay, không còn đoạn mép phẳng như tấm bị cắt; ngoài thân có quầng thấm loang theo thớ
 * giấy (sợi tỏa tia, nhạt hơn thân), giọt bắn; mọi lớp nhân với vành tắt mềm theo khoảng cách THẬT tới tâm
 * tấm (`frame`), nên không lớp nào chạm mép tấm. Lúc tan: quầng thấm khô trước, thân nhạt dần như mực
 * khô vào giấy và vỡ từ mép vào theo hạt nhiễu (dải mềm), không cắt cứng.
 */
function inkNodesTm(u: FxUniforms): { color: unknown; opacity: unknown } {
  const q = uv().sub(0.5).mul(2);
  const d = length(q);
  const sd = u.a.w;
  const spread = u.a.x;
  const fade = u.a.y;
  // Uốn miền nhẹ (±0,06) trên lưới xoay: thùy vết lệch tự nhiên, không theo ô lưới nhiễu.
  const qr = rot(q);
  const warp = vec2(vnoise(qr.mul(1.3).add(sd)), vnoise(qr.mul(1.3).add(sd.mul(1.37).add(5.1))))
    .sub(0.5)
    .mul(0.12);
  const qw = q.add(warp);
  const dw = length(qw);
  const dir = qw.div(max(dw, 0.001));
  // Thùy lớn theo HƯỚNG (mượt, không mép phẳng), bán kính 0,40–0,74 khi loang hết.
  const rimN = vnoise(dir.mul(2.2).add(sd))
    .mul(0.7)
    .add(vnoise(dir.mul(4.7).add(sd.mul(1.7))).mul(0.3));
  const radius = spread.mul(rimN.mul(0.34).add(0.4));
  // Mép nhăn: nhiễu tần số cao biên độ nhỏ trên hai lưới xoay khác nhau, mép thân gợn như giấy thấm.
  const fine = vnoise(rot(rot(qw.mul(21))).add(sd.mul(0.6)));
  const rough = vnoise(rot(qw.mul(9)).add(sd.mul(2.1)))
    .mul(0.6)
    .add(fine.mul(0.4))
    .sub(0.5)
    .mul(0.09);
  const de = dw.add(rough);
  const body = invSmooth(radius.add(0.015), radius.sub(0.05), de);
  // Quầng thấm thớ giấy: dải nhạt dần ra ngoài thân, rộng 0,06–0,2 theo sợi tỏa tia (mềm, không vạch),
  // có vân sợi mịn; khô trước khi thân tan.
  const fib = vnoise(dir.mul(9).add(sd.mul(3.1)).add(dw.mul(1.2)));
  const wickW = max(spread.mul(fib.mul(0.14).add(0.06)), 0.002);
  const wt = float(1).sub(smoothstep(0, wickW, de.sub(radius)));
  const paper = fine.mul(0.5).add(0.5);
  const wick = wt.mul(wt).mul(paper).mul(0.4).mul(float(1).sub(smoothstep(0, 0.55, fade)));
  // Giọt bắn ngoài mép, hiện theo độ loang.
  const blot = vnoise(q.mul(7).add(sd.mul(2.3)));
  const drops = smoothstep(0.74, 0.8, blot)
    .mul(smoothstep(radius.mul(0.9), radius.add(0.06), dw))
    .mul(smoothstep(0.35, 0.9, spread))
    .mul(0.8);
  // Vành tắt theo khoảng cách THẬT tới tâm tấm: không lớp nào chạm mép/góc tấm.
  const frame = float(1).sub(smoothstep(0.8, 0.97, d));
  const mask = max(max(body, wick), drops).mul(frame);
  // Tan: mép ngoài và hạt thấp tan trước (thiên lệch theo mép chỉ bật khi đã bắt đầu tan, quầng còn
  // nguyên lúc nằm yên), dải mềm 0,2: mực khô vỡ thành đốm nhạt rồi mất.
  const grain = vnoise(rot(q.mul(8.5)).add(sd))
    .mul(0.65)
    .add(vnoise(q.mul(22).add(sd.mul(0.7))).mul(0.35));
  const rel = min(dw.div(max(radius, 0.05)), 1.4);
  const th = fade.mul(1.45);
  const alive = smoothstep(th.sub(0.2), th, grain.add(float(0.25).sub(rel.mul(0.25)).mul(min(fade.mul(4), 1))));
  // Mực đọng đậm ở mép thân (vệt khô), giữa nhạt có vân loang (dùng lại mẫu uốn miền); quầng thấm nhạt.
  const edge = smoothstep(radius.sub(0.18), radius, de).mul(body).mul(u.a.z);
  const pool = warp.x.mul(8.3).add(0.5);
  const shade = edge
    .mul(0.34)
    .add(pool.mul(0.16))
    .add(grain.mul(0.08))
    .add(0.52)
    .mul(float(1).sub(fade.mul(0.35)));
  const opacity = min(mask.mul(alive).mul(shade).mul(u.opacity), 1);
  const color = u.color.mul(float(1).sub(edge.mul(0.3)));
  return { color, opacity };
}

/** Xoay 36,87° (cos 0,8, sin 0,6): tách các lớp nhiễu khỏi trục lưới để không lộ mép thẳng. */
function rot(p: N): N {
  return vec2(p.x.mul(0.8).sub(p.y.mul(0.6)), p.x.mul(0.6).add(p.y.mul(0.8)));
}
