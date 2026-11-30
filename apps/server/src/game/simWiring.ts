// Nối các hệ của SandboxSim (Đợt E): mỗi hàm dựng giao diện hẹp `*Ctx` (hoặc tham số dựng) cho một `*System`, chỉ chuyển từ s.ts.
// Thành viên private của SandboxSim đi qua `SimPrivates` (cầu nối `px` do lớp tự dựng), phần public qua `s`.
import {
  blockedAt,
  standingY,
  computeDamage,
  caveBoundOf,
  type HazardMsg,
  type InvMsg,
  MS_ATTACK,
  MS_DEAD,
  MS_RETURN,
  S,
  type SpawnDef,
  WATER_Y,
  planDash,
  zoneAt,
} from '@dtl/shared';
import { MONSTER } from '@dtl/content';
import type { PlayerEnt, MonEnt } from './entities';
import { ArtifactSystem, type ArtifactCtx } from './artifacts';
import { DeathSystem, type DeathCtx } from './death';
import { PlayerSystem, type PlayerCtx } from './players';
import { GmSystem } from './gm';
import { CombatSystem, type CombatCtx } from './combat';
import { MonsterSystem, type MonsterCtx } from './monsters';
import { EconomySystem, type EconomyCtx } from './economy';
import { type WardrobeCtx } from './wardrobe';
import { MonSkills } from './monskill';
import { MonZones } from './monzone';
import { CampSystem } from './camps';
import { MirrorSystem } from './mirror';
import { InventorySystem } from './inventory';
import { UpgradeSystem } from './upgrade';
import { type HitTier } from '@dtl/shared';
import type { SandboxSim } from './sim';

/** Thành viên private của `SandboxSim` mà các hàm nối hệ cần dùng; do lớp tự dựng (`px`). */
export interface SimPrivates {
  readonly ecoSys: EconomySystem;
  readonly monSys: MonsterSystem;
  readonly combat: CombatSystem;
  readonly artSys: ArtifactSystem;
  readonly deathSys: DeathSystem;
  readonly plSys: PlayerSystem;
  nextId: number;
  randomPoint(cx: number, cz: number, radius: number, allowWater: boolean): { x: number; z: number };
  warn(p: PlayerEnt, k: string, params?: Record<string, string | number>): void;
  posOf(id?: string): { x: number; z: number } | undefined;
  emit(type: string, payload: object): void;
  setFlag(p: PlayerEnt, flag: number, on: boolean): void;
  isDead(p: PlayerEnt): boolean;
  nearNpc(p: PlayerEnt, npcId: string): boolean;
  tickPlayer(p: PlayerEnt, dt: number): void;
  sendCd(p: PlayerEnt): void;
  abortStrike(p: PlayerEnt, refund: boolean, notify?: boolean): void;
  aggroMonster(mon: MonEnt, p: PlayerEnt, assist?: boolean): void;
  airborne(p: PlayerEnt): boolean;
  canAssist(p: PlayerEnt, o: PlayerEnt): boolean;
  cancelCast(p: PlayerEnt): void;
  finishCast(p: PlayerEnt): void;
  gainCharge(p: PlayerEnt, n: number): void;
  monstersNear(x: number, z: number, r: number, except?: MonEnt): MonEnt[];
  resolvePending(p: PlayerEnt): void;
  tickMethods(): void;
  applyPillBuff(
    p: PlayerEnt,
    def: { id: string; use?: { buff?: { kind: 'atk' | 'def' | 'crit' | 'ward'; pct: number; sec: number } } },
    potency: number,
  ): void;
  feedArtifact(p: PlayerEnt, mon: MonEnt): void;
  addPosture(m: MonEnt, n: number): void;
  hitMonster(p: PlayerEnt, mon: MonEnt, basePower: number, mul?: number, elem?: string, tier?: HitTier, defScale?: number): boolean;
  homeDist(m: MonEnt): number;
  killMonster(mon: MonEnt): void;
  removeMonster(m: MonEnt): void;
  resetAi(m: MonEnt): void;
  respawnMonster(m: MonEnt, at?: { x: number; z: number }): void;
  setMonFlags(m: MonEnt, mf: number, ce: number): void;
  setMonState(m: MonEnt, st: number): void;
  spawnFromDef(sp: SpawnDef): MonEnt | null;
  tickBolts(): void;
  tickHazards(): void;
  tickMonster(m: MonEnt, dt: number): void;
  tryInterrupt(p: PlayerEnt, mon: MonEnt, extraStun?: number): void;
  healPlayer(p: PlayerEnt, n: number): void;
  setMeditating(p: PlayerEnt, on: boolean): void;
  idem(p: PlayerEnt, r: unknown): string | null | undefined;
  invMsg(p: PlayerEnt): InvMsg;
  heal(p: PlayerEnt): void;
}

export function wireMonSkills(s: SandboxSim, priv: SimPrivates): ConstructorParameters<typeof MonSkills>[0] {
  return {
    now: () => s.now,
    mon: (id) => s.monById.get(id),
    isDead: (m) => m.state === MS_DEAD,
    groundAt: (x, z) => s.terrain.groundAt(x, z),
    canStand: (x, z) =>
      s.terrain.heightAt(x, z) > WATER_Y + 0.3 &&
      s.terrain.playDist(x, z) < s.terrain.playWall - 4 &&
      !s.terrain.colliders.some((c) => (c.x - x) ** 2 + (c.z - z) ** 2 < c.r * c.r) &&
      !blockedAt(s.collision, x, z, s.terrain.groundAt(x, z), 0.8),
    hazard: (g, delay, mul, kind, m, mv) => s.addHazard(g, delay, mul, false, kind, m.id, m.atk, false, 0, undefined, undefined, mv),
    trail: (m, x, z, yaw, len, cfg, delay) => s.zones.addTrail(m as MonEnt, x, z, yaw, len, cfg, delay),
    damagePlayer: (p, n, src) => s.damagePlayer(p as PlayerEnt, n, src, true),
    setFlags: (m, low, ce) => priv.setMonFlags(m as MonEnt, low, ce),
    setAttack: (m) => priv.setMonState(m as MonEnt, MS_ATTACK),
    spawnMinion: (def, level, x, z, owner) => {
      const e = s.spawnMonster(def, level, x, z, null);
      e.minionOf = owner.id;
      return e;
    },
    removeMinion: (m) => priv.removeMonster(m as MonEnt),
    addPosture: (m, n) => priv.addPosture(m as MonEnt, n),
    minionsAlive: () => s.monsters.reduce((n, o) => n + (o.minionOf && o.state !== MS_DEAD ? 1 : 0), 0),
    monsterDef: (id) => MONSTER.get(id),
    fx: (m) => priv.emit(S.FX, m),
    notifyNear: (m, range, key) => {
      for (const p of s.players.values())
        if (Math.hypot(p.move.x - m.s.x, p.move.z - m.s.z) <= range) s.sys(p, key, undefined, key === 'sys.face_duong' ? 'good' : 'info');
    },
  };
}

export function wireZones(s: SandboxSim, priv: SimPrivates): ConstructorParameters<typeof MonZones>[0] {
  return {
    now: () => s.now,
    players: () => s.players.values(),
    isDead: (p) => priv.isDead(p as PlayerEnt),
    resists: (p) => {
      const e = p as PlayerEnt;
      return priv.airborne(e);
    },
    active: (m) => {
      const e = m as MonEnt;
      return e.state !== MS_DEAD && e.state !== MS_RETURN && s.monById.has(e.id) && e.stunUntil <= s.now;
    },
    drag: (p, dx, dz, dist) => {
      const e = p as PlayerEnt;
      const plan = planDash(e.move, { x: dx, z: dz }, dist, undefined, {
        terrain: s.terrain,
        bound: caveBoundOf(s.level),
        collision: s.collision,
      });
      if (plan.dist <= 0) return 0;
      if (e.meditating) priv.setMeditating(e, false);
      if (e.casting) priv.cancelCast(e);
      e.move.x = plan.x;
      e.move.z = plan.z;
      // Mặt đứng hiệu dụng (gồm bậc/phiến đá đi được), không chỉ heightmap: khỏi đặt người vào trong hộp rồi giật khi `push` đẩy ra.
      e.move.y = standingY(s.terrain, s.collision, plan.x, plan.z, plan.y);
      e.move.vy = 0;
      e.move.grounded = true;
      e.inputs.length = 0;
      return plan.dist;
    },
    tooHigh: (p) => p.move.y - s.terrain.groundAt(p.move.x, p.move.z) > 8,
    telegraph: (x, z, r, delay, kind, src, mv, dur) =>
      s.addHazard({ x, z, r }, delay, 0, false, kind as HazardMsg['kind'], src, 0, false, 0, undefined, undefined, mv, false, dur),
    poisonHit: (p, atk, mul, src) =>
      s.damagePlayer(p as PlayerEnt, computeDamage(atk, mul, (p as PlayerEnt).char.def, Math.random(), 1).dmg, src, true),
    notify: (p, key) => s.sys(p as PlayerEnt, key, undefined, key === 'sys.pull_resist' ? 'good' : 'bad'),
  };
}

export function wireCamps(s: SandboxSim, priv: SimPrivates): ConstructorParameters<typeof CampSystem>[0] {
  return {
    now: () => s.now,
    spawn: (monId, level, x, z, sp) => {
      const def = MONSTER.get(monId);
      return def ? s.spawnMonster(def, level, x, z, sp) : null;
    },
    revive: (m, x, z) => priv.respawnMonster(m, { x, z }),
    remove: (m) => priv.removeMonster(m),
    snap: (x, z) => priv.randomPoint(x, z, 1.5, false),
    playersIn: (zone) => {
      let n = 0;
      // Chỉ người đang kết nối và còn hoạt động (có input hoặc giao chiến trong 30 s): người "ma" hay treo máy không kéo số con/tốc độ hồi sinh.
      for (const p of s.players.values()) {
        if (!p.connected || priv.isDead(p) || (s.now - p.lastInputAt > 30_000 && s.now - p.lastCombatAt > 30_000)) continue;
        if (zoneAt(s.level.zones, p.move.x, p.move.z)?.id === zone) n++;
      }
      return n;
    },
  };
}

export function wireEcoSys(s: SandboxSim, priv: SimPrivates): EconomyCtx {
  return {
    applyPillBuff: (p, def, potency) => priv.applyPillBuff(p, def, potency),
    canAssist: (p, o) => priv.canAssist(p, o),
    emit: (type, payload) => priv.emit(type, payload),
    fx: (m) => s.fx(m),
    giveXp: (p, n, announce) => s.giveXp(p, n, announce),
    isDead: (p) => priv.isDead(p),
    nearNpc: (p, npcId) => priv.nearNpc(p, npcId),
    get nodes() {
      return s.nodes;
    },
    get now() {
      return s.now;
    },
    get players() {
      return s.players;
    },
    savePlayer: (p) => s.savePlayer(p),
    get sealHook() {
      return s.sealHook;
    },
    sendCd: (p) => priv.sendCd(p),
    sys: (p, k, params, type, drop) => s.sys(p, k, params, type, drop),
    get upgrade() {
      return s.upgrade;
    },
    warn: (p, k, params) => priv.warn(p, k, params),
  };
}

export function wireWardrobe(s: SandboxSim, priv: SimPrivates): WardrobeCtx {
  return {
    idem: (p, r) => priv.ecoSys.idem(p, r),
    isDead: (p) => priv.isDead(p),
    get now() {
      return s.now;
    },
    warn: (p, k, params) => priv.warn(p, k, params),
  };
}

export function wireMonSys(s: SandboxSim, priv: SimPrivates): MonsterCtx {
  return {
    get bolts() {
      return s.bolts;
    },
    get camps() {
      return s.camps;
    },
    damagePlayer: (p, dmg, src, hv, ke) => s.damagePlayer(p, dmg, src, hv, ke),
    pushMonster: (mon, fx, fz, dist) => priv.combat.pushMonster(mon, fx, fz, dist),
    emit: (type, payload) => priv.emit(type, payload),
    feedArtifact: (p, mon) => priv.feedArtifact(p, mon),
    fx: (m) => s.fx(m),
    gainCharge: (p, n) => priv.gainCharge(p, n),
    giveXp: (p, n, announce) => s.giveXp(p, n, announce),
    get gmSys() {
      return s.gmSys;
    },
    get hazards() {
      return s.hazards;
    },
    get host() {
      return s.host;
    },
    isDead: (p) => priv.isDead(p),
    jointFinish: (p) => priv.combat.jointFinish(p),
    resDot: (p) => priv.combat.resDot(p),
    healPlayer: (o, n) => priv.combat.healPlayer(o, n),
    resFull: (p) => priv.combat.resFull(p),
    get mirror() {
      return s.mirror;
    },
    get monById() {
      return s.monById;
    },
    get monSkills() {
      return s.monSkills;
    },
    get monsters() {
      return s.monsters;
    },
    get nextId() {
      return priv.nextId;
    },
    set nextId(v) {
      priv.nextId = v;
    },
    get now() {
      return s.now;
    },
    get players() {
      return s.players;
    },
    randomPoint: (cx, cz, radius, allowWater) => priv.randomPoint(cx, cz, radius, allowWater),
    get state() {
      return s.state;
    },
    sys: (p, k, params, type, drop) => s.sys(p, k, params, type, drop),
    sysAll: (k, params, type) => s.sysAll(k, params, type),
    get collision() {
      return s.collision;
    },
    get terrain() {
      return s.terrain;
    },
    warn: (p, k, params) => priv.warn(p, k, params),
    get zones() {
      return s.zones;
    },
  };
}

export function wireCombat(s: SandboxSim, priv: SimPrivates): CombatCtx {
  return {
    get room() {
      return s.host;
    },
    addPosture: (m, n) => priv.addPosture(m, n),
    emit: (type, payload) => priv.emit(type, payload),
    fx: (m) => s.fx(m),
    hitMonster: (p, mon, basePower, mul, elem, tier, defScale) => priv.hitMonster(p, mon, basePower, mul, elem, tier, defScale),
    homeDist: (m) => priv.homeDist(m),
    isDead: (p) => priv.isDead(p),
    get level() {
      return s.level;
    },
    get mirror() {
      return s.mirror;
    },
    get monById() {
      return s.monById;
    },
    get monsters() {
      return s.monsters;
    },
    get now() {
      return s.now;
    },
    get players() {
      return s.players;
    },
    resetAi: (m) => priv.resetAi(m),
    sendCd: (p) => priv.sendCd(p),
    setFlag: (p, flag, on) => priv.setFlag(p, flag, on),
    setMeditating: (p, on) => priv.setMeditating(p, on),
    setMonFlags: (m, mf, ce) => priv.setMonFlags(m, mf, ce),
    sys: (p, k, params, type, drop) => s.sys(p, k, params, type, drop),
    get terrain() {
      return s.terrain;
    },
    tryInterrupt: (p, mon, extraStun) => priv.tryInterrupt(p, mon, extraStun),
    warn: (p, k, params) => priv.warn(p, k, params),
  };
}

export function wireArtSys(s: SandboxSim, priv: SimPrivates): ArtifactCtx {
  return {
    get players() {
      return s.players;
    },
    addPosture: (m, n) => priv.addPosture(m, n),
    markMon: (p, mon, id, n) => priv.combat.markMon(p, mon, id, n),
    addRes: (p, n) => priv.combat.addRes(p, n),
    airborne: (p) => priv.airborne(p),
    canAssist: (p, o) => priv.canAssist(p, o),
    emit: (type, payload) => priv.emit(type, payload),
    fx: (m) => s.fx(m),
    get host() {
      return s.host;
    },
    isDead: (p) => priv.isDead(p),
    monstersNear: (x, z, r, except) => priv.monstersNear(x, z, r, except),
    get now() {
      return s.now;
    },
    sendCd: (p) => priv.sendCd(p),
    setFlag: (p, flag, on) => priv.setFlag(p, flag, on),
    setMonFlags: (m, mf, ce) => priv.setMonFlags(m, mf, ce),
    sys: (p, k, params, type, drop) => s.sys(p, k, params, type, drop),
    tryInterrupt: (p, mon, extraStun) => priv.tryInterrupt(p, mon, extraStun),
    warn: (p, k, params) => priv.warn(p, k, params),
  };
}

export function wireDeathSys(s: SandboxSim, priv: SimPrivates): DeathCtx {
  return {
    hitReact: (p, tier, fx, fz) => priv.plSys.hitReact(p, tier, fx, fz),
    abortStrike: (p, refund, notify) => priv.abortStrike(p, refund, notify),
    resTaken: (p, n) => priv.combat.resTaken(p, n),
    get bossDmgMul() {
      return s.bossDmgMul;
    },
    damageMonster: (mon, dmg, p, crit, hv, heavy, ke, dot) => s.damageMonster(mon, dmg, p, crit, hv, heavy, ke, dot),
    emit: (type, payload) => priv.emit(type, payload),
    fx: (m) => s.fx(m),
    gainCharge: (p, n) => priv.gainCharge(p, n),
    giveXp: (p, n, announce) => s.giveXp(p, n, announce),
    isDead: (p) => priv.isDead(p),
    get mirror() {
      return s.mirror;
    },
    get monById() {
      return s.monById;
    },
    get now() {
      return s.now;
    },
    get opts() {
      return s.opts;
    },
    setFlag: (p, flag, on) => priv.setFlag(p, flag, on),
    setMeditating: (p, on) => priv.setMeditating(p, on),
    sys: (p, k, params, type, drop) => s.sys(p, k, params, type, drop),
    get terrain() {
      return s.terrain;
    },
    warn: (p, k, params) => priv.warn(p, k, params),
  };
}

export function wirePlSys(s: SandboxSim, priv: SimPrivates): PlayerCtx {
  return {
    cancelCast: (p) => priv.cancelCast(p),
    get combat() {
      return priv.combat;
    },
    finishCast: (p) => priv.finishCast(p),
    giveXp: (p, n, announce) => s.giveXp(p, n, announce),
    isDead: (p) => priv.isDead(p),
    get level() {
      return s.level;
    },
    get monSys() {
      return priv.monSys;
    },
    get now() {
      return s.now;
    },
    get opts() {
      return s.opts;
    },
    get players() {
      return s.players;
    },
    resolvePending: (p) => priv.resolvePending(p),
    sendCd: (p) => priv.sendCd(p),
    setFlag: (p, flag, on) => priv.setFlag(p, flag, on),
    setMeditating: (p, on) => priv.setMeditating(p, on),
    get state() {
      return s.state;
    },
    sys: (p, k, params, type, drop) => s.sys(p, k, params, type, drop),
    get terrain() {
      return s.terrain;
    },
    warn: (p, k, params) => priv.warn(p, k, params),
  };
}

export function wireGmSys(s: SandboxSim, priv: SimPrivates): ConstructorParameters<typeof GmSystem>[0] {
  return {
    level: () => s.level,
    monsters: () => s.monsters,
    playerCount: () => s.players.size,
    tickP95: () => s.tickP95(),
    isDead: (p) => priv.isDead(p),
    transferLevel: (p, level, spawn, o) => s.host.transferLevel?.(p, level, spawn, o) ?? false,
    practice: (p, key) => s.host.leavePractice?.(p) || s.host.enterPractice?.(p, key) || false,
    teleportTo: (p, x, z, level) => s.teleportTo(p, x, z, level),
    players: () => s.players.values(),
    lab: () => priv.monSys,
    placeIds: () => s.placeIds(),
    damageMonster: (m, dmg, p) => s.damageMonster(m, dmg, p),
    spawnMonster: (def, lv, x, z, spawn) => s.spawnMonster(def, lv, x, z, spawn),
    removeMonster: (m) => priv.removeMonster(m),
    damagePlayer: (p, dmg, src) => s.damagePlayer(p, dmg, src),
    heal: (p) => priv.heal(p),
    giveXp: (p, n) => s.giveXp(p, n),
    sendCd: (p) => priv.sendCd(p),
    sys: (p, k, params, type) => s.sys(p, k, params, type),
  };
}

export function wireMirror(s: SandboxSim, priv: SimPrivates): ConstructorParameters<typeof MirrorSystem>[0] {
  return {
    now: () => s.now,
    players: () => s.players.values(),
    monsters: () => s.monsters,
    isDead: (p) => priv.isDead(p),
    monsterDef: (id) => MONSTER.get(id),
    spawnMinion: (def, level, x, z, owner) => {
      const e = s.spawnMonster(def, level, x, z, null);
      e.minionOf = owner.id;
      return e;
    },
    addHazard: (g, delay, mul, kind, src, atk) => s.addHazard(g, delay, mul, false, kind, src, atk),
    damagePlayer: (p, n, src) => s.damagePlayer(p, n, src, true),
    fx: (m) => s.fx(m),
    sys: (p, k, params, type) => s.sys(p, k, params, type),
    sysAll: (k, params, type) => s.sysAll(k, params, type),
    spawnShadow: (p, st, o) => s.spawnShadow(p, st, o),
    sense: (m, until) => s.monSkills.sense(m, until),
    markReal: (m) => s.monSkills.markReal(m),
    groundAt: (x, z) => s.terrain.groundAt(x, z),
  };
}

export function wireInventory(s: SandboxSim, priv: SimPrivates): ConstructorParameters<typeof InventorySystem>[0] {
  return {
    now: () => s.now,
    isDead: (p) => priv.isDead(p),
    idem: (p, r) => priv.idem(p, r),
    warn: (p, k, params) => priv.warn(p, k, params),
  };
}

export function wireUpgrade(s: SandboxSim, priv: SimPrivates): ConstructorParameters<typeof UpgradeSystem>[0] {
  return {
    now: () => s.now,
    isDead: (p) => priv.isDead(p),
    nearNpc: (p, id) => priv.nearNpc(p, id),
    idem: (p, r) => priv.idem(p, r),
    warn: (p, k, params) => priv.warn(p, k, params),
    sys: (p, k, params, type) => s.sys(p, k, params, type),
    fx: (m) => s.fx(m),
  };
}
