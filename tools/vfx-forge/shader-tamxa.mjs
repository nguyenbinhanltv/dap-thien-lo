#!/usr/bin/env node
// VFX shader-first (`?fxsh=1`) — HỌ TẦM XA + đặc biệt: Lôi tu, Đan sư, Hồn tu, Cổ tu, Cấm chế sư, Tuyệt Thức Kiếm Tu (Lâm Thồn), đòn thường tầm xa.
// Sinh `<id>__sh` LAI từ timeline Thủy Mặc hiện có: nét cọ `brush_arc` → cung shader (`sh_arc`); nét đứng Lôi → tia (`sh_bolt`); thêm hình shader theo kiểu chiêu
// (vòng `sh_ring`, trận đồ `sh_array`, khiên `sh_shield`, cung quét `sh_arc`, tia `sh_bolt`). GIỮ sprite Codex cho loang lớn/nứt/giấy xé/hiện thân/hình vẽ tay riêng của hướng
// (dan_*, hon_*, loi_*, tm_bloom/tm_tear/tm_cleft/tm_crack*/tm_poly/tm_splat) — bản shader thuần mất chất vẽ tay (bài học pilot -368). Chạy lại an toàn.
// Dùng: node tools/vfx-forge/shader-tamxa.mjs [id...]   (không đối số = mọi chiêu trong bảng); kèm ghi `packages/content/src/fxRegistryShTamxa.ts`.
// ĐÃ HOÀN THÀNH (R-10, 01/12): `<id>__sh` đã đổi thành bản chính; script này chuyển sprite → shader từ bản sprite cũ (không còn) nên KHÔNG chạy lại được. Giữ để tra cứu công thức.
console.error('script đã hoàn thành ở R-10; bản chính đã là bản shader-first. Xem lịch sử git để chạy lại.');
process.exit(1);
import fs from 'node:fs';

const DIR = 'packages/content/data/fx';
let seed = 4000;
const sh = (shape, o) => ({ type: 'mesh', shape, sweep: 0, erodeFrom: 0.55, ragged: 0.55, tone: 'body', alpha: 0.9, tier: 0, seed: seed++, ...o });
const arc = (o) => sh('sh_arc', o);
const ring = (o) => sh('sh_ring', { billboard: false, rot: [0, 0, 0], offset: [0, 0.3, 0], at: 'target', ...o });
const bolt = (o) => sh('sh_bolt', { billboard: true, at: 'target', offset: [0, 2.05, 0], scale: [1, 2.1, 1], ...o });
const array = (o) => sh('sh_array', { billboard: false, rot: [0, 0, 0], offset: [0, 0.12, 0], at: 'self', ...o });
const mai = (o) => sh('sh_mai', { billboard: true, at: 'target', tone: 'body', alpha: 0.8, erodeFrom: 0.6, ...o });
const shield = (o) => sh('sh_shield', { billboard: true, at: 'self', offset: [0, 1.2, 0], ...o });

// Giữ sprite (loang lớn/nứt/giấy xé/hiện thân/hình vẽ tay riêng): KHÔNG đổi sang shader.
const KEEP_SPRITE = /^(tm_(crack|cleft|tear|poly|ink|stain|seal|fig|sword|splat|arc|bloom)|dan_|hon_|loi_|cth_)/;
const k2 = (v, f) => (v === undefined ? undefined : Math.round(v * f * 100) / 100);
const num0 = (v) => (Array.isArray(v) ? v[0] : v);

/** Đổi một mesh nét cọ thành hình shader; null nếu giữ nguyên. `bolt`: nét đứng/chéo → tia (chỉ Lôi). */
function convertOne(e, mode) {
  if (mode === 'none' || e.type !== 'mesh' || KEEP_SPRITE.test(e.sprite ?? '')) return null;
  const base = { ...e };
  delete base.sprite;
  delete base.shape;
  delete base.rev;
  const s0 = num0(e.scale) ?? 1;
  const sT = num0(e.scaleTo);
  if (e.shape === 'brush_arc') return sh('sh_arc', { ...base, alpha: Math.min(1, (e.alpha ?? 0.9) * 1.2), scale: k2(s0, 0.72), scaleTo: k2(sT, 0.72), seed: seed++ });
  if (e.shape === 'sprite' && /^tm_brush/.test(e.sprite ?? '') && mode === 'bolt') {
    if (!e.billboard) return sh('sh_arc', { ...base, scale: k2(s0 * 1.4, 0.62), scaleTo: undefined, seed: seed++ });
    return sh('sh_bolt', { ...base, scale: [k2(s0, 0.85), k2(s0, 1.5), 1], alpha: Math.min(1, (e.alpha ?? 0.9) * 1.25), scaleTo: sT === undefined ? undefined : [k2(sT, 0.6), k2(sT, 1.5), 1], seed: seed++ });
  }
  return null;
}
const convertList = (list, mode) => list.map((e) => convertOne(e, mode) ?? e);

// ---- Mẫu hình shader theo kiểu chiêu (`tone`: thân = màu hướng tu theo bảng vfxPalette, 'shadow' = mực) ----
const P = {
  /** Đạn bay tầm xa: một nhát cung quét dọc đường bay + vòng chạm nhẹ. */
  shot: (r = 1) => [
    arc({ t: -0.1, dur: 0.3, at: 'ahead', offset: [0, 1.4, 0.4], rot: [0, 0, -12], scale: 3.2 * r, alpha: 0.4, tier: 1, move: { to: 'target', ahead: 9, ease: 'out' } }),
    ring({ t: 0.08, dur: 0.7, scale: 1.3 * r, scaleTo: 1.7 * r, alpha: 0.55 }),
  ],
  /** Vùng nổ: hai vòng xung kích lan ra quanh mục tiêu. */
  burst: (r = 1) => [array({ t: 0.04, dur: 0.9, at: 'target', scale: 2.5 * r, alpha: 0.7, tone: 'shadow' })],
  /** Trận đồ dưới đất (triệu hồi/vùng/trận pháp). */
  seal: (r0 = 2.4, at = 'target', dur = 1.5) => [array({ t: 0.02, dur, at, scale: Math.min(r0, 2.6), alpha: 0.75, tone: 'shadow' })],
  /** Khiên ôm thân. */
  ward: (r = 1.9) => [shield({ t: 0.02, dur: 1.1, scale: r, alpha: 0.8, tone: 'shadow' })],
  /** Hồi phục/hỗ trợ: vòng mờ lan nhẹ quanh thân + trận nhỏ. */
  mend: (r = 1.8) => [ring({ t: 0.05, dur: 1.0, at: 'self', scale: r, scaleTo: r * 1.25, alpha: 0.5 }), array({ t: 0.03, dur: 1.3, at: 'self', scale: r * 1.15, alpha: 0.55 })],
  /** Lướt bước: vệt cung theo hướng lướt. */
  dash: () => [arc({ t: -0.05, dur: 0.35, at: 'self', offset: [0, 0.9, 0.3], rot: [0, 0, -8], scale: 3.0, alpha: 0.5, tier: 1 })],
  /** Tia sét giáng từ trên. */
  strike: (d = 0) => [bolt({ t: -0.04 + d, dur: 0.32, offset: [0, 1.35, 0], scale: [0.9, 1.4, 1], tone: 'shadow', alpha: 0.6 }), bolt({ t: 0.02 + d, dur: 0.28, offset: [0.12, 1.35, 0], tone: 'body', alpha: 0.5, scale: [0.7, 1.4, 1] })],
  /** Thế đứng quanh thân (stance). */
  aura: (r = 1.5) => [ring({ t: 0, dur: 1.0, at: 'self', scale: r, alpha: 0.45, tone: 'shadow' })],
};

/** Hoa mai mực rải quanh mục tiêu (Mai Hoa Phong Ấn): n bông, nở lần lượt, trôi lên nhẹ. */
const blossoms = (n, spread = 1.6, t0 = 0.02) =>
  Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2 + 0.7;
    const r = spread * (0.45 + 0.55 * ((i * 37) % 10) / 10);
    return mai({ t: t0 + i * 0.06, dur: 0.9, offset: [Math.round(Math.cos(a) * r * 100) / 100, 0.9 + ((i * 53) % 10) / 10 * 1.4, Math.round(Math.sin(a) * r * 100) / 100], scale: 0.4 + ((i * 29) % 10) / 40, move: { to: 'self', rise: 0.5 } });
  });

const isPoly = (e) => e.type === 'mesh' && /^tm_poly/.test(e.sprite ?? ''); // khối đa diện wireframe (trông như hình debug) → thay hoa mai

/** Bảng chiêu: mode chuyển nét cọ ('arc' | 'bolt' | 'none') + hình shader thêm (thunk, vì seed chạy tuần tự). */
const SPEC = {
  // --- Lôi tu (phần còn lại): hình Codex loi_* GIỮ NGUYÊN (tia/mạng/xoắn vẽ tay), thêm tia sét + vòng shader ---
  skl_loi_chich: ['bolt', () => [...P.strike()]],
  skl_thiem_loi_bo: ['bolt', () => [...P.dash(), ...P.strike(0.05)]],
  skl_loi_lien: ['bolt', () => [...P.strike(), ...P.burst(0.9)]],
  skl_loi_the: ['bolt', () => P.aura(1.6)],
  skl_loi_giap: ['bolt', () => P.ward(1.7)],
  skl_loi_vong: ['bolt', () => [...P.ward(2.1), array({ t: 0.04, dur: 1.2, at: 'self', scale: 2.0, alpha: 0.6, tone: 'shadow' })]],
  skl_loi_dinh_nhat_kiem: ['none', () => []], // GIỮ SPRITE: tia shader tăng che thân (46% → 50%)
  // --- Đan sư ---
  skl_dan_hoa_chi: ['arc', () => P.shot(0.9)],
  skl_dan_hoa_vu: ['arc', () => []],
  skl_dan_hoa_phong_tran: ['arc', () => [...P.seal(3.2, 'area', 1.6), ...P.burst(1.0)]],
  skl_dan_lo: ['arc', () => P.seal(1.9, 'self', 1.4)],
  skl_duoc_vu: ['arc', () => P.mend(2.4)],
  skl_hoi_thien_dan_lo: ['arc', () => P.mend(2.2)],
  skl_hoi_xuan_quyet: ['arc', () => P.mend(2.0)],
  skl_lo_hoa_hoi_nguyen: ['arc', () => P.mend(1.7)],
  skl_luu_huong_bo: ['arc', () => P.dash()],
  skl_moc_linh_tran: ['arc', () => P.seal(2.6, 'self', 1.6)],
  skl_ngung_dan_ho_the: ['arc', () => P.ward(1.8)],
  skl_thien_dan_phap_gioi: ['arc', () => [...P.seal(3.0, 'self', 1.8), ...P.mend(2.6)]],
  skl_thuan_di_cuu_vien: ['arc', () => P.mend(2.4)],
  skl_anh_duoc_hoa_than: ['arc', () => P.mend(2.0)],
  fx_basic_dan_su: ['arc', () => [ring({ t: 0.06, dur: 0.5, scale: 1.0, scaleTo: 1.3, alpha: 0.5 })]],
  // --- Hồn tu ---
  skl_am_hon_trieu: ['arc', () => [arc({ t: 0, dur: 0.5, at: 'ahead', offset: [0, 1.0, 0.5], rot: [0, 0, 0], scale: 4.0, tone: 'shadow', alpha: 0.6, move: { to: 'target', ahead: 9, ease: 'out' } })]],
  skl_am_phong: ['none', () => []], // GIỮ SPRITE: vùng nổ shader che thân 60% (sprite 0%)
  skl_dinh_than_thuat: ['arc', () => P.seal(1.7, 'target', 1.2)],
  skl_hoang_tuyen_dan: ['arc', () => [...P.seal(2.6, 'target', 1.4), ...P.burst(0.9)]],
  skl_hon_chuong: ['arc', () => P.ward(1.9)],
  skl_hon_trao: ['none', () => []], // GIỮ SPRITE: cung shader che thân 25% (sprite 9%)
  skl_phe_hon: ['none', () => []], // GIỮ SPRITE: cung/vòng shader tăng che thân (sprite đã 48%)
  skl_suu_hon_thuat: ['arc', () => P.shot(0.9)],
  skl_tat_dau_thanh_binh: ['arc', () => P.seal(2.4, 'target', 1.5)],
  skl_te_phien: ['arc', () => P.aura(1.6)],
  skl_u_anh_bo: ['arc', () => P.dash()],
  fx_basic_hon_tu: ['arc', () => [ring({ t: 0.06, dur: 0.5, scale: 1.0, scaleTo: 1.3, alpha: 0.5, tone: 'shadow' })]],
  // --- Cổ tu ---
  skl_co_anh_bo: ['arc', () => P.dash()],
  skl_tha_co: ['none', () => []], // GIỮ SPRITE: cung shader che thân 26% (sprite 5%)
  skl_co_trieu: ['arc', () => []], // GIỮ SPRITE: trận/vòng vạch chia độ kiểu UI (đã bị loại ở #1132)
  skl_nuoi_co: ['arc', () => P.aura(1.5)],
  skl_co_chich: ['arc', () => P.shot(0.9)],
  skl_doc_vu: ['arc', () => P.burst(1.1)],
  skl_co_giap: ['arc', () => P.ward(1.7)],
  skl_hut_mau_co: ['none', () => []], // GIỮ SPRITE: cung shader che thân 20% (sprite 2%)
  skl_co_bao: ['none', () => []], // GIỮ SPRITE: lưỡi/cung shader to cắt mép khung, trận đồ vạch chia độ kém sprite
  skl_thu_co: ['arc', () => []], // GIỮ SPRITE: trận/vòng vạch chia độ kiểu UI (đã bị loại ở #1132)
  skl_hoa_co_vuong: ['arc', () => []], // GIỮ SPRITE: trận/vòng vạch chia độ kiểu UI (đã bị loại ở #1132)
  skl_phan_co_thuat: ['arc', () => []], // GIỮ SPRITE: trận/vòng vạch chia độ kiểu UI (đã bị loại ở #1132)
  skl_kim_thien_co: ['arc', () => P.ward(1.8)],
  skl_van_co_phe_the: ['arc', () => []], // GIỮ SPRITE: trận/vòng vạch chia độ kiểu UI (đã bị loại ở #1132)
  fx_basic_co_tu: ['arc', () => [ring({ t: 0.06, dur: 0.5, scale: 1.0, scaleTo: 1.3, alpha: 0.5 })]],
  // --- Cấm chế sư (phần còn lại; Bố Trận/Khôn Trận/Mẫu Đơn/Phiên Thiên Ấn/Phá Diệt Cấm đã ở shader-pilot.mjs, Phá Diệt Cấm thêm điểm nổ ở đây) ---
  skl_don_dia_bo: ['arc', () => P.dash()],
  skl_phong_cam: ['arc', () => [...P.seal(1.9, 'target', 1.2), ring({ t: 0.04, dur: 0.6, scale: 1.1, scaleTo: 1.4, alpha: 0.5 })]],
  skl_cam_chi: ['arc', () => P.shot(0.9)],
  skl_ho_tran: ['arc', () => [...P.seal(2.4, 'self', 1.6), ...P.ward(1.8)]],
  skl_tue_nguyet_cam: ['none', () => []], // GIỮ SPRITE: trận shader phủ màn hình 39% > sprite 35%
  skl_sinh_tu_cam: ['arc', () => P.seal(2.6, 'target', 1.5)],
  skl_dia_sat_tran: ['arc', () => [...P.seal(3.0, 'area', 1.6), ...P.burst(1.0)]],
  skl_thai_hu_ho_tran: ['arc', () => [...P.seal(3.2, 'self', 1.8), ...P.ward(2.0)]],
  skl_lac_thu_dai_tran: ['none', () => []], // GIỮ SPRITE: trận shader không tốt hơn (phủ 35% bằng sprite, cổng chập chờn)
  fx_formation_khon_tran: ['arc', () => []],
  fx_formation_mau_don_cam: ['arc', () => []],
  fx_basic_cam_che_su: ['arc', () => [arc({ t: 0, dur: 0.4, at: 'target', offset: [0, 1.4, 0], rot: [0, 0, -20], scale: 1.8, alpha: 1, tone: 'shadow', billboard: true })]],
  // --- Tuyệt Thức Kiếm Tu (Lâm Thồn): tím tro + mực + kim tuyến, KHÔNG đỏ ---
  fx_basic_tuyet_thuc: ['arc', () => [ring({ t: 0.06, dur: 0.5, scale: 1.0, scaleTo: 1.3, alpha: 0.5 })]],
  fx_tam_anh_kiem: ['arc', () => [ring({ t: 0.1, dur: 0.7, scale: 1.4, alpha: 0.55 })]],
  fx_sat_y_tu_loi: ['arc', () => P.aura(1.4)],
  skl_mai_hoa_phong_an: ['none', () => blossoms(10, 1.7), isPoly],
  skl_ngung_than_an: ['arc', () => blossoms(4, 2.0), isPoly],
  skl_ho_phong_hoan_vu: ['arc', () => P.ward(1.9)],
  skl_co_chi_tran_the: ['none', () => blossoms(12, 2.6), isPoly],
  // Phá Diệt Cấm (bản pilot đã có trận đồ): thêm điểm nổ sáng ở tâm trận; xử lý ở khối PHA_DIET bên dưới.
};

const ids = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(SPEC);
for (const id of ids) {
  const fp = `${DIR}/${id}__sh.json`;
  const src = `${DIR}/${id}.json`;
  if (!SPEC[id] || !fs.existsSync(src)) {
    console.log(`${id}: bỏ qua (không có công thức hoặc timeline gốc)`);
    continue;
  }
  seed = 4000;
  const [mode, extra, drop] = SPEC[id];
  const base = JSON.parse(fs.readFileSync(src, 'utf8'));
  const conv = (list) => convertList(list, mode);
  const out = { ...base, skill: `${id}__sh`, events: [...conv(base.events.filter((e) => !drop?.(e))), ...extra()] };
  delete out.replaces;
  if (base.variants) out.variants = Object.fromEntries(Object.entries(base.variants).map(([k, v]) => [k, conv(v.filter((e) => !drop?.(e)))]));
  if (base.combo) out.combo = Object.fromEntries(Object.entries(base.combo).map(([k, v]) => [k, conv(v)]));
  const b2 = { ...base };
  delete b2.replaces;
  if (JSON.stringify({ ...out, skill: id }) === JSON.stringify(b2)) {
    if (fs.existsSync(fp)) fs.unlinkSync(fp);
    console.log(`${id}: không có gì khác bản sprite, bỏ`);
    continue;
  }
  fs.writeFileSync(fp, JSON.stringify(out, null, 2) + '\n');
  console.log(`${id}__sh: ${out.events.length} sự kiện`);
}

// ---- Đăng ký: file riêng để không đụng fxRegistry.ts của worker khác (fxRegistry.ts chỉ import + trải mảng này) ----
const all = fs
  .readdirSync(DIR)
  .filter((f) => f.endsWith('__sh.json'))
  .map((f) => f.slice(0, -5))
  .filter((n) => Object.hasOwn(SPEC, n.replace(/__sh$/, '')))
  .sort();
const body =
  `// SINH TỰ ĐỘNG bởi tools/vfx-forge/shader-tamxa.mjs — timeline \`<id>__sh\` họ tầm xa (phát khi \`?fxsh=1\`). Đừng sửa tay.\n` +
  all.map((n) => `import ${n.replace(/^(?=\d)/, '_')} from '../data/fx/${n}.json';`).join('\n') +
  `\n\nexport const FX_SH_TAMXA = [\n${all.map((n) => `  ${n},`).join('\n')}\n];\n`;
fs.writeFileSync('packages/content/src/fxRegistryShTamxa.ts', body);
console.log(`đăng ký ${all.length} timeline __sh họ tầm xa`);
