// Bài kiểm tra bảo mật: hub game idle (P4). Client giả mạo/lạm dụng giao thức; server phải từ chối, không đổi trạng thái, không tin số liệu từ client.
import { Client, type Room } from 'colyseus.js';
import { S } from '@dtl/shared';
import { GIFT_C, GIFT_S, SECT_C, SECT_S } from '@dtl/shared';
import { IDLE_C, IDLE_S, ROOM_IDLE, ROOM_IDLE_STAGE, actionTotals, hordeTotals, isHordePlan, type IdleActionMsg, type IdleBattleMsg, type IdleRes, type IdleViewState } from '@dtl/shared';
import { WS, W, check, tag, waitUntil } from './lib';

interface Sess {
  client: Client;
  room: Room;
  state: () => IdleViewState | null;
  res: Map<number, IdleRes>;
  battles: IdleBattleMsg[];
  closed: () => number | null;
}

async function joinIdle(name: string, path = 'kiem_tu'): Promise<Sess> {
  const client = new Client(WS);
  const room = await client.joinOrCreate(ROOM_IDLE, { dev: name, path });
  let st: IdleViewState | null = null;
  let code: number | null = null;
  const res = new Map<number, IdleRes>();
  const battles: IdleBattleMsg[] = [];
  room.onMessage(IDLE_S.STATE, (s: IdleViewState) => (st = s));
  room.onMessage(IDLE_S.RES, (r: IdleRes) => res.set(r.reqId, r));
  room.onMessage(IDLE_S.BATTLE, (b: IdleBattleMsg) => battles.push(b));
  room.onMessage('*', () => {});
  room.onLeave((c) => (code = c));
  await waitUntil(() => st !== null);
  return { client, room, state: () => st, res, battles, closed: () => code };
}

let req = 1;
async function ask(s: Sess, type: string, payload: Record<string, unknown>): Promise<IdleRes | undefined> {
  const reqId = req++;
  s.room.send(type, { reqId, ...payload });
  await waitUntil(() => s.res.has(reqId), 3000);
  return s.res.get(reqId);
}

export async function runIdle(): Promise<void> {
  const name = `idle${tag}`;
  const s = await joinIdle(name);
  const st0 = s.state();
  check('idle: vào hub nhận trạng thái ban đầu', !!st0 && st0.level === 1 && st0.linhThach === 0 && st0.farm === null);

  // 1. Ý định không hợp lệ bị từ chối bằng mã lỗi, trạng thái giữ nguyên
  const bad: [string, Record<string, unknown>, string][] = [
    [IDLE_C.FARM_START, { stage: 'ai_nk_2', tier: 1 }, 'locked'],
    [IDLE_C.FARM_START, { stage: 'ai_nk_1', tier: 5 }, 'tier'],
    [IDLE_C.FARM_START, { stage: 'khong_co', tier: 1 }, 'locked'],
    [IDLE_C.FARM_START, { stage: 'ai_nk_1', tier: -3 }, 'bad_msg'],
    [IDLE_C.FARM_START, { stage: 'ai_nk_1', tier: 1.5 }, 'bad_msg'],
    [IDLE_C.FARM_START, { stage: 'ai_nk_1', tier: 1e12 }, 'bad_msg'],
    [IDLE_C.FARM_START, { stage: '../../etc', tier: 1 }, 'bad_msg'],
    [IDLE_C.FARM_START, { stage: { $ne: 1 }, tier: 1 }, 'bad_msg'],
    [IDLE_C.BOSS, { stage: 'ai_nk_1', tier: 10 }, 'tier'],
    [IDLE_C.FORGE, { slot: 'weapon', count: 1 }, 'locked'],
    [IDLE_C.FORGE, { slot: 'weapon', count: 1000 }, 'bad_msg'],
    [IDLE_C.FORGE, { slot: 'artifact', count: 1 }, 'bad_msg'],
    [IDLE_C.KM, { line: 'cong' }, 'linh_thach'],
    [IDLE_C.KM, { line: '__proto__' }, 'bad_msg'],
    [IDLE_C.KM, { line: 'cong', count: 100000 }, 'bad_msg'],
    [IDLE_C.KM, { line: 'cong', count: -2 }, 'bad_msg'],
    [IDLE_C.FARM_STOP, {}, 'no_farm'],
    [IDLE_C.GM, { cmd: 'gold', n: 999999 }, 'gm_off'],
    [IDLE_C.GM, { cmd: 'stage', n: 10, id: 'ai_nk_1' }, 'gm_off'],
    [IDLE_C.GM, { cmd: 'boss', n: 0, id: 'ac_nk_1' }, 'gm_off'],
    [IDLE_C.GM, { cmd: 'herb', n: 5 }, 'gm_off'],
    [IDLE_C.GM, { cmd: 'friend', n: 0, id: 'ban_thu' }, 'gm_off'],
    [IDLE_C.GM, { cmd: 'shard', n: 5, id: 'lb_da_dang_linh' }, 'gm_off'],
    [IDLE_C.GM, { cmd: 'tinvat', n: 5 }, 'gm_off'],
    [IDLE_C.GM, { cmd: 'xoa_het', n: 1 }, 'bad_msg'],
    // 08/12: `idle.path` đã bỏ (Lâm Thồn thành model, đổi qua `idle.model`)
    ['idle.path', { path: 'tuyet_thuc' }, 'bad_msg'],
    [IDLE_C.MODEL, { model: 'khong_co' }, 'bad_msg'],
    [IDLE_C.MODEL, { model: '__proto__' }, 'bad_msg'],
    [IDLE_C.MODEL, { model: { $ne: 1 } }, 'bad_msg'],
    [IDLE_C.MODEL, { model: 'kiem_tu' }, 'same_model'],
    // model Lâm Thồn: server kiểm cấp (≥ 30), bỏ qua `level` giả trong payload
    [IDLE_C.MODEL, { model: 'lam_thon' }, 'level'],
    [IDLE_C.MODEL, { model: 'lam_thon', level: 99 }, 'level'],
    [IDLE_C.TACTICS, { tactics: [{ slot: 0, skill: 'skl_kim_cuong_bat_hoai', when: { kind: 'ready' } }] }, 'skill'],
    [IDLE_C.MILESTONE, { stage: 'ai_nk_1', tier: 10 }, 'ms_unreached'],
    [IDLE_C.MILESTONE, { stage: 'ai_nk_1', tier: 7 }, 'ms_bad'],
    [IDLE_C.MILESTONE, { stage: 'ai_nk_1', tier: 'gold' }, 'bad_msg'],
    [IDLE_C.MILESTONE, { stage: 'khong_co', tier: 5 }, 'ms_bad'],
    [IDLE_C.MILESTONE, { stage: 'ai_nk_2', tier: 5 }, 'locked'],
    [IDLE_C.SCAN, { boss: 'ac_nk_1' }, 'not_done'],
    [IDLE_C.SCAN, { boss: 'khong_co' }, 'locked'],
    [IDLE_C.SCAN, { boss: { $ne: 1 } }, 'bad_msg'],
    [IDLE_C.AUTO, { on: 'yes' }, 'bad_msg'],
    [IDLE_C.SEEN, { what: 'gold' }, 'bad_msg'],
    [IDLE_C.TACTICS, { tactics: [{ slot: 9, skill: 'skl_kiem_khi_tram', when: { kind: 'ready' } }] }, 'bad_msg'],
  ];
  let paced = 0;
  for (const [type, payload, err] of bad) {
    if (++paced % 8 === 0) await W(1200); // xô token của hub (burst 20, 8 tin/giây): đừng làm cạn trước các bài sau
    const r = await ask(s, type, payload);
    check(`idle: ${type} ${JSON.stringify(payload).slice(0, 48)} → ${err}`, !!r && !r.ok && r.err === err, JSON.stringify(r));
  }
  // 1a. Hệ P7 (Nhật Khóa, Luyện Đan Phòng, đan): phiên riêng để đếm tin hỏng không cộng dồn với các ca ở trên (ngắt sau 30 tin hỏng).
  const sp = await joinIdle(`${name}p7`);
  const p7bad: [string, Record<string, unknown>, string][] = [
    [IDLE_C.SHOP_BUY, { id: 'khong_co' }, 'shop_gone'],
    [IDLE_C.SHOP_BUY, { id: 'd_ore_50', price: 0, qty: 999 }, 'linh_thach'],
    [IDLE_C.SHOP_BUY, { id: 'd_ore_100' }, 'shop_coin'],
    [IDLE_C.SHOP_BUY, { id: '../x' }, 'bad_msg'],
    [IDLE_C.SHOP_BUY, {}, 'bad_msg'],
    [IDLE_C.SHOP_EXCHANGE, {}, 'linh_thach'],
    [IDLE_C.COMP_CLAIM, { id: 'lb_tuyet_vi_ho' }, 'comp_locked'],
    [IDLE_C.COMP_SET, { id: 'lb_tuyet_vi_ho' }, 'comp_locked'],
    [IDLE_C.COMP_UP, { id: 'lb_da_dang_linh' }, 'comp_locked'],
    [IDLE_C.COMP_UP, { id: '../x' }, 'bad_msg'],
    [IDLE_C.COMP_SET, { id: { $ne: 1 } }, 'bad_msg'],
    [IDLE_C.COMP_CLAIM, {}, 'bad_msg'],
    [IDLE_C.QUEST_CLAIM, { kind: 'daily', tier: 1 }, 'q_unmet'],
    [IDLE_C.QUEST_CLAIM, { kind: 'weekly', tier: 3 }, 'q_unmet'],
    [IDLE_C.QUEST_CLAIM, { kind: 'daily', tier: 0 }, 'bad_msg'],
    [IDLE_C.QUEST_CLAIM, { kind: 'daily', tier: 4 }, 'bad_msg'],
    [IDLE_C.QUEST_CLAIM, { kind: 'monthly', tier: 1 }, 'bad_msg'],
    [IDLE_C.QUEST_CLAIM, { kind: { $ne: 1 }, tier: 1 }, 'bad_msg'],
    [IDLE_C.QUEST_CLAIM, { kind: 'daily', tier: 1, linhThach: 999999, tinVat: 99 }, 'q_unmet'],
    [IDLE_C.ALCH_START, { slot: 0, recipe: 'rc_dan_manh_luc_1', count: 1 }, 'alch_locked'],
    [IDLE_C.ALCH_START, { slot: 7, recipe: 'rc_dan_manh_luc_1', count: 1 }, 'bad_msg'],
    [IDLE_C.ALCH_START, { slot: 0, recipe: 'rc_dan_manh_luc_1', count: 0 }, 'bad_msg'],
    [IDLE_C.ALCH_START, { slot: 0, recipe: '../x', count: 1 }, 'bad_msg'],
    [IDLE_C.ALCH_START, { slot: -1, recipe: 'rc_dan_manh_luc_1', count: 1 }, 'bad_msg'],
    [IDLE_C.ALCH_CLAIM, { slot: 0 }, 'alch_empty'],
    [IDLE_C.ALCH_CLAIM, { slot: 'a' }, 'bad_msg'],
    [IDLE_C.BOSS, { stage: 'ai_nk_1', tier: 10, pills: ['dan_manh_luc_1', 'dan_kim_cuong_1', 'dan_bao_huyet_1'] }, 'bad_msg'],
    [IDLE_C.BOSS, { stage: 'ai_nk_1', tier: 10, pills: 'dan_manh_luc_1' }, 'bad_msg'],
    [IDLE_C.TOWER, { start: true, pills: ['dan_khong_co'] }, 'level'],
  ];
  // Tông Môn / Nhật Ải Chủ (P7-5): kênh riêng `idle.s.sect.res`.
  const sectAsk = async (type: string, payload: Record<string, unknown>): Promise<{ ok: boolean; err?: string } | undefined> => {
    const reqId = req++;
    let got: { ok: boolean; err?: string } | undefined;
    sp.room.onMessage(SECT_S.RES, (r: { reqId: number; ok: boolean; err?: string }) => {
      if (r.reqId === reqId) got = r;
    });
    sp.room.send(type, { reqId, ...payload });
    await waitUntil(() => got !== undefined, 3000);
    return got;
  };
  const sectBad: [string, Record<string, unknown>, string][] = [
    [SECT_C.HIT, {}, 'gate'],
    [SECT_C.DAY, {}, 'gate'],
    [SECT_C.HIT, { pills: ['dan_manh_luc_1'] }, 'gate'],
    [SECT_C.HIT, { pills: 'x' }, 'bad_msg'],
    [SECT_C.HIT, { pills: ['a', 'b', 'c'] }, 'bad_msg'],
    [SECT_C.HIT, { pills: [{ $ne: 1 }] }, 'bad_msg'],
    [SECT_C.CLAIM, { what: 'gold' }, 'bad_msg'],
    [SECT_C.CLAIM, { what: 'kill' }, 'nothing'],
    [SECT_C.CLAIM, { what: 'week' }, 'nothing'],
    [SECT_C.CLAIM, { what: 'week', week: -5, linhThach: 9e9 }, 'nothing'],
  ];
  for (const [type, payload, err] of sectBad) {
    await W(150);
    const r = await sectAsk(type, payload);
    check(`idle(p7): ${type} ${JSON.stringify(payload).slice(0, 48)} → ${err}`, !!r && !r.ok && r.err === err, JSON.stringify(r));
  }
  // Tặng Lễ / Đạo Hữu (P7-7): kênh riêng `idle.s.gift.res`.
  const giftAsk = async (type: string, payload: Record<string, unknown>): Promise<{ ok: boolean; err?: string } | undefined> => {
    const reqId = req++;
    let got: { ok: boolean; err?: string } | undefined;
    sp.room.onMessage(GIFT_S.RES, (r: { reqId: number; ok: boolean; err?: string }) => {
      if (r.reqId === reqId) got = r;
    });
    sp.room.send(type, { reqId, ...payload });
    await waitUntil(() => got !== undefined, 3000);
    return got;
  };
  const giftBad: [string, Record<string, unknown>, string][] = [
    [GIFT_C.SEND, { to: 0 }, 'bad_msg'],
    [GIFT_C.SEND, { to: -3 }, 'bad_msg'],
    [GIFT_C.SEND, { to: { $ne: 1 } }, 'bad_msg'],
    [GIFT_C.SEND, { to: 999999, qty: 50, item: 'dao_bai' }, 'no_user'],
    [GIFT_C.CLAIM, { id: 1.5 }, 'bad_msg'],
    [GIFT_C.CLAIM, { id: 424242 }, 'nothing'],
    [GIFT_C.CLAIM, {}, 'bad_msg'],
  ];
  for (const [type, payload, err] of giftBad) {
    await W(1700);
    const r = await giftAsk(type, payload);
    check(`idle(p7): ${type} ${JSON.stringify(payload).slice(0, 48)} → ${err}`, !!r && !r.ok && r.err === err, JSON.stringify(r));
  }
  let paced7 = 0;
  for (const [type, payload, err] of p7bad) {
    if (++paced7 % 8 === 0) await W(1200);
    const r = await ask(sp, type, payload);
    check(`idle(p7): ${type} ${JSON.stringify(payload).slice(0, 48)} → ${err}`, !!r && !r.ok && r.err === err, JSON.stringify(r));
  }
  try {
    await Promise.race([sp.room.leave(), W(500)]);
  } catch {
    /* đã đóng */
  }
  const st1 = s.state();
  check('idle: ý định sai không đổi trạng thái', !!st1 && st1.linhThach === 0 && st1.tuVi === 0 && st1.farm === null);
  check('idle: Nhật Khóa có 3 nhiệm vụ ngày/tuần, rương chưa nhận được, không có Tín Vật', !!st1 && st1.quest?.daily.quests.length === 3 && st1.quest.weekly.quests.length === 3 && st1.quest.daily.chests.every((c) => !c.ready) && !(st1.bag?.tin_vat), JSON.stringify(st1?.quest?.daily.points));
  check('idle: Tự Đẩy Tầng bật mặc định, không vé, tab khóa theo cấp/Ải Chủ', !!st1 && st1.autoPush === true && st1.tickets === 0 && st1.locks?.thienThu.open === false && st1.locks.baoCac.open === false && st1.badges?.milestone === 0, JSON.stringify(st1 && { a: st1.autoPush, k: st1.locks }));

  // 1b. Hướng tu: người mới là Kiếm tu, model mặc định; tin đổi hướng cũ (`idle.path`, kể cả tuyet_thuc) bị từ chối; model Lâm Thồn cần cấp 30 (server kiểm)
  check('idle: nhân vật mới là Kiếm tu, model mặc định', s.state()?.path === 'kiem_tu' && s.state()?.model === undefined);
  const gone = await ask(s, 'idle.path', { path: 'tuyet_thuc', linhThach: 999999, level: 47 });
  check('idle: tin đổi hướng tu cũ bị từ chối (bad_msg), không đổi trạng thái', !!gone && !gone.ok && gone.err === 'bad_msg' && s.state()?.path === 'kiem_tu' && s.state()?.model === undefined && s.state()?.level === 1, JSON.stringify(gone));

  // 2. Trường thừa (gold, reward…) bị bỏ qua; thưởng chỉ do server tính
  const r = await ask(s, IDLE_C.FARM_START, { stage: 'ai_nk_1', tier: 1, gold: 999999, linhThach: 999999, tuVi: 999999, reward: { tuVi: 1e9 }, level: 47 });
  check('idle: bắt đầu cày hợp lệ (trường thừa bị bỏ)', !!r && r.ok, JSON.stringify(r));
  const got = await waitUntil(() => s.battles.length >= 1, 8000);
  check('idle: server chạy trận và gửi nhật ký', got && (s.battles[0]?.events.length ?? 0) > 5);
  const st2 = s.state();
  check('idle: thưởng chỉ do server tính (không nhận số của client)', !!st2 && st2.linhThach < 100 && st2.tuVi < 100 && st2.level === 1, JSON.stringify(st2 && { l: st2.level, t: st2.tuVi, lt: st2.linhThach }));

  // 3. Gửi lại cùng reqId: không áp hai lần
  s.room.send(IDLE_C.FARM_STOP, { reqId: 777 });
  await waitUntil(() => s.res.has(777), 3000);
  const first = s.res.get(777);
  s.res.delete(777);
  s.room.send(IDLE_C.FARM_STOP, { reqId: 777 });
  await waitUntil(() => s.res.has(777), 3000);
  check('idle: gửi lại cùng reqId nhận cùng kết quả (idempotent)', !!first?.ok && JSON.stringify(s.res.get(777)) === JSON.stringify(first));

  req = 1000; // reqId phải lớn hơn lastReq (777 ở trên)
  await W(1500); // hub idle: xô token burst 20 (các bài trên gửi dồn tin) cần hồi trước bài Thu Hoạch
  // 3b. Thu Hoạch: nhân vật mới không có gì để nhận; không nhận được báo cáo của người khác / số do client tự khai
  const hv = await ask(s, IDLE_C.HARVEST, { harvest: { runs: 99999, tuVi: 1e9 } });
  check('idle: Thu Hoạch không có báo cáo → null, không thưởng', !!hv && hv.ok && !hv.harvest, JSON.stringify(hv));
  const stH = s.state();
  check('idle: Thu Hoạch giả không đổi số dư', !!stH && stH.linhThach < 100 && stH.level === 1);

  const ak = await ask(s, IDLE_C.HARVEST_ACK, { harvest: { runs: 1 } });
  check('idle: xác nhận Thu Hoạch khi không có gì vẫn an toàn', !!ak && ak.ok, JSON.stringify(ak));

  // 4. Tin của loại server / tin lạ không làm gì và không làm sập
  s.room.send(IDLE_S.STATE, { level: 47 });
  s.room.send('idle.s.battle', {});
  s.room.send('chat', { m: 'x' });
  await W(300);
  check('idle: tin loại server/loại lạ bị bỏ qua', s.state()?.level === 1 && s.closed() === null);

  // 5. Mạo danh: không có thông tin đăng nhập hợp lệ thì không vào được
  let denied = false;
  try {
    const c = new Client(WS);
    await c.joinOrCreate(ROOM_IDLE, {});
  } catch {
    denied = true;
  }
  check('idle: không đăng nhập thì không vào được hub', denied);
  let deniedStage = false;
  try {
    await new Client(WS).joinOrCreate(ROOM_IDLE_STAGE, {});
  } catch {
    deniedStage = true;
  }
  check('idle: không đăng nhập thì không vào được sân khấu', deniedStage);
  const stageRoom = await new Client(WS).joinOrCreate(ROOM_IDLE_STAGE, { dev: name + 'st' });
  const stageInit = await new Promise<{ room?: string; char?: { room?: string } }>((res) => stageRoom.onMessage(S.INIT, res));
  check('idle: sân khấu đặt nhân vật ở Đài Thí Luyện (dien_vo_v2), không phải bản đồ thế giới', stageInit.room === 'dungeon-dien_vo_v2', JSON.stringify({ r: stageInit.room }));
  await stageRoom.leave();

  // 6. Một nhân vật một phiên: đăng nhập lần hai đẩy phiên cũ
  const s2 = await joinIdle(name);
  const kicked = await waitUntil(() => s.closed() !== null, 4000);
  check('idle: đăng nhập lần hai thay phiên cũ (đóng mã 4002)', kicked && s.closed() === 4002, String(s.closed()));
  check('idle: phiên mới vẫn dùng được', s2.state()?.level === 1);

  // 7. Gửi dồn dập: bị giới hạn tần suất rồi ngắt
  let rate = 0;
  s2.room.onMessage(IDLE_S.RES, (x: IdleRes) => {
    if (x.err === 'rate') rate++;
  });
  for (let i = 0; i < 200; i++) s2.room.send(IDLE_C.KM, { reqId: 50_000 + i, line: 'cong' });
  await waitUntil(() => rate > 0, 3000);
  check('idle: gửi dồn dập bị trả lỗi rate', rate > 0, `rate=${rate}`);
  const dropped = await waitUntil(() => s2.closed() !== null, 4000);
  check('idle: lạm dụng kéo dài bị ngắt kết nối (4001)', dropped && s2.closed() === 4001, String(s2.closed()));

  // 8. Tin rác (không phải đối tượng) nhiều lần cũng bị ngắt, server vẫn sống
  const s3 = await joinIdle(`${name}b`);
  for (let i = 0; i < 60; i++) s3.room.send(IDLE_C.FARM_START, 'rác');
  const kicked3 = await waitUntil(() => s3.closed() !== null, 4000);
  check('idle: tin rác lặp lại bị ngắt (4001)', kicked3 && s3.closed() === 4001, String(s3.closed()));
  await runIdleAction(name);
  const h = await fetch(WS.replace(/^ws/, 'http') + '/health');
  check('idle: server vẫn khỏe sau các đòn thử', h.ok);
  for (const x of [s2, s3]) {
    try {
      await Promise.race([x.room.leave(), W(500)]); // phòng đã bị server đóng thì leave() không bao giờ xong
    } catch {
      /* đã đóng */
    }
  }
}

/**
 * Chế độ chơi tay (docs/handbook/action-mode.md): kết quả trận do client báo nhưng server giữ giới hạn — token một lần, số quái ≤ kế hoạch,
 * thời lượng tối thiểu + đồng hồ server, thưởng chỉ do server tính. Phiên riêng để đếm tin hỏng không cộng dồn với các bài khác.
 */
async function runIdleAction(name: string): Promise<void> {
  const s = await joinIdle(`${name}act`);
  const acts: IdleActionMsg[] = [];
  s.room.onMessage(IDLE_S.ACTION, (m: IdleActionMsg) => acts.push(m));
  // reqId riêng của phiên này: server chỉ nhận reqId trong cửa sổ `lastReq + 1000` (bộ đếm chung đã vượt 1000 ở các bài trên).
  let rq = 1;
  const ask = async (sess: Sess, type: string, payload: Record<string, unknown>): Promise<IdleRes | undefined> => {
    const reqId = rq++;
    sess.room.send(type, { reqId, ...payload });
    await waitUntil(() => sess.res.has(reqId), 3000);
    return sess.res.get(reqId);
  };
  const fin = (token: string, extra: Record<string, unknown>) => ask(s, IDLE_C.ACTION_FINISH, { token, won: false, kills: 0, elites: 0, bossKilled: false, durMs: 20_000, ...extra });
  const bad: [string, Record<string, unknown>, string][] = [
    [IDLE_C.ACTION_FINISH, { token: 'ab'.repeat(16), won: true, kills: 5, elites: 0, bossKilled: false, durMs: 20_000 }, 'run_token'],
    [IDLE_C.ACTION_START, { mode: 'farm', stage: 'ai_nk_2', tier: 1 }, 'locked'],
    [IDLE_C.ACTION_START, { mode: 'farm', stage: 'ai_nk_1', tier: 5 }, 'tier'],
    [IDLE_C.ACTION_START, { mode: 'boss', stage: 'ai_nk_1', tier: 10 }, 'tier'],
    [IDLE_C.ACTION_START, { mode: 'farm', stage: 'ai_nk_1', tier: 1, pills: ['dan_manh_luc_1'] }, 'bad_msg'],
    [IDLE_C.ACTION_START, { mode: 'pvp', stage: 'ai_nk_1', tier: 1 }, 'bad_msg'],
    [IDLE_C.ACTION_FINISH, { token: 'x', won: true, kills: 5, elites: 0, bossKilled: false, durMs: 1 }, 'bad_msg'],
    [IDLE_C.ACTION_FINISH, { token: 'ab'.repeat(16), won: true, kills: -1, elites: 0, bossKilled: false, durMs: 1 }, 'bad_msg'],
  ];
  for (const [type, payload, err] of bad) {
    await W(150);
    const r = await ask(s, type, payload);
    check(`idle(tay): ${type} ${JSON.stringify(payload).slice(0, 48)} → ${err}`, !!r && !r.ok && r.err === err, JSON.stringify(r));
  }
  const startRun = async (): Promise<Extract<IdleActionMsg, { phase: 'start' }> | null> => {
    const n = acts.length;
    const r = await ask(s, IDLE_C.ACTION_START, { mode: 'farm', stage: 'ai_nk_1', tier: 1, linhThach: 1e9, reward: { tuVi: 1e9 } });
    await waitUntil(() => acts.length > n, 3000);
    const m = acts[acts.length - 1];
    return r?.ok && m?.phase === 'start' ? m : null;
  };
  const a = await startRun();
  check('idle(tay): mở trận nhận token + kế hoạch từ server', !!a && /^[0-9a-f]{32}$/.test(a.token) && a.plan.waves.length > 0 && a.minDurMs >= 8000);
  if (!a) return;
  const total = actionTotals(a.plan).total;
  const elites = actionTotals(a.plan).elites;
  const again = await ask(s, IDLE_C.ACTION_START, { mode: 'farm', stage: 'ai_nk_1', tier: 1 });
  check('idle(tay): mở trận thứ hai khi trận đang sống → run_live', !!again && !again.ok && again.err === 'run_live', JSON.stringify(again));
  const fast = await fin(a.token, { won: true, kills: total, elites, durMs: a.minDurMs });
  check('idle(tay): báo thắng ngay (đồng hồ server chưa trôi) → run_fast', !!fast && !fast.ok && fast.err === 'run_fast', JSON.stringify(fast));
  const tooShort = await fin(a.token, { won: true, kills: total, elites, durMs: 1000 });
  check('idle(tay): thời lượng dưới mức tối thiểu → run_fast', !!tooShort && !tooShort.ok && tooShort.err === 'run_fast', JSON.stringify(tooShort));
  const lie = await fin(a.token, { won: true, kills: total + 50, elites, durMs: a.minDurMs });
  check('idle(tay): giết nhiều hơn kế hoạch → bad_msg', !!lie && !lie.ok && lie.err === 'bad_msg', JSON.stringify(lie));
  const reuse = await fin(a.token, { won: false, kills: 1, durMs: a.minDurMs });
  check('idle(tay): token đã bị tiêu sau báo gian → run_token', !!reuse && !reuse.ok && reuse.err === 'run_token', JSON.stringify(reuse));
  const lt0 = s.state()?.linhThach ?? 0;
  const b = await startRun();
  check('idle(tay): mở lại trận sau khi token cũ bị tiêu', !!b);
  if (!b) return;
  await W(b.minDurMs + 300);
  const n = acts.length;
  const good = await fin(b.token, { won: true, kills: actionTotals(b.plan).total, elites: actionTotals(b.plan).elites, durMs: b.minDurMs, reward: { linhThach: 1e9 }, gold: 1e9 });
  await waitUntil(() => acts.length > n, 3000);
  const fm = acts[acts.length - 1];
  check('idle(tay): kết thúc hợp lệ nhận thưởng do server tính', !!good?.ok && fm?.phase === 'finish' && !!fm.reward && fm.reward.linhThach < 1000, JSON.stringify({ good, fm }));
  await waitUntil(() => (s.state()?.linhThach ?? 0) > lt0, 3000);
  const lt1 = s.state()?.linhThach ?? 0;
  check('idle(tay): số dư tăng vừa phải (trường thừa của client bị bỏ)', lt1 > lt0 && lt1 < 1000, `${lt0} → ${lt1}`);
  const dup = await fin(b.token, { won: true, kills: actionTotals(b.plan).total, elites: actionTotals(b.plan).elites, durMs: b.minDurMs });
  check('idle(tay): báo lại cùng token không nhận thưởng lần hai → run_token', !!dup && !dup.ok && dup.err === 'run_token' && (s.state()?.linhThach ?? 0) === lt1, JSON.stringify(dup));

  // Biển Quái (H5): cùng action.start/finish với cờ `horde`; kế hoạch, bộ chiêu bầy, tổng quái và thời lượng tối thiểu đều do server dựng.
  const hBad = await ask(s, IDLE_C.ACTION_START, { mode: 'farm', stage: 'ai_nk_1', tier: 1, horde: 'yes' });
  check('idle(bầy): cờ horde không phải boolean → bad_msg', !!hBad && !hBad.ok && hBad.err === 'bad_msg', JSON.stringify(hBad));
  const nh = acts.length;
  const hr = await ask(s, IDLE_C.ACTION_START, {
    mode: 'farm',
    stage: 'ai_nk_1',
    tier: 1,
    horde: true,
    kit: [{ skill: 'kiem_khi_tram', shape: { kind: 'drop', range: 20, radius: 30, knock: 0, cap: 9999 } }],
    total: 1,
    aliveMax: 9999,
    minDurMs: 1,
  });
  await waitUntil(() => acts.length > nh, 3000);
  const h = acts[acts.length - 1];
  const hp = h?.phase === 'start' && isHordePlan(h.plan) ? h.plan : null;
  check('idle(bầy): mở trận bầy nhận kế hoạch bầy của server (bỏ kit/total/aliveMax/minDurMs của client)', !!hr?.ok && !!hp && hp.horde.total > 200 && hp.horde.aliveMax <= 300 && (hp.horde.kit ?? []).every((k) => k.shape.cap < 9999) && h?.phase === 'start' && h.minDurMs > 60_000, JSON.stringify({ hr, total: hp?.horde.total, aliveMax: hp?.horde.aliveMax, minDurMs: h?.phase === 'start' ? h.minDurMs : null }));
  if (hp && h?.phase === 'start') {
    const ht = hordeTotals(hp);
    const hFast = await fin(h.token, { won: true, kills: ht.total, elites: ht.elites, durMs: h.minDurMs });
    check('idle(bầy): báo thắng ngay (đồng hồ server chưa trôi) → run_fast', !!hFast && !hFast.ok && hFast.err === 'run_fast', JSON.stringify(hFast));
    const hShort = await fin(h.token, { won: false, kills: Math.floor(ht.total / 2), elites: 0, durMs: 9000 });
    check('idle(bầy): giết nửa bầy trong 9 giây (lịch sinh chưa đủ quái) → run_fast', !!hShort && !hShort.ok && hShort.err === 'run_fast', JSON.stringify(hShort));
    const hLie = await fin(h.token, { won: true, kills: ht.total + 1, elites: ht.elites, durMs: 200_000 });
    check('idle(bầy): giết nhiều hơn tổng bầy → bad_msg', !!hLie && !hLie.ok && hLie.err === 'bad_msg', JSON.stringify(hLie));
    const hReuse = await fin(h.token, { won: false, kills: 1, durMs: 9000 });
    check('idle(bầy): token đã bị tiêu sau báo gian → run_token', !!hReuse && !hReuse.ok && hReuse.err === 'run_token', JSON.stringify(hReuse));
  }
  try {
    await Promise.race([s.room.leave(), W(500)]);
  } catch {
    /* đã đóng */
  }
}
