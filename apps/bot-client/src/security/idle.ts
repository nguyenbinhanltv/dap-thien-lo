// Bài kiểm tra bảo mật: hub game idle (P4). Client giả mạo/lạm dụng giao thức; server phải từ chối, không đổi trạng thái, không tin số liệu từ client.
import { Client, type Room } from 'colyseus.js';
import { S } from '@dtl/shared';
import { GIFT_C, GIFT_S, SECT_C, SECT_S } from '@dtl/shared';
import { IDLE_C, IDLE_S, ROOM_IDLE, ROOM_IDLE_STAGE, type IdleBattleMsg, type IdleRes, type IdleViewState } from '@dtl/shared';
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
    [IDLE_C.PATH, { path: 'khong_co' }, 'bad_msg'],
    [IDLE_C.PATH, { path: '__proto__' }, 'bad_msg'],
    [IDLE_C.PATH, { path: { $ne: 1 } }, 'bad_msg'],
    [IDLE_C.PATH, { path: 'kiem_tu' }, 'same_path'],
    // hướng đặc biệt Tuyệt Thức Kiếm Tu: server kiểm cấp (≥ 30), bỏ qua `level` giả trong payload
    [IDLE_C.PATH, { path: 'tuyet_thuc' }, 'level'],
    [IDLE_C.PATH, { path: 'tuyet_thuc', level: 99 }, 'level'],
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

  // 1b. Chọn hướng tu khi còn mới: được; đổi lại được; sau khi chơi thì khóa
  check('idle: nhân vật mới chưa khóa hướng tu', s.state()?.pathLocked === false);
  const pick = await ask(s, IDLE_C.PATH, { path: 'the_tu', linhThach: 999999, level: 47 });
  check('idle: chọn hướng tu khi còn mới (trường thừa bị bỏ)', !!pick && pick.ok, JSON.stringify(pick));
  await waitUntil(() => s.state()?.path === 'the_tu');
  const stp = s.state();
  check('idle: hướng tu đổi, không nhận số từ client', !!stp && stp.path === 'the_tu' && stp.level === 1 && stp.linhThach === 0, JSON.stringify(stp && { p: stp.path, l: stp.level, lt: stp.linhThach }));

  const back = await ask(s, IDLE_C.PATH, { path: 'kiem_tu' });
  check('idle: còn mới thì chọn lại được', !!back && back.ok, JSON.stringify(back));
  await waitUntil(() => s.state()?.path === 'kiem_tu');

  // 2. Trường thừa (gold, reward…) bị bỏ qua; thưởng chỉ do server tính
  const r = await ask(s, IDLE_C.FARM_START, { stage: 'ai_nk_1', tier: 1, gold: 999999, linhThach: 999999, tuVi: 999999, reward: { tuVi: 1e9 }, level: 47 });
  check('idle: bắt đầu cày hợp lệ (trường thừa bị bỏ)', !!r && r.ok, JSON.stringify(r));
  const locked = await ask(s, IDLE_C.PATH, { path: 'dan_su' });
  check('idle: đã cày thì khóa hướng tu (path_locked)', !!locked && !locked.ok && locked.err === 'path_locked', JSON.stringify(locked));
  check('idle: view báo pathLocked', s.state()?.pathLocked === true);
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
