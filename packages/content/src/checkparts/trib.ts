// Tách từ check.ts (tối ưu Đợt E): trib.

import { ITEM, LEVELS, MONSTER, RECIPES } from '../index';
import {
  PEAK_LEVELS,
  TRIB_DEFS,
  TRIB_IDS,
  TRIB_MECHANIC_IDS,
  tribForLevel,
  peakGated,
} from '@dtl/shared';

import { err } from './base';
import { needStr } from './palette';
// ---- Độ kiếp theo dữ liệu (E1-F) ----
{
  const peaks = new Set<number>(PEAK_LEVELS);
  const seenFrom = new Set<number>();
  for (const id of TRIB_IDS) {
    const d = TRIB_DEFS[id];
    const w = `độ kiếp ${id}`;
    if (d.chain) {
      // Kiếp chuỗi (TN-4): hoặc đã gắn vào thang cấp (to = from + 1), hoặc còn là mốc tạm (to = from) thì chưa được bật cho người chơi.
      if (d.to !== d.from && d.to !== d.from + 1) err(`${w}: kiếp chuỗi cần to = from (mốc tạm) hoặc to = from + 1`);
      if (d.to === d.from && d.enabled) err(`${w}: kiếp chuỗi chưa gắn vào thang cấp (to = from) thì không được bật`);
    } else if (!peaks.has(d.from) || d.to !== d.from + 1) err(`${w}: from ${d.from} phải là đại viên mãn và to = from + 1`);
    if (d.to > d.from) {
      if (seenFrom.has(d.from)) err(`${w}: hai kiếp cùng from ${d.from}`);
      seenFrom.add(d.from);
    }
    if (d.item !== null && !ITEM.get(d.item)) err(`${w}: vật phẩm đột phá ${d.item} không tồn tại`);
    if (d.enabled && d.item === null) err(`${w}: bật (enabled) mà chưa có vật phẩm đột phá`);
    if (d.room !== 'world' && d.room !== 'tribulation') err(`${w}: room phải là world hoặc tribulation`);
    if (d.level !== undefined) {
      const lv = LEVELS[d.level];
      if (d.room !== 'tribulation' || !lv?.tribulation || !lv.dungeon)
        err(`${w}: level ${d.level} phải là sân độ kiếp (tribulation + dungeon) và room = tribulation`);
    }
    if (!(d.duration > 0) || !(d.firstDelay >= 0) || !(d.failXpLoss >= 0 && d.failXpLoss <= 0.5) || !(d.pillMax >= 0))
      err(`${w}: thời lượng/phạt/đan ngoài khoảng`);
    if (!d.phases.length) err(`${w}: thiếu pha`);
    let prev = 0;
    const ids = new Set<string>();
    d.phases.forEach((p, i) => {
      const pw = `${w}, pha ${p.id}`;
      if (ids.has(p.id)) err(`${pw}: trùng id pha`);
      ids.add(p.id);
      if (!(p.end > prev)) err(`${pw}: mốc end phải tăng dần`);
      prev = p.end;
      if (i === d.phases.length - 1 && p.end !== d.duration) err(`${pw}: pha cuối phải kết thúc đúng lúc duration (${d.duration})`);
      if (!(p.gap > 0) || (p.gapEnd !== undefined && !(p.gapEnd > 0))) err(`${pw}: gap phải > 0`);
      if (p.extra && (p.extraR === undefined || p.extraPct === undefined)) err(`${pw}: có extra thì cần extraR và extraPct`);
      for (const pct of [p.aimPct, p.extraPct, p.net?.pct, p.final?.pct, p.grid?.pct])
        if (pct !== undefined && !(pct >= 0 && pct <= 0.9)) err(`${pw}: phần trăm sát thương ngoài [0, 0,9]`);
      if (p.kind === 'hoa' && !p.grid) err(`${pw}: pha hoa cần grid`);
      if (p.grid && p.grid.pick > p.grid.cols * p.grid.rows) err(`${pw}: pick vượt số ô`);
      if (p.final && p.final.guardShare !== undefined && !(p.final.guardShare >= 0 && p.final.guardShare <= 0.6))
        err(`${pw}: guardShare ngoài [0, 0,6]`);
      if (p.mechanic && !(TRIB_MECHANIC_IDS as readonly string[]).includes(p.mechanic)) err(`${pw}: cơ chế ${p.mechanic} chưa đăng ký`);
      if (p.shadows && !MONSTER.get('mon_tam_ma')) err(`${pw}: thiếu quái mon_tam_ma`);
      needStr(`ui.trib.${id}.${p.id}`);
      needStr(`ui.trib.${id}.${p.id}.hint`);
      if (p.final) needStr(`ui.trib.${id}.${p.id}.hint2`);
    });
    needStr(`ui.trib.${id}.title`);
  }
  // Kiếp đã bật cho người chơi phải có vật phẩm đột phá thật, chế được, nhặt được; cơ chế `dan_tran` phải có thông số Đan Trận (E2-D).
  for (const [id, d] of Object.entries(TRIB_DEFS)) {
    if (d.enabled && d.item) {
      if (!ITEM.get(d.item)) err(`độ kiếp ${id}: vật phẩm ${d.item} không tồn tại`);
      if (!RECIPES.some((r) => r.output.id === d.item)) err(`độ kiếp ${id}: ${d.item} không có công thức chế`);
    }
    if (d.enabled && !d.item && id !== 'truc_co') err(`độ kiếp ${id}: bật mà chưa có vật phẩm đột phá`);
    for (const p of d.phases) {
      if (p.mechanic === 'dan_tran') {
        const dt = p.danTran;
        if (
          !dt ||
          !(
            dt.r > 0 &&
            dt.fill > 0 &&
            dt.drain >= 0 &&
            dt.sweepEvery > 0 &&
            dt.sweepLen > 0 &&
            dt.sweepW > 0 &&
            dt.sweepWarn > 0 &&
            dt.sweepPct > 0 &&
            dt.sweepPct < 1
          )
        )
          err(`độ kiếp ${id}/${p.id}: thiếu hoặc sai thông số danTran`);
        else if (dt.fill > p.end - (d.phases[d.phases.indexOf(p) - 1]?.end ?? 0))
          err(`độ kiếp ${id}/${p.id}: fill dài hơn pha, không thể ngưng đan`);
      }
      if (p.mechanic === 'tia_xich') {
        const x = p.tiaXich;
        if (
          !x ||
          !(x.every > 0 && x.len > 0 && x.w > 0 && x.warn > 0 && x.pct > 0 && x.pct < 1 && x.endR > 0 && x.endPct > 0 && x.endPct < 1)
        )
          err(`độ kiếp ${id}/${p.id}: thiếu hoặc sai thông số tiaXich`);
      }
      if (p.mechanic === 'xuat_khieu') {
        const x = p.xuatKhieu;
        if (!x || !(x.dur > 0 && x.cd >= x.dur) || !p.grid)
          err(`độ kiếp ${id}/${p.id}: xuat_khieu cần xuatKhieu {dur, cd >= dur} và lưới ô lửa (grid)`);
      }
      if (p.mechanic === 'dan_loi') {
        const x = p.danLoi;
        if (!x || !(x.ring > 0 && x.steleR > 0 && x.first >= 0 && x.every > 0 && x.warn > 0 && x.pct > 0 && x.pct < 1 && x.r > 0))
          err(`độ kiếp ${id}/${p.id}: thiếu hoặc sai thông số danLoi`);
        else if (!(x.first + 5 * x.every <= p.end - (d.phases[d.phases.indexOf(p) - 1]?.end ?? 0)))
          err(`độ kiếp ${id}/${p.id}: pha dẫn lôi quá ngắn để thắp đủ năm bia`);
      }
      if (p.mechanic === 'nhat_thuc') {
        const x = p.nhatThuc;
        if (
          !x ||
          !MONSTER.get(x.boss) ||
          !(
            x.dist > 0 &&
            x.smashEvery > 0 &&
            x.smashWarn > 0 &&
            x.smashR > 0 &&
            x.every > 0 &&
            x.warn > 0 &&
            x.r > 0 &&
            x.stun > 0 &&
            x.shieldEvery > 0 &&
            x.pct > 0 &&
            x.pct < 1 &&
            x.smashPct > 0 &&
            x.smashPct < 1
          )
        )
          err(`độ kiếp ${id}/${p.id}: thiếu hoặc sai thông số nhatThuc (boss phải tồn tại)`);
        if (!d.phases.some((q) => q.danLoi)) err(`độ kiếp ${id}/${p.id}: nhat_thuc cần một pha dan_loi trước đó (bia của kiếp)`);
      }
      if (p.mechanic === 'hoi_dao') {
        const x = p.hoiDao;
        if (
          !x ||
          !(
            x.ring > 0 &&
            x.gateR > 0 &&
            x.rounds >= 1 &&
            x.first >= 0 &&
            x.ask > 0 &&
            x.rest >= 0 &&
            x.pct > 0 &&
            x.pct < 1 &&
            x.heal >= 0 &&
            x.heal < 1
          )
        )
          err(`độ kiếp ${id}/${p.id}: thiếu hoặc sai thông số hoiDao`);
        else {
          // Ba Đạo Môn không chồng nhau, và đủ thời gian trong pha cho mọi vòng.
          if (!(x.ring * 2 * Math.sin(Math.PI / 3) > x.gateR * 2))
            err(`độ kiếp ${id}/${p.id}: hoiDao ba cổng chồng nhau (ring ${x.ring}, gateR ${x.gateR})`);
          if (!(x.first + x.rounds * (x.ask + x.rest) - x.rest <= p.end - (d.phases[d.phases.indexOf(p) - 1]?.end ?? 0)))
            err(`độ kiếp ${id}/${p.id}: pha hỏi đạo quá ngắn cho ${x.rounds} vòng`);
        }
      }
      if (p.mechanic === 'am_lan') {
        const x = p.amLan;
        if (
          !x ||
          !(
            x.ring > 0 &&
            x.keep >= 0 &&
            x.first >= 0 &&
            x.every > 0 &&
            x.seed >= 0 &&
            x.grow > 0 &&
            x.hold >= 0 &&
            x.r0 > 0 &&
            x.r1 > x.r0 &&
            x.max >= 1 &&
            x.tick > 0 &&
            x.dps > 0 &&
            x.dps * x.tick < 1
          )
        )
          err(`độ kiếp ${id}/${p.id}: thiếu hoặc sai thông số amLan`);
        // Vực lan phải chậm hơn người chạy (7 m/s) để né được.
        else if (!((x.r1 - x.r0) / x.grow < 6)) err(`độ kiếp ${id}/${p.id}: amLan lan nhanh hơn người chạy được`);
      }
      if (p.mechanic === 'duong_dap') {
        const x = p.duongDap;
        if (
          !x ||
          !(
            x.first >= 0 &&
            x.every > x.windup &&
            x.windup > x.win &&
            x.win >= 0.8 &&
            x.pct > 0 &&
            x.pct < 0.5 &&
            x.cut > 0 &&
            x.cut < 1 &&
            x.heal >= 0 &&
            x.heal < 1
          )
        )
          err(`độ kiếp ${id}/${p.id}: thiếu hoặc sai thông số duongDap (cửa sổ phản đòn >= 0,8 s cho nhịp GCD, đòn < 50% khí huyết)`);
      }
      if (p.final?.gateSteles !== undefined && !(p.final.gateSteles >= 1 && p.final.gateSteles <= 5 && d.phases.some((q) => q.danLoi)))
        err(`độ kiếp ${id}/${p.id}: gateSteles ngoài 1–5 hoặc thiếu pha dan_loi`);
      if (p.mechanic === 'tam_canh') {
        const x = p.tamCanh;
        if (!x || !(x.hurt > 0 && x.hit >= 0 && x.skillEvery > 0 && x.skillWarn > 0 && x.skillPow > 0) || !p.shadows)
          err(`độ kiếp ${id}/${p.id}: tam_canh cần tamCanh {hurt, hit, skillEvery, skillWarn, skillPow} và shadows`);
      }
    }
  }
  if (!tribForLevel(19)?.enabled) err('độ kiếp Kết Đan (cấp 19) phải đang bật (E2-D)');
  if (peakGated(19) || peakGated(23) || peakGated(27))
    err('peakGated: không còn bình cảnh nào bị chặn (Trúc Cơ 19, Kết Đan 23, Nguyên Anh 27 đã mở)');
  if (!tribForLevel(27)?.enabled) err('độ kiếp Hóa Thần (cấp 27) phải đang bật (E4-D)');
  if (!tribForLevel(23)?.enabled) err('độ kiếp Nguyên Anh (cấp 23) phải đang bật (E3-L)');
  if (TRIB_DEFS.truc_co.room !== 'world' || !TRIB_DEFS.truc_co.enabled) err('độ kiếp truc_co: phải chạy ở room world và đang bật');
}
