// Room bí cảnh (R-7, tách từ rooms.ts).
import { ServerError } from 'colyseus';
import { MS_DEAD, PF_DEAD, S, type DungeonDef, type WaveDef, dungeonRoomName, at } from '@dtl/shared';
import { LEVELS, MONSTER, monsterName, t } from '@dtl/content';
import { ERR_NO_TICKET } from '../auth';
import { Character } from '../game/character';
import { recapOf } from '../game/matchstats';
import { MirrorPuzzle } from '../game/mirrorpuzzle';
import { SealSystem } from '../game/seal';
import type { MonEnt, PlayerEnt, SimOptions } from '../game/entities';
import { tickets } from '../transfer';
import { config } from '../config';
import { testAccess } from '../testflags';
import { practiceBegin, practiceEnd, practiceOrigin } from '../game/practice';
import { GameRoom, today, type JoinAuth } from './base';

/** Số người tối đa của một phòng tập chung. */
export const PRACTICE_MAX_CLIENTS = 60;

export class DungeonRoom extends GameRoom {
  static levelId: string = 'kiem_trung';
  protected wave = 0;
  /** Lúc bắt đầu đợt đầu (ms): tính thời gian trận cho bảng tổng kết. */
  private startedAt = 0;
  private nextWaveAt = 0;
  protected clearedAt = 0;
  /** Số lần hồi sinh đã dùng của từng nhân vật (giới hạn `DungeonDef.maxRevives`). */
  private revives = new Map<number, number>();
  /** Nhân vật vào phòng tập thẳng không qua vé (Sandbox trực tiếp). */
  private readonly direct = new Set<number>();

  protected get def(): DungeonDef {
    return at(LEVELS, this.levelId).dungeon!;
  }

  protected get dname(): string {
    return t('dungeon.' + this.levelId + '.name');
  }

  simOptions(): SimOptions {
    const d = this.def;
    return { levelId: this.levelId, roomName: dungeonRoomName(this.levelId), spawn: d.spawn, respawn: d.spawn, persistPosition: false, profile: d.practice ? 'sandbox' : 'full' };
  }

  override onCreate(options: unknown): void {
    super.onCreate(options);
    // Phòng tập chung (`/gm dvt <khóa>`) chứa được cả đám bot đo đám đông; phó bản thường tối đa một tổ đội.
    this.maxClients = this.def.practice ? PRACTICE_MAX_CLIENTS : 5;
    this.nextWaveAt = Date.now() + (this.def.waves[0]?.delay ?? 8) * 1000;
    this.clock.setInterval(() => this.director(), 500);
    this.clock.setInterval(() => this.seals?.tick(), 250);
  }

  /** Chỉ vào được bằng vé cấp ở cổng; gọi thẳng joinOrCreate('dungeon') sẽ bị từ chối. */
  static override async onAuth(token: string, options: unknown): Promise<JoinAuth> {
    const auth = await GameRoom.onAuth(token, options);
    const level = (this as unknown as { levelId: string }).levelId;
    // Phòng tập: tài khoản thử/GM vào thẳng không cần vé (Sandbox không còn bản đồ thế giới làm cửa); người khác vẫn cần vé.
    const direct = !!LEVELS[level]?.dungeon?.practice && testAccess(auth.dev, config.devBypass);
    // Phó bản riêng: vé phải mang khóa nhóm và client phải gửi đúng khóa đó (không khóa/khóa lạ = không vé, vé không bị đốt).
    if (LEVELS[level]?.dungeon?.private && !(direct && !tickets.peek(auth.charId, level))) {
      const key = (options as { dgKey?: unknown } | null)?.dgKey;
      const t = tickets.peek(auth.charId, level);
      if (!t?.dg || typeof key !== 'string' || key !== t.dg) throw new ServerError(ERR_NO_TICKET, 'no_ticket');
    }
    const hadTicket = !!tickets.take(auth.charId, level);
    if (!hadTicket && !direct) throw new ServerError(ERR_NO_TICKET, 'no_ticket');
    // Phòng tập: chụp nguyên trạng nhân vật TRƯỚC khi room nạp nó (room đi đã lưu ở `sendTransfer`).
    if (LEVELS[level]?.dungeon?.practice) practiceBegin(auth.charId);
    return { ...auth, ticket: true, direct: direct && !hadTicket };
  }

  override onJoin(client: Parameters<GameRoom['onJoin']>[0], options: unknown, auth: JoinAuth): void {
    if (auth.direct) this.direct.add(auth.charId);
    super.onJoin(client, options, auth);
  }

  /** Ngày đã dùng lượt thưởng của phó bản này (Kiếm Trủng giữ cột cũ `dungeonDay`). */
  private usedDay(char: Character): string | undefined {
    return this.levelId === DungeonRoom.levelId ? char.meta.dungeonDay : char.meta.dungeonDays?.[this.levelId];
  }

  private markUsed(char: Character): void {
    if (this.levelId === DungeonRoom.levelId) char.meta.dungeonDay = today();
    else (char.meta.dungeonDays ??= {})[this.levelId] = today();
  }

  override noLootFor(char: Character): boolean {
    // Phòng tập: rơi đồ bình thường để xem hiệu ứng; ra khỏi phòng là trả hết (ảnh chụp).
    if (this.def.practice) return false;
    return this.usedDay(char) === today();
  }

  override afterJoin(p: PlayerEnt): void {
    if (this.def.practice) return this.sim.sys(p, 'sys.practice_enter', { name: this.dname }, 'info');
    this.sim.sys(p, 'sys.dungeon_enter', { name: this.dname }, 'info');
    if (p.noLoot) this.sim.sys(p, 'sys.dungeon_no_reward', { name: this.dname }, 'bad');
  }

  /** Về bản đồ thế giới `returnLevel` tại `returnSpawn`, bằng vé (cùng đường với mọi lần chuyển bản đồ). */
  protected leave(p: PlayerEnt): void {
    const d = this.def;
    if (d.practice) {
      // Về đúng level và chỗ đứng trước khi vào (vé không mang điểm = vị trí đã lưu, tức vị trí trong ảnh chụp).
      const back = practiceOrigin(p.char.id);
      // Vào thẳng (không đi từ bản đồ thế giới): không có chỗ để về, ở lại phòng (cổng ra và `/gm dvt` không làm gì).
      if (this.direct.has(p.char.id)) return;
      const lv = back && LEVELS[back] && !LEVELS[back]!.dungeon ? back : null;
      tickets.issue(p.char.id, lv ?? d.returnLevel, lv ? null : d.returnSpawn);
      return this.sendTransfer(p, lv ?? d.returnLevel);
    }
    tickets.issue(p.char.id, d.returnLevel, d.returnSpawn);
    this.sendTransfer(p, d.returnLevel);
  }

  override onPortal(p: PlayerEnt): void {
    const ex = this.def.exit;
    if ((p.move.x - ex.x) ** 2 + (p.move.z - ex.z) ** 2 > 14 * 14) return this.sim.sys(p, 'sys.too_far', undefined, 'bad');
    this.leave(p);
  }

  /** Hồi sinh ở điểm vào; tối đa `maxRevives` lần mỗi người, hết lượt thì được hồi sinh rồi bị đưa ra ngoài. */
  override onRespawn(p: PlayerEnt): void {
    const max = this.def.maxRevives;
    if (max === undefined || (p.s.fl & PF_DEAD) === 0) return super.onRespawn(p);
    const used = this.revives.get(p.char.id) ?? 0;
    super.onRespawn(p);
    if (used >= max) {
      this.sim.sys(p, 'sys.dungeon_revive_out', { name: this.dname }, 'bad');
      return this.leave(p);
    }
    this.revives.set(p.char.id, used + 1);
    this.sim.sys(p, 'sys.dungeon_revive', { n: max - used - 1 }, 'info');
  }

  /** Lệnh GM rời phòng tập. */
  leavePractice(p: PlayerEnt): boolean {
    if (!this.def.practice) return false;
    this.leave(p);
    return true;
  }

  /** Người vừa rời hẳn room: phòng tập trả nhân vật về ảnh chụp (sau lần lưu cuối của `removePlayer`). */
  override afterDrop(charId: number): void {
    if (this.def.practice) practiceEnd(charId);
  }

  override onMonsterKilled(m: MonEnt): void {
    if (this.def.practice) return;
    // Hạ con quái đầu tiên là đã dùng lượt thưởng hôm nay; trong lượt này vẫn nhận đủ.
    void m;
    for (const p of this.sim.players.values()) {
      if (!p.noLoot && this.usedDay(p.char) !== today()) {
        this.markUsed(p.char);
        this.sim.savePlayer(p);
      }
    }
  }

  /**
   * Thưởng hoàn thành: người còn trong lượt thưởng hôm nay (chưa `noLoot` khi vào). Khóa idem theo level, nhân vật và ngày
   * nên dù director chạy lại hay người chơi vào lại cùng ngày cũng không phát hai lần.
   */
  protected onCleared(): void {
    this.payReward();
  }

  /** Bảng tổng kết trận (U5): server tổng hợp từ bộ đếm tại điểm sát thương/hồi máu thật, gửi cho từng người còn trong phòng. */
  private sendRecap(now: number): void {
    const msg = recapOf(this.sim.players.values(), this.levelId, (now - this.startedAt) / 1000, (p) => (p.s.fl & PF_DEAD) !== 0);
    for (const p of this.sim.players.values()) p.client.send(S.RECAP, msg);
  }

  private payReward(): void {
    const r = this.def.reward;
    if (!r) return;
    for (const p of this.sim.players.values()) {
      if (this.sim.grantDungeonReward(p, r, `dungeon:${this.levelId}:${p.char.id}:${today()}`, this.levelId)) this.sim.savePlayer(p);
    }
  }

  private director(): void {
    // Phòng tập: không có đợt, không kết thúc.
    if (this.def.practice) return;
    const now = Date.now();
    if (this.clearedAt) {
      if (now >= this.clearedAt + 20000) {
        this.clearedAt = now + 3600_000;
        for (const p of this.sim.players.values()) this.leave(p);
      }
      return;
    }
    if (this.sim.players.size === 0) return;
    if (this.puzzle?.active) {
      this.puzzle.tick();
      return;
    }
    // Đợt phong ấn (E4-C): chưa mở đủ cửa thì không sang đợt sau, dù quái đã hết.
    if (this.seals && !this.seals.all) return;
    if (this.sim.monsters.some((m) => m.state !== MS_DEAD)) return;
    if (this.seals) this.endSeals();
    const waves = this.def.waves;
    if (!this.nextWaveAt) this.nextWaveAt = now + (waves[this.wave]?.delay ?? 6) * 1000;
    if (now < this.nextWaveAt) return;
    this.nextWaveAt = 0;
    if (!this.startedAt) this.startedAt = now;
    this.wave++;
    if (this.wave > waves.length) {
      this.clearedAt = now;
      this.sim.sysAll('sys.dungeon_clear', { name: this.dname }, 'good');
      this.sendRecap(now);
      this.onCleared();
      return;
    }
    if (this.wave === (this.def.lockAt ?? 2)) this.lock();
    this.spawnWave(at(waves, this.wave - 1, 'waves'));
  }

  /** Đợt phong ấn đang chạy (E4-C, Thần Tàng Điện). */
  private seals: SealSystem | null = null;

  private endSeals(): void {
    this.seals = null;
    this.sim.sealHook = null;
  }

  private startSeals(w: WaveDef): void {
    const def = w.seals!;
    const marker = (x: number, z: number, r: number, dur: number, open: boolean) =>
      this.sim.addHazard({ x, z, r }, 0.2, 0, false, open ? 'frost' : 'fire', '', 0, false, 0, undefined, undefined, 'pool', false, dur);
    this.seals = new SealSystem(
      {
        now: () => Date.now(),
        players: () => this.sim.players.values(),
        isDead: (p) => (p.s.fl & PF_DEAD) !== 0,
        isGhost: (p) => this.sim.soul.isScouting(p),
        teleport: (p, x, z) => void this.sim.teleportTo(p, x, z),
        sys: (p, k, params, type) => this.sim.sys(p, k, params, type),
        sysAll: (k, params, type) => this.sim.sysAll(k, params, type),
        onOpen: (i) => {
          const g = def.reinforce;
          const mon = MONSTER.get(g.mon);
          const d = def.doors[i];
          if (!mon || !d) return;
          for (let k = 0; k < g.n; k++) {
            const a = (k / Math.max(1, g.n)) * Math.PI * 2;
            this.sim.spawnMonster(mon, g.level, d.x + Math.cos(a) * 4, d.z + Math.sin(a) * 4, null);
          }
        },
        marker,
      },
      def,
    );
    this.sim.sealHook = { peek: (p) => this.seals?.peekTalisman(p) ?? -1, open: (i) => this.seals?.unlockDoor(i) };
    this.sim.sysAll('sys.seal_need', undefined, 'info');
  }

  /** Đợt giải đố ba gương đang chạy (E3-M). */
  private puzzle: MirrorPuzzle | null = null;

  private startPuzzle(w: WaveDef): void {
    const pz = w.puzzle!;
    const c = this.def.center;
    this.puzzle = new MirrorPuzzle(pz, {
      now: () => Date.now(),
      players: () => [...this.sim.players.values()].map((p) => ({ sid: p.sid, x: p.move.x, z: p.move.z, dead: (p.s.fl & PF_DEAD) !== 0 })),
      spawnWrong: (g) => {
        const def = MONSTER.get(g.mon);
        if (!def) return;
        for (let k = 0; k < g.n; k++) {
          const a = (k / g.n) * Math.PI * 2;
          this.sim.spawnMonster(def, g.level, c.x + Math.cos(a) * 18, c.z + Math.sin(a) * 18, null);
        }
      },
      fx: (m) => this.sim.fx(m),
      say: (k, params, type) => this.sim.sysAll(k, params, type),
      colorName: (i) => t('mirror.color.' + i),
      solved: (cut) => {
        this.sim.bossDmgMul = 1 - cut;
      },
    });
    this.puzzle.start();
  }

  protected spawnWave(w: WaveDef): void {
    const c = this.def.center;
    if (w.puzzle) {
      this.sim.sysAll('sys.dungeon_wave', { n: this.wave, boss: t('dungeon.' + this.levelId + '.wave.' + this.wave) }, 'info');
      return this.startPuzzle(w);
    }
    if (w.seals) this.startSeals(w);
    let lead = '';
    let i = 0;
    for (const g of w.mons) {
      const def = MONSTER.get(g.id);
      if (!def) continue;
      if (!lead || def.boss) lead = monsterName(def.id);
      const pt = g.at !== undefined ? w.points?.[g.at] : undefined;
      for (let k = 0; k < g.n; k++) {
        if (pt) {
          // Điểm sinh riêng (khe tường, cửa hầm): tỏa quanh điểm trong 4 m.
          const a = (k / Math.max(1, g.n)) * Math.PI * 2;
          this.sim.spawnMonster(def, g.level, pt.x + Math.cos(a) * 3, pt.z + Math.sin(a) * 3, null);
          continue;
        }
        const a = (i++ / 7) * Math.PI * 2 + this.wave;
        const r = def.boss ? 14 : 24 + (k % 2) * 8;
        this.sim.spawnMonster(def, g.level, c.x + Math.cos(a) * r, c.z + Math.sin(a) * r, null);
      }
    }
    this.sim.sysAll(
      'sys.dungeon_wave',
      { n: this.wave, boss: w.title ? t('dungeon.' + this.levelId + '.wave.' + this.wave) : lead },
      'info',
    );
  }
}

/** Lớp room cho một bí cảnh (E1-B): `dungeon` cho Kiếm Trủng, `dungeon-<id>` cho bí cảnh khác. */
export function defineDungeon(levelId: string): typeof DungeonRoom {
  if (!LEVELS[levelId]?.dungeon) throw new Error(`defineDungeon: ${levelId} không phải bí cảnh`);
  if (levelId === DungeonRoom.levelId) return DungeonRoom;
  return class extends DungeonRoom {
    static override levelId = levelId;
  };
}
