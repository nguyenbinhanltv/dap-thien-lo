// R-8: tách từ game/engine.ts (hàm nhận `g: Game`, trước là phương thức private của lớp Game).
import { ANIM_FX, CUTIN_FREEZE_MS, cutinArt } from '../character/animFx';
import { flyTimeline } from '../fx/flyTimeline';
import { PATH_TP, tpPathOf } from '../character/pathTp';
import * as THREE from 'three/webgpu';
import {
  type DmgMsg,
  type FxMsg,
  type HazardMsg,
  MF_BURROW,
  MF_CHANT,
  MF_FACE,
  PF_DEAD,
  PF_FLYING,
  type SysMsg,
  PF_SOUL,
  inSkyBand,
  HIT_TIER_ORDER,
  hitTierOfPower,
  strikeTier,
} from '@dtl/shared';
import { groundAt } from '../../base/levelCtx';
import { FLAGS } from '../../base/flags';
import { ITEM, METHOD_SKILLS, MONSTER, pathBasicOf, t } from '@dtl/content';
import { MON_BURROW_DIRT, type MonFlagEdge } from '../entities/monFlags';
import { fxColor, METHOD_FX, playMethodFx, playVariantExtras } from '../fx/methodFx';
import { pushLog, pushToast, set } from '../../ui/store';
import { sysChannel } from '../../ui/u2/hud/chatChannel';
import { duck, lootChime, playSting, type Sfx, sfx } from '../audio/audio';
import { FootstepDriver } from '../audio/footsteps';
import { gearLootTier, LOOT_ARC, LOOT_BOUNCE, LOOT_TIERS, lootColor, lootTier } from '../../render/vfx/loot';
import { type MonVis, type PlayerVis } from '../entities/entities';
import { SoulVis, type SoulScout } from '../fx/soulVis';
import { CloneVis } from '../fx/cloneVis';
import { skipOthersFx } from '../fx/fxBudget';
import { HEAL_BIG_FRAC, hitScaleOf, LIGHT_HIT_SCALE, type HitPoint } from '../fx/hitFx';
import { SHAKE } from '../camera/shake';
import { fxTriggered, replacedFx } from '../fx/skillFx';
import { dashSkillIdOf } from '../combat/skillPose';
import { type SkillEvent } from '../character/view';
import { hitStopScale } from '../fx/fxSettings';
import { hitPitch, hitStopOf, layersOf, materialOf, shakeOf, tierFromTr, WHOOSH_GAIN, whooshDelay, type HitCtx } from '../combat/hitjuice';
import { DASH_LOOKBACK, HIT_CTX_TTL, HIT_WAIT, KNOCKDOWN_FRAC, QUIET, SKILL_INFO, STINGS, _v, _v2 } from './common';
import { skipCine } from './cine';
import { pruneRareLoot } from './hudSync';
import type { Game } from '../engine';
import { castMark } from '../debug/sfxCast';
import { labDmg } from '../../ui/lab/v2/labBus';
import { logger } from '../../base/log';

const audioLog = logger('audio');

/**
 * Sự kiện chiêu của máy trạng thái (K-4) → tiếng vung đặt lịch theo đồng hồ AudioContext, và xả hàng chờ đúng khung `hit`:
 * tiếng trúng, hit-stop, rung camera của đòn rơi cùng khung hoạt ảnh ra đòn.
 */
export function onSwingEvent(eng: Game, sid: string, e: SkillEvent): void {
  // Xưởng âm thanh của phòng thử: mốc chiêu của mình (không làm gì khi đầu dò tắt).
  if (sid === eng.sid) castMark(e.kind, e.skill, e.combo, e.index, e.hitIn);
  if (e.kind === 'windup') {
    eng.swinging.begin(sid, e.hitIn ?? 0, performance.now());
    const whoosh = SKILL_INFO.get(e.skill);
    if (whoosh && (whoosh.fx === 'sword' || whoosh.fx === 'slash') && !eng.disposed) {
      const mine = sid === eng.sid;
      const pv = eng.ents?.players.get(sid);
      const vol = mine ? WHOOSH_GAIN : pv ? volumeAt(eng, pv.x, pv.z) * WHOOSH_GAIN * 0.6 : 0;
      if (vol > 0) {
        eng.whooshAt.set(sid, performance.now());
        sfx('sword', vol, pv, false, { delay: whooshDelay(e.hitIn ?? 0), rate: hitPitch(e.combo === 2) });
      }
    }
  } else if (e.kind === 'hit') {
    eng.swinging.delete(sid);
    eng.lastHit.set(sid, { skill: e.skill, index: e.index, combo: e.combo, kb: e.kb, at: performance.now() });
    if (eng.lastHit.size > 64) for (const [k, v] of eng.lastHit) if (performance.now() - v.at > 2000) eng.lastHit.delete(k);
    // Vật thể vỡ (S1c): chiêu của mình cấp vừa trở lên vỡ vật ở điểm trước mặt (tầm ngắn của chiêu, tối đa 4 m).
    if (sid === eng.sid) breakAhead(eng, e.skill, e.combo);
    // Cận cảnh chiêu tối thượng của mình: lúc ra đòn.
    if (sid === eng.sid && SKILL_INFO.get(e.skill)?.ult) eng.ultCamT = 0;
    eng.flushing = true;
    for (const m of eng.hitQ.release(sid)) applyDmg(eng, m, eng.lastHit.get(sid));
    eng.flushing = false;
  } else if (e.kind === 'cancel' || e.kind === 'end') {
    eng.swinging.delete(sid);
    for (const m of eng.hitQ.release(sid)) applyDmg(eng, m, undefined);
  }
}

function ensureSoulVis(eng: Game): SoulVis {
  eng.soulVis ??= new SoulVis(eng.scene, () => null);
  return eng.soulVis;
}

export function ensureCloneVis(eng: Game): CloneVis {
  eng.cloneVis ??= new CloneVis(eng.scene, eng.vfx!, eng.sid, () => null);
  return eng.cloneVis;
}

/** Nguyên anh (bản thu nhỏ) của mọi người đang thám thính, thân xác bỏ lại của mình, gợn linh khí dưới chân khi ngự không. */
export function updateSoulVis(eng: Game, dt: number): void {
  const e = eng.ents;
  if (!e) return;
  const scouts: SoulScout[] = [];
  for (const [sid, v] of e.players) {
    const fl = v.s.fl;
    if ((fl & PF_SOUL) !== 0 && (fl & PF_DEAD) === 0) scouts.push({ sid, x: v.x, y: v.y, z: v.z, yaw: v.yaw, speed: v.speed });
  }
  const body = null;
  // Ngự không: gợn linh khí dưới chân người đang bay không kiếm (tối đa 3 người gần, mỗi 0,8 s).
  const now = performance.now();
  const skyers: PlayerVis[] = [];
  if (now - eng.skyRippleAt > 800) {
    for (const v of e.players.values()) {
      if (skyers.length >= 3) break;
      if ((v.s.fl & PF_FLYING) === 0 || (v.s.fl & PF_SOUL) !== 0 || !inSkyBand(v.s.lv, v.y, groundAt(v.x, v.z))) continue;
      if (Math.hypot(v.x - eng.renderPos.x, v.z - eng.renderPos.z) > 40) continue;
      skyers.push(v);
    }
  }
  if (!eng.soulVis && scouts.length === 0 && skyers.length === 0) return;
  const vis = ensureSoulVis(eng);
  if (skyers.length) {
    eng.skyRippleAt = now;
    for (const v of skyers) vis.skyRipple(v.x, v.y - 0.1, v.z, now);
  }
  if (body && !eng.soulBody) eng.soulBodyYaw = e.players.get(eng.sid)?.yaw ?? 0;
  eng.soulBody = !!body;
  vis.update(dt, scouts, body, now, eng.sid, eng.soulBodyYaw);
}

export function handleFx(eng: Game, m: FxMsg, held = false): void {
  const v = eng.vfx;
  const e = eng.ents;
  if (!v || !e || eng.disposed) return;
  const src = m.src ?? '';
  const dst = m.dst ?? '';
  const pSrc = e.players.get(src);
  if (src && dst && !held) eng.fxDst.set(src, dst);
  if (src && !held) {
    eng.fxVar.set(src + ':' + m.t, m.v ?? m.tb);
    if (m.ox !== undefined && m.oz !== undefined) eng.fxOrigin.set(src, { x: m.ox, z: m.oz });
    else eng.fxOrigin.delete(src);
    if (m.x !== undefined && m.z !== undefined) eng.fxArea.set(src, { x: m.x, z: m.z, r: m.r ?? 8 });
    else eng.fxArea.delete(src);
  }
  // Timeline theo S.FX cho cảnh lớn (đột phá, độ kiếp, thuấn di, nguyên anh): chạy trước cả đường nguyên anh/thuấn di cũ (không thay, chỉ thêm lớp hình).
  const tlPre = pSrc && !held ? fxTriggered(m.t, eng.methodOfPlayer(src), m.v ?? m.tb) : undefined;
  // Chiêu lướt có timeline `__kiem` (bộ VFX Kiếm tu): bản đó THAY timeline lướt cũ (không phát chồng hai bộ hình/âm/rung/khựng)
  const kiemDash = pSrc && !held ? eng.skillPoses.dashOf(m.t) : undefined;
  const kiemDashId = kiemDash ? (dashSkillIdOf(m.t, m.s, eng.methodOfPlayer(src)) ?? kiemDash.id) : undefined;
  const kiemOwns = !!kiemDashId && !!eng.skillFx?.hasKiem(kiemDashId);
  if (tlPre && !kiemOwns && typeof pSrc?.model.performClock === 'function') eng.skillFx?.startFromFx(src, tlPre);
  if (!held) {
    // Động tác chiêu; đòn của mình đang vào thế thì giữ hiệu ứng + tiếng tới đúng lúc ra đòn.
    // Lướt (K-2): hình trượt từ chỗ cũ tới chỗ server đặt, và cắt phần thu về của chiêu đang phát (K-4).
    const dashSkill = pSrc ? eng.skillPoses.dashOf(m.t) : undefined;
    if (pSrc && dashSkill) {
      // Bộ VFX Kiếm tu: lướt đi đường S.FX nên phát timeline `<id>__kiem` ở đây (xem `SkillFx.startKiem`)
      if (kiemDashId) eng.skillFx?.startKiem(src, kiemDashId);
      const from = e.posAgo(src, DASH_LOOKBACK);
      // Lướt có sát thương (Thiết Bích Xung, Nghịch Kiếm Chuyển Phong…) vung đao khi lao (C3e); lướt thuần vẫn lăn.
      if (from) pSrc.model.dashFrom?.(from.x, from.z, m.d ?? 0.3, (dashSkill.power ?? 0) > 0);
    }
    const dstV = dst ? (e.monsters.get(dst) ?? e.players.get(dst)) : undefined;
    const gap =
      pSrc && dstV
        ? Math.hypot(dstV.x - pSrc.x, dstV.z - pSrc.z) -
          ('model' in dstV && 'def' in dstV.model ? ((dstV.model as { def?: { scale?: number } }).def?.scale ?? 1) : 0.5)
        : undefined;
    const hold = eng.skillPoses.onFx(m.t, pSrc?.model, src === eng.sid, performance.now(), {
      n: m.n,
      gap,
      method: eng.methodOfPlayer(src),
      skill: m.s,
    });
    if (hold > 0) {
      setTimeout(() => eng.onFx(m, true), hold * 1000);
      return;
    }
  }
  playFxSound(eng, m.t, src, m.dst ?? '', m.x, m.z);
  // Ngân sách hiệu ứng không dính tới mình (M6-3): đông thì bỏ phần trang trí; động tác, âm thanh vẫn giữ.
  const involvesMe = src === eng.sid || dst === eng.sid;
  if (!involvesMe) {
    const at = m.t === 'rain' ? { x: m.x ?? 0, z: m.z ?? 0 } : (e.players.get(m.t === 'bite' ? dst : src) ?? e.monsters.get(src));
    const dist = at ? Math.hypot(at.x - eng.renderPos.x, at.z - eng.renderPos.z) : 0;
    if (skipOthersFx(m.t, { involvesMe, live: v.pool.live, dist })) {
      // Cú cắn vẫn phát động tác của quái, chỉ bỏ chớp sáng ở người bị cắn.
      if (m.t === 'bite') e.monsters.get(src)?.model.attack();
      return;
    }
  }
  const posSrc = (out: THREE.Vector3) => e.chestOf(src, out);
  const posDst = (out: THREE.Vector3) => e.chestOf(dst, out);
  // Màu theo công pháp (chiêu chung đổi màu khi đã chọn công pháp) và hình dạng theo biến thức / cấp chiêu.
  const tint = (d: number) => fxColor(m, d);
  const mctx = { v, m, src: posSrc, dst: posDst, mine: src === eng.sid, flash: (a: number) => eng.post?.flash(a) };
  // Đòn thường chém quét của hướng cận chiến (Kiếm tu): vệt quạt trên sàn đúng hình vùng quét server dùng (`PathBasic.arc`: bán kính, góc mở,
  // hướng người đánh → mục tiêu). Chỉ là hình: ai trúng do server quyết.
  if (m.t === 'sword') {
    const arc = pathBasicOf({ combo: true }, eng.methodOfPlayer(src))?.arc;
    if (arc && e.chestOf(src, _v) && e.chestOf(dst, _v2))
      v.arcSlash(_v.x, _v.z, Math.atan2(_v2.x - _v.x, _v2.z - _v.z), arc.r, (arc.deg * Math.PI) / 360, tint(0xe6f6ff));
  }
  // Timeline kích hoạt theo S.FX (lướt: không có động tác riêng) hoặc đã thay hình cũ của công pháp (chỉ khi model phát sự kiện chiêu).
  if (METHOD_FX.has(m.t)) {
    if (!(replacedFx(m.t) && typeof pSrc?.model.performClock === 'function')) playMethodFx(mctx);
    // Chiêu tối thượng của mình: thẻ ngắn 0,6 giây (viền sáng, tên chiêu), không khóa input.
    const ult = src === eng.sid ? METHOD_SKILLS.find((s) => s.fx === m.t && s.ult) : undefined;
    // Thân Pháp T7/TP-3 (cờ ?thanphap): chiêu cuối có tranh cut-in thì khựng trình diễn 0,5 s (chỉ hình, không đụng server/input) và hiện cut-in.
    const mine = eng.ents.players.get(eng.sid);
    const cutin =
      ult && ANIM_FX.cutin && PATH_TP[tpPathOf(mine?.mt) ?? '']?.cutin
        ? cutinArt(mine?.look.g ?? 'm')
        : null;
    if (cutin && eng.shake.enabled) eng.fxSlow = { scale: 0.04, until: performance.now() + CUTIN_FREEZE_MS };
    if (ult)
      set({
        ultCard: {
          id: ++eng.ultCardId,
          skill: ult.id,
          color: m.c ?? 'ffffff',
          until: Date.now() + (cutin ? 900 : 600),
          ...(cutin && { cutin }),
        },
      });
    return;
  }
  // Chiêu đã có dòng thời gian hiệu ứng (data/fx/<id>.json): hình do `SkillFx.runner` phát theo sự kiện chiêu, bỏ hình cũ.
  // Chỉ khi người ra chiêu có model phát sự kiện chiêu (SkinnedCharacter): model khối (`?models=legacy`, nạp lỗi) không có, giữ hình cũ.
  if (replacedFx(m.t) && typeof pSrc?.model.performClock === 'function') {
    return;
  }
  if (m.v) playVariantExtras(mctx, tint(0xbfeaff));
  switch (m.t) {
    case 'sword':
    case 'slash':
    case 'thunder': {
      if (!e.chestOf(src, _v)) break;
      if (m.t === 'sword') {
        // Phi kiếm: tới nơi để lại một dấu chém chéo nhỏ (không lớp mực, đòn thường đánh liên tục).
        // Dạ Họa: bỏ dấu chém chéo cũ ở điểm tới (vết va `fx_hit_cut` của HitFx đã vẽ đúng chỗ đó; hai lớp chồng nhau che thân quái).
        v.swordShot(_v, posDst, tint(0xbfeaff), 1, 0.2, FLAGS.da ? undefined : (at) => v.slashMark(posDst, 0xcff3ff, 0.55, -0.55, 0.2, false, at.clone()));
      } else if (m.t === 'slash') v.slash(_v, posDst, tint(0x8fdcff));
      else if (e.chestOf(dst, _v2)) {
        v.swordShot(_v, posDst, tint(0xfff3b0), 1.8, 0.16);
        // Lôi Đình Nhất Kiếm: nhát chém dọc lớn (biến thể đứng của kiếm khí) cùng lúc sét đánh.
        v.slashVertical(posDst, 0xfff3b0, 1.3);
        v.lightning(_v2.x, _v2.y - 1, _v2.z, 0xfff0a8, 1.3, m.sd);
        if (src === eng.sid || dst === eng.sid) eng.post?.flash(0.25);
      }
      break;
    }
    case 'rain':
      v.swordRain(m.x ?? 0, m.y ?? 0, m.z ?? 0, m.r ?? 8, tint(0x9fe0ff), m.sd, src === eng.sid);
      break;
    case 'bite': {
      // Chỉ động tác: hình trúng (vệt cào / dấu cắn theo hệ quái) do `hitVisual` phát khi tin sát thương tới.
      e.monsters.get(src)?.model.attack();
      break;
    }
    case 'heal':
      // Hình hồi máu do `hitVisual` (DmgMsg heal → `HitFx.heal`) phát; không vẽ thêm trụ sáng.
      break;
    case 'shield':
      // Hình khiên do `StatusFx` vẽ theo cờ `PF_SHIELD` (mai rùa, vỡ khi hết); tin này chỉ còn để âm/hiệu ứng khác.
      break;
  }
}

/** Vùng báo do boss thả (màu ma khí) hay quái thường (son đỏ). */
export function isBossSrc(eng: Game, src: string | undefined): boolean {
  const t = src ? eng.view.monsters.get(src)?.t : undefined;
  return !!t && !!MONSTER.get(t)?.boss;
}

/**
 * Độ chớp toàn cảnh khi một tia sét đánh xuống: sấm độ kiếp của mình chớp rõ, tia gần mình chớp nhẹ
 * theo khoảng cách, xa hơn 45 m thì không. Chỉ là lớp hình.
 */
export function lightningFlash(eng: Game, m: HazardMsg): number {
  if (m.kind !== 'lightning') return 0;
  if (m.src === eng.sid) return 0.32;
  const d = Math.hypot(m.x - eng.renderPos.x, m.z - eng.renderPos.z);
  return d < 45 ? 0.18 * (1 - d / 45) : 0;
}

/** Rung khi vùng nổ: chỉ sấm độ kiếp của mình hoặc boss đập đất gần mình. */
export function shakeForHazard(eng: Game, m: HazardMsg): void {
  if (eng.disposed || !m.src) return;
  const d = Math.hypot(m.x - eng.renderPos.x, m.z - eng.renderPos.z);
  if (m.src === eng.sid) {
    if (d < m.r + 12) eng.shake.kick(SHAKE.thunder * (d < m.r + 1 ? 1 : 0.6));
  } else if (eng.ents?.monsters.get(m.src)?.model.def.boss && d < Math.max(m.r, m.w ?? 0) + 8) {
    eng.shake.kick(SHAKE.slam);
  }
}

function playFxSound(eng: Game, t: string, src: string, dst: string, x?: number, z?: number): void {
  // Sự kiện của chính mình có nhạc ngắn (sting) riêng: lên tầng và đột phá thay hẳn jingle SFX;
  // tử vong giữ tiếng ngã (SFX) và thêm sting. Chưa có file/tắt tiếng thì dùng SFX như cũ.
  const sting = src === eng.sid ? STINGS[t] : undefined;
  if (sting && playSting(sting) && t !== 'death' && t !== 'ascend') return;
  const map: Record<string, Sfx> = {
    sword: 'sword',
    slash: 'slash',
    rain: 'rain',
    thunder: 'thunder',
    heal: 'heal',
    potion: 'potion',
    art: 'shield',
    shield: 'shield',
    levelup: 'levelup',
    ascend: 'ascend',
    quest: 'quest',
    craft: 'craft',
    enhance: 'enhance',
    gather: 'gather',
    death: 'death',
    respawn: 'respawn',
    cast: 'cast',
    kanh: 'slash',
    vankiem: 'rain',
    transon: 'thunder',
    kimcuong: 'shield',
    xuanphong: 'heal',
    hoithien: 'heal',
    mcast: 'mcast',
    tribstart: 'trib',
    // Phá chú (ngắt niệm chú) và boss mất thế: tiếng xác nhận giòn, nổi nhất (D2).
    interrupt: 'spellbreak',
    break: 'spellbreak',
  };
  const name = map[t];
  if (!name) return;
  // Phi kiếm của người chơi đã có tiếng vung đặt lịch từ sự kiện `windup` (K-7): không phát thêm tiếng vút lúc FX tới.
  if (t === 'sword' && src && performance.now() - (eng.whooshAt.get(src) ?? -1e9) < 700) return;
  let vol = 1;
  let at: { x: number; z: number } | undefined;
  if (x !== undefined && z !== undefined) at = { x, z };
  else if (eng.ents.chestOf(src || dst, _v)) at = _v;
  if (at) vol = volumeAt(eng, at.x, at.z);
  // Tiếng của người khác nhỏ hơn tiếng của mình.
  if (src && src !== eng.sid && dst !== eng.sid) vol *= 0.6;
  sfx(name, vol, at);
}

/** Ghi nhận người chơi (mình/đồng đội) bị đánh và kẻ đánh, cho nhấp nháy trên minimap. */
function markHurt(eng: Game, m: DmgMsg): void {
  if (m.heal || m.n <= 0 || !eng.view.players.has(m.dst)) return;
  const now = performance.now();
  if (eng.hurtAt.size > 64) for (const [k, at] of eng.hurtAt) if (now - at > 3000) eng.hurtAt.delete(k);
  eng.hurtAt.set(m.dst, now);
  if (m.src && eng.view.monsters.has(m.src)) eng.hurtAt.set(m.src, now);
}

export function onDmg(eng: Game, m: DmgMsg): void {
  if (eng.disposed) return;
  markHurt(eng, m);
  // `sk` chỉ có khi mình bật `/gm dps`: id chiêu gây sát thương ('(dot)' cho sát thương theo thời gian), để bảng lệch quy đúng chiêu.
  if (m.src === eng.sid && !m.heal) castMark('dmg', m.sk ?? '');
  if (m.src === eng.sid && !m.heal) labDmg(m.n, m.sk ?? '');
  // Đòn của một người chơi đang vung (đã vào thế, chưa tới `hitAt`): chờ khung `hit` của hoạt ảnh để tiếng, khựng, rung
  // rơi đúng lúc ra đòn (K-7). Quá hạn mà không có `hit` thì `frame` xả.
  if (m.src && eng.swinging.active(m.src, performance.now()) && !m.heal) {
    eng.hitQ.push(m.src, m, HIT_WAIT);
    return;
  }
  const lh = m.src ? eng.lastHit.get(m.src) : undefined;
  applyDmg(eng, m, lh && performance.now() - lh.at < HIT_CTX_TTL * 1000 ? lh : undefined);
}

/** Hướng nguồn → đích trên mặt đất (null nếu thiếu một đầu). */
export function dirOf(eng: Game, src: string | undefined, dst: string): { x: number; z: number } | null {
  const a = src ? (eng.ents.players.get(src) ?? eng.ents.monsters.get(src)) : undefined;
  const b = eng.ents.players.get(dst) ?? eng.ents.monsters.get(dst);
  return a && b ? { x: b.x - a.x, z: b.z - a.z } : null;
}

/** Chiêu `skillId` (đòn chuỗi `combo`) của mình vừa ra đòn: vỡ vật thể vỡ gần điểm trước mặt nếu cấp đòn đủ. */
function breakAhead(eng: Game, skillId: string, combo: number): void {
  const brk = eng.breakables;
  const sk = SKILL_INFO.get(skillId);
  const me = eng.me();
  if (!brk || !sk || !me) return;
  const tier = strikeTier(sk, combo >= 0 ? combo : undefined) ?? hitTierOfPower(sk.power);
  const reach = Math.min(4, Math.max(2, sk.range * 0.25));
  const yaw = me.yaw;
  brk.hit(eng.cur.x + Math.sin(yaw) * reach, eng.cur.z + Math.cos(yaw) * reach, 1.6, tier, eng.cur.x, eng.cur.z);
}

export function applyDmg(
  eng: Game,
  m: DmgMsg,
  ev: { skill: string; index: number; combo: number; kb: boolean; at: number } | undefined,
): void {
  if (eng.disposed) return;
  if (!eng.ents || !eng.ents.topOf(m.dst, _v)) return;
  const mine = m.dst === eng.sid;
  const byMe = m.src === eng.sid;
  // Bị quái đánh khi chưa chọn mục tiêu: tự chọn kẻ tấn công để phản đòn nhanh.
  if (mine && !m.heal && !eng.targetId && m.src && eng.view.monsters.has(m.src)) eng.setTarget(m.src, 'mon');
  const foe = !m.heal && (mine || byMe) ? eng.ents.monsters.get((mine ? m.src : m.dst) ?? '') : undefined;
  if (foe) eng.music.engage(!!foe.model.def.boss);
  hitVisual(eng, m, mine, byMe);
  if (!mine && !byMe) {
    // Sát thương của người khác: chỉ hiện khi ở gần.
    if (_v.distanceTo(eng.renderPos) > 45) return;
  }
  // Ngữ cảnh đòn (K-7): đòn thứ ba của chuỗi, sức mạnh/tối thượng của chiêu lấy từ khung `hit` của hoạt ảnh.
  const skill = ev ? SKILL_INFO.get(ev.skill) : undefined;
  const hc: HitCtx = {
    crit: !!m.crit,
    heavy: !!m.hv,
    combo3: !!ev && (ev.kb || ev.combo === 2),
    power: skill?.power ?? 0,
    ult: !!skill?.ult,
    victimIsMe: mine,
    byMe,
    // Cấp đòn do server báo (`tr` 0–3); vắng = nguồn không phân cấp → bảng cũ (`victimHeavy`, `crit`...).
    tier: tierFromTr(m.tr),
  };
  // Hit feel chỉ là lớp hình. Rung camera theo bảng (lấy max, có hướng nguồn → đích); công tắc "Rung màn hình" do `CameraShake` tôn trọng.
  // Vật thể vỡ (S1c): đòn của mình cấp vừa trở lên trúng quái làm vỡ vật quanh quái.
  if (byMe && !m.heal && m.n > 0 && (m.tr ?? 0) >= 1 && eng.breakables) {
    eng.breakables.hit(_v.x, _v.z, 1.8, HIT_TIER_ORDER[m.tr ?? 0] ?? 'medium', eng.cur.x, eng.cur.z);
  }
  const stopK = hitStopScale();
  const stops0 = hitStopOf(hc);
  const stops = { target: stops0.target * stopK, attacker: stops0.attacker * stopK };
  if (!m.heal && m.n > 0) {
    const lv = shakeOf(hc);
    if (lv > 0) eng.shake.kick(lv, dirOf(eng, m.src, m.dst) ?? undefined);
  }
  // Cảnh boss/chuyển pha ngắn (≤ 2,6 s) và boss vốn đang đánh mình: chỉ đòn nặng mới hủy; cảnh mở đầu thì mọi đòn đều hủy.
  if (mine && !m.heal && m.n > 0) skipCine(eng, eng.cineKind === 'sect' || !!m.hv);
  // Viền đỏ trúng đòn chỉ cho Sandbox điều khiển tay; game idle là người xem (HPL2: không đỏ ngoài vạch báo địch).
  if (m.hv && !m.heal && m.n > 0) heavyInk(eng, m.dst, m.src);
  if (!m.heal && m.n > 0 && !(QUIET && m.dst === eng.sid))
    eng.ents.hitReact(m.dst, m.src, !!m.crit, m.src && eng.view.players.has(m.src) ? 0.2 : 0, !!m.hv, stops, m.tr);
  // Boss đánh nặng (≥ KNOCKDOWN_FRAC máu tối đa) thì người bị đánh ngã rồi đứng dậy; chỉ hình, người chơi vẫn đi lại được và kéo dậy sớm khi di chuyển.
  if (!m.heal && m.hv && m.n > 0 && m.src) {
    const victim = eng.ents.players.get(m.dst);
    if (victim && eng.ents.monsters.get(m.src)?.model.def.boss && m.n >= victim.s.mhp * KNOCKDOWN_FRAC) victim.model.knockdown?.();
  }
  let cls = 'other';
  if (m.heal) cls = 'heal';
  else if (mine) cls = 'hurt';
  else if (byMe) cls = m.crit ? 'crit' : 'hit';
  if (!m.heal) {
    // Bị hộ thể hấp thụ hết: tiếng kim khí; chí mạng/đòn nặng: tiếng va mạnh hơn đòn thường.
    const name: Sfx = m.n === 0 ? 'block' : mine ? 'hurt' : m.crit || m.hv ? 'crit' : 'hit';
    const vol = mine || byMe ? 1 : volumeAt(eng, _v.x, _v.z) * 0.5;
    // Phát ngay trong khung này: khi có `ev` thì đây chính là khung `hit` của hoạt ảnh. Pitch 0,92–1,08 (đòn 3 cao hơn một bậc).
    const rate = hitPitch(hc.combo3);
    sfx(name, vol, _v, true, { rate });
    const layers: string[] = [];
    if (m.n > 0 && !mine) {
      // Lớp chồng theo công pháp người ra đòn và chất liệu mục tiêu (tổng ≤ +3 dB).
      const mon = eng.ents.monsters.get(m.dst);
      for (const l of layersOf({
        method: m.src ? eng.methodOfPlayer(m.src) : undefined,
        material: materialOf(mon?.model.def),
        crit: hc.crit || hc.heavy,
        strong: hc.combo3 || hc.power >= 2 || hc.ult,
      })) {
        sfx(l.sfx, vol * l.gain, _v, false, { rate: rate * l.rate });
        layers.push(l.sfx);
      }
      // Chiêu tối thượng của mình trúng: hạ nhạc 20% trong 120 ms.
      if (hc.ult && byMe) duck(0.2, 0.12, 0.4);
    }
    if (import.meta.env.DEV && ev) {
      const soundAt = performance.now();
      eng.hitSoundLog.push({
        skill: ev.skill,
        index: ev.index,
        eventAt: ev.at,
        soundAt,
        lagMs: soundAt - ev.at,
        synced: eng.flushing,
        sfx: name,
        rate,
        layers,
      });
      if (eng.hitSoundLog.length > 200) eng.hitSoundLog.shift();
    }
  }
  const text = m.heal
    ? `+${m.n}`
    : m.n === 0
      ? t(((eng.view.monsters.get(m.dst)?.mf ?? 0) & MF_FACE) !== 0 ? 'ui.immune' : 'ui.absorbed')
      : mine
        ? `-${m.n}`
        : `${m.n}${m.crit ? '!' : ''}`;
  // Đứng đúng trận môn khắc chế (Thiên Nhân Kiếp, cờ `ke` do server tính): chỉ thêm chữ báo.
  // Phân cấp số: thường / nặng (`hv`) / chí mạng / phá giáp (khắc chế, `ke`); đòn nhẹ nhỏ gom lại theo mục tiêu.
  const heavyNum = cls === 'hit' && (m.tr ?? 0) >= 2;
  const keNum = m.ke === 1 && !m.heal;
  const cls2 = cls + (heavyNum ? ' hv' : '') + (keNum && (cls === 'hit' || cls === 'crit') ? ' ke' : '');
  const keTag = keNum ? ` ${t('ui.dmg.ke')}` : '';
  // Số thường (kể cả khắc chế, không chí mạng, không nặng) gom theo mục tiêu trong `MERGE_WINDOW`; số của mình (`-n`) không gom.
  eng.dmg.spawn(text + keTag, _v, cls2, m.dst, !m.heal && !m.crit && !mine && m.n > 0 ? m.n : undefined, keTag);
}

/** Model quái đánh bằng miệng: đòn trúng người là dấu cắn thay cho vệt cào. */
const BITERS = new Set(['wolf', 'serpent', 'fox']);

/** Điểm phát hình trúng đòn của một thực thể (quái hoặc người); null nếu không còn trong cảnh. */
function hitPointOf(eng: Game, id: string): HitPoint | null {
  const mon = eng.ents.monsters.get(id);
  if (mon) return { id, x: mon.x, y: mon.y, z: mon.z, chest: mon.model.height * 0.55, scale: hitScaleOf(mon.model.height) };
  const pl = eng.ents.players.get(id);
  return pl ? { id, x: pl.x, y: pl.y, z: pl.z, chest: 1.15 } : null;
}

/**
 * Hình trúng đòn chung (HPL2, `HitFx`), chỉ là lớp hình theo `DmgMsg`: người đánh trúng → vết va tô theo hướng tu của người đánh (+ khe nứt khi chí mạng);
 * quái đánh trúng người → vệt cào/dấu cắn tô theo hệ của quái (không đỏ: đỏ dành cho vạch báo); sát thương 0 → tấm khiên nứt; nhận hồi máu → sen.
 * Sát thương lên quái không có cấp đòn `tr` (độc/bỏng mỗi giây, trận, pháp bảo: đã có hình riêng hoặc không phải một cú đánh) thì không vẽ vết va.
 */
function hitVisual(eng: Game, m: DmgMsg, mine: boolean, byMe: boolean): void {
  const hf = eng.hitFx;
  if (!hf) return;
  const v = hitPointOf(eng, m.dst);
  if (!v) return;
  const involves = mine || byMe;
  const victimIsPlayer = eng.ents.players.has(m.dst);
  if (m.heal) {
    const mhp = eng.view.players.get(m.dst)?.mhp ?? 0;
    if (m.n > 0 && victimIsPlayer) hf.heal(v, mhp > 0 && m.n >= mhp * HEAL_BIG_FRAC, involves);
    return;
  }
  const sp = m.src ? eng.ents.players.get(m.src) : undefined;
  const sm = m.src && !sp ? eng.ents.monsters.get(m.src) : undefined;
  if (m.n === 0) return hf.block(v, sp ?? sm ?? null, involves);
  if (sp) {
    // Dạ Họa: vết va của đòn NHẸ (đòn chuỗi thường) thu còn `LIGHT_HIT_SCALE` cỡ: nét cọ 2,5 m vẽ cho đòn đơn, dội 0,42 s/đòn thì trùm kín quái nhỏ.
    const hv = FLAGS.da && m.tr === 0 ? { ...v, scale: (v.scale ?? 1) * LIGHT_HIT_SCALE } : v;
    if (m.tr !== undefined || victimIsPlayer) hf.hit(hv, sp, eng.methodOfPlayer(m.src!), !!m.crit, involves);
    // Mảnh vụn theo chất liệu thân quái (HPL2 B): chỉ đòn của người chơi trúng QUÁI.
    const vm = victimIsPlayer ? undefined : eng.ents.monsters.get(m.dst);
    // Dạ Họa: đòn NHẸ (đòn chuỗi thường, `tr` 0) không văng mảnh vụn: chuỗi đòn 0,42 s/đòn làm vết va + mảnh vụn phủ thân quái nhỏ gần như liên tục
    // (Diễn Võ Trường đo 68–88% thân sói). Đòn vừa trở lên (đòn kết chuỗi, chiêu) vẫn văng.
    if (vm && m.tr !== undefined && !(FLAGS.da && m.tr === 0)) hf.debris(v, sp, materialOf(vm.model.def), involves);
  } else if (sm && victimIsPlayer) {
    const def = MONSTER.get(sm.s.t);
    hf.monStrike(v, sm, def?.elem, BITERS.has(def?.model ?? ''), involves);
  }
}

/** Vệt mực mờ dưới chân nạn nhân đòn nặng (M4-14), tối đa một vệt mỗi 0,4 giây mỗi nạn nhân. */
function heavyInk(eng: Game, dst: string, src: string | undefined): void {
  const v = eng.vfx;
  const e = eng.ents;
  if (!v || !e) return;
  const now = performance.now();
  if (now - (eng.inkHitAt.get(dst) ?? -1e9) < 400) return;
  const d = e.monsters.get(dst) ?? e.players.get(dst);
  if (!d) return;
  eng.inkHitAt.set(dst, now);
  if (eng.inkHitAt.size > 64) for (const [k, at] of eng.inkHitAt) if (now - at > 400) eng.inkHitAt.delete(k);
  const s = src ? (e.players.get(src) ?? e.monsters.get(src)) : undefined;
  // Không rõ người đánh: hướng vệt theo camera nhìn tới.
  const fx = s ? s.x : eng.camera.position.x;
  const fz = s ? s.z : eng.camera.position.z;
  v.inkStreak(d.x, d.z, fx, fz, e.monsters.has(dst) ? 0.75 : 0.6);
}

/** Quái đang thấy vừa gục (M4-14): mực văng ra rồi loang thành vết trên đất, tan dần sau vài giây. */
/** Cờ quái bật/tắt: chui đất/trồi (bụi + BurrowFx) và niệm chú; các cờ trạng thái do `StatusFx` vẽ. */
export function monFlagFx(eng: Game, m: MonVis, e: MonFlagEdge): void {
  const v = eng.vfx;
  if (!v || Math.hypot(m.x - eng.renderPos.x, m.z - eng.renderPos.z) > 70) return;
  // Phản đòn / yếu điểm / thể thật / bị soi / mặt Âm-Dương: hình do `StatusFx` vẽ theo cờ (silhouette trên thân, không còn vòng rune dưới chân).
  if (e.on & MF_CHANT) eng.monFx?.cast(m);
  if ((e.on | e.off) & MF_BURROW) {
    _v2.set(m.x, m.y + 0.4, m.z);
    v.burst(_v2, MON_BURROW_DIRT, Math.min(3, 1 + m.model.height * 0.5), 0.4);
    // Chui đất: thân thụt xuống + ụ đất chạy tới điểm trồi + trồi lên (BurrowFx, xem fx/burrowFx.ts).
    if (e.on & MF_BURROW) eng.burrowFx.start(m.id, m.x, m.z, Date.now());
    else eng.burrowFx.finish(m.id);
  }
}

export function monsterInk(eng: Game, m: MonVis): void {
  const v = eng.vfx;
  if (!v || Math.hypot(m.x - eng.renderPos.x, m.z - eng.renderPos.z) > 70) return;
  const h = m.model.height;
  eng.monFx?.death(m);
  const size = Math.min(2.4, Math.max(0.8, h / 1.6));
  _v2.set(m.x, m.y + h * 0.5, m.z);
  v.burst(_v2, 0xdce6df, 0.9 * size, 0.3);
  v.inkBurst(_v2, size);
  v.inkSplat(m.x, m.z, Math.min(4.5, Math.max(1.1, h * 0.8)));
}

/**
 * Vẽ một món đồ rơi (M4-6) nảy ra từ quái/điểm hái `src`. `item` không có = vàng. Chỉ là lớp hình:
 * món đồ đã vào túi ở server. Trả false nếu không có vị trí để vẽ (nguồn đã mất khỏi trạng thái room).
 */
function showLoot(eng: Game, src: string, item: string | undefined, q?: number): boolean {
  const v = eng.vfx;
  const e = eng.ents;
  if (!v || !e) return false;
  const from = new THREE.Vector3();
  if (!e.chestOf(src, from)) {
    const n = eng.view.nodes.get(src) ?? eng.view.monsters.get(src);
    if (!n) return false;
    from.set(n.x, n.y + 0.8, n.z);
  }
  if (from.distanceTo(eng.renderPos) > 80) return false;
  if (!item) {
    v.goldDrop(from);
    return true;
  }
  const def = ITEM.get(item);
  if (!def) return false;
  const now = performance.now();
  const prev = eng.lootSlots.get(src);
  const slot = prev && now - prev.at < 600 ? prev.n + 1 : 0;
  eng.lootSlots.set(src, { at: now, n: slot });
  if (eng.lootSlots.size > 32) for (const [k, s] of eng.lootSlots) if (now - s.at > 600) eng.lootSlots.delete(k);
  // Trang bị đã roll: bậc theo phẩm server gửi (Phàm..Thiên); còn lại theo `rarity` của mẫu.
  const tier = q !== undefined ? gearLootTier(q) : lootTier(def.rarity);
  const color = q !== undefined ? lootColor(tier, q) : undefined;
  const fallback = def.iconFallback ?? '❔';
  const land = v.lootDrop(
    from,
    tier,
    slot,
    () => lootChime(tier, 0.9),
    (at) => {
      _v.copy(at).project(eng.camera);
      const w = window.innerWidth;
      const h = window.innerHeight;
      // Sau lưng camera hoặc ngoài màn hình: bắt đầu từ mép gần nhất.
      const sx = _v.z > 1 ? w / 2 : Math.min(w - 20, Math.max(20, (_v.x * 0.5 + 0.5) * w));
      const sy = _v.z > 1 ? h - 40 : Math.min(h - 20, Math.max(20, (-_v.y * 0.5 + 0.5) * h));
      eng.lootFly.spawn(def.icon, fallback, sx, sy, tier);
    },
    color,
  );
  if (tier >= 2) {
    pruneRareLoot(eng);
    const hold = LOOT_ARC + LOOT_BOUNCE + LOOT_TIERS[tier]!.hold + Math.min(slot, 5) * 0.12;
    eng.rareLoot.push({ key: src + ':' + item + ':' + now, item, pos: land, until: now + hold * 1000 });
  }
  return true;
}

/** Âm lượng giảm theo khoảng cách tới người chơi. */
export function volumeAt(eng: Game, x: number, z: number): number {
  const d = Math.hypot(x - eng.renderPos.x, z - eng.renderPos.z);
  return d < 8 ? 1 : Math.max(0, 1 - (d - 8) / 70);
}

/** Dựng lại bước chân cho room hiện tại (bí cảnh chỉ có bước chân trên nền đá). */
export function resetSound(eng: Game, world: boolean): void {
  const log = (msg: string) => {
    if (import.meta.env.DEV) audioLog.info(`${msg}`);
  };
  eng.steps = new FootstepDriver(world ? 'outdoor' : 'stone', (name, vol, at) => sfx(name, vol, at, false), log);
  if (import.meta.env.DEV)
    (window as unknown as { __sound?: unknown }).__sound = {
      hits: () => eng.hitSoundLog,
      steps: () => eng.steps?.stats,
    };
}

export function onSys(eng: Game, m: SysMsg): void {
  const text = t(m.k, m.p);
  const type = m.t ?? 'info';
  pushLog(text, type, undefined, { ch: sysChannel(m.k), item: m.i && type === 'loot' ? { id: m.i, q: m.q } : undefined });
  if (type === 'good' || type === 'bad' || type === 'info') pushToast(text, type);
  // Đồ rơi từ quái/điểm hái (M4-6): vật có hình thì chuông ngân lúc chạm đất thay cho tiếng xu.
  const shown = type === 'loot' && !!m.src && showLoot(eng, m.src, m.i, m.q);
  if (type === 'loot' && (!shown || !m.i)) sfx('loot', 0.7);
  else if (type === 'bad') sfx('ui_error', 0.8);
  if (m.k === 'sys.fly_no_mp') {
    eng.wantFly = false;
    set({ wantFly: false });
  }
}

/** Cất/hạ cánh ngự kiếm (V-P10): cảnh `fx_fly_on`/`fx_fly_off` tại người đổi cờ bay. Cất cánh của mình đã phát ở `toggleFly` (dự đoán) nên bỏ qua. */
export function flyFx(eng: Game, sid: string, flying: boolean, x: number, z: number): void {
  if (!eng.skillFx || (flying && sid === eng.sid) || Math.hypot(x - eng.renderPos.x, z - eng.renderPos.z) > 60) return;
  const tl = flyTimeline(flying, sid === eng.sid);
  if (tl) eng.skillFx.startFromFx(sid, tl);
}
