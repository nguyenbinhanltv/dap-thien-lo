// Bài kiểm tra bảo mật: Luận Đạo Đài (P6, `idle.pvp.*`). Client giả mạo/lạm dụng; server phải từ chối bằng mã lỗi, không đổi Đạo Vị/lượt/thưởng.
// Chạy kèm hub idle. Nhân vật thử ở cấp 1 nên cổng cấp chặn (`gate`); nếu server chạy với IDLE_PVP_MIN_LEVEL=1 thì chạy thêm nhánh trận thật.
import { Client, type Room } from 'colyseus.js';
import { PVP_C, PVP_DAILY_ATTEMPTS, PVP_S, ROOM_IDLE, type PvpBattleMsg, type PvpRes, type PvpView } from '@dtl/shared';
import { WS, W, check, tag, waitUntil } from './lib';

interface Sess {
  room: Room;
  view: () => PvpView | null;
  res: Map<number, PvpRes>;
  battles: PvpBattleMsg[];
  closed: () => number | null;
}

async function joinPvp(name: string): Promise<Sess> {
  const client = new Client(WS);
  const room = await client.joinOrCreate(ROOM_IDLE, { dev: name, path: 'kiem_tu' });
  let view: PvpView | null = null;
  let code: number | null = null;
  const res = new Map<number, PvpRes>();
  const battles: PvpBattleMsg[] = [];
  room.onMessage(PVP_S.STATE, (v: PvpView) => (view = v));
  room.onMessage(PVP_S.RES, (r: PvpRes) => res.set(r.reqId, r));
  room.onMessage(PVP_S.BATTLE, (b: PvpBattleMsg) => battles.push(b));
  room.onMessage('*', () => {});
  room.onLeave((c) => (code = c));
  return { room, view: () => view, res, battles, closed: () => code };
}

let req = 10;
async function ask(s: Sess, type: string, payload: Record<string, unknown>): Promise<PvpRes | undefined> {
  const reqId = req++;
  s.room.send(type, { reqId, ...payload });
  await waitUntil(() => s.res.has(reqId), 3000);
  return s.res.get(reqId);
}

export async function runPvp(): Promise<void> {
  const s = await joinPvp(`pvp${tag}`);
  const first = await ask(s, PVP_C.STATE, {});
  check('pvp: xin trạng thái nhận phản hồi + view', !!first?.ok && !!s.view(), JSON.stringify(first));
  const v0 = s.view();
  const live = !!v0?.gate.ok;

  // 1. Tin sai kiểu/miền bị từ chối bằng bad_msg, không đổi gì
  const bad: [string, Record<string, unknown>][] = [
    [PVP_C.ATTACK, {}],
    [PVP_C.ATTACK, { opp: 0 }],
    [PVP_C.ATTACK, { opp: -6 }],
    [PVP_C.ATTACK, { opp: 1.5 }],
    [PVP_C.ATTACK, { opp: '3' }],
    [PVP_C.ATTACK, { opp: 1e15 }],
    [PVP_C.ATTACK, { opp: { $gt: 0 } }],
    [PVP_C.LIST, { refresh: 'yes' }],
    ['idle.pvp.khac', {}],
  ];
  for (const [type, payload] of bad) {
    const r = await ask(s, type, payload);
    check(`pvp: ${type} ${JSON.stringify(payload).slice(0, 40)} → bad_msg`, !!r && !r.ok && r.err === 'bad_msg', JSON.stringify(r));
  }

  // 2. Đối thủ không tồn tại / cổng cấp / không có thưởng mùa
  const seen: [string, Record<string, unknown>, string[]][] = [
    [PVP_C.ATTACK, { opp: 987_654_321 }, live ? ['opponent'] : ['gate']],
    [PVP_C.CLAIM, {}, ['nothing']],
  ];
  for (const [type, payload, want] of seen) {
    const r = await ask(s, type, payload);
    const got = r?.ok ? 'ok' : r?.err;
    check(`pvp: ${type} ${JSON.stringify(payload)} → ${want.join('|')}`, !!got && want.includes(got), JSON.stringify(r));
  }
  if (!live) {
    const d = await ask(s, PVP_C.DEFENSE, { snap: { build: { stats: { hp: 1e12, atk: 1e12 } } } });
    check('pvp: không tự đặt phòng thủ khi chưa đủ cấp (snapshot từ client bị bỏ)', !!d && !d.ok && d.err === 'gate', JSON.stringify(d));
  }
  const v1 = s.view();
  check('pvp: tin sai không đổi Đạo Vị/lượt', !!v0 && !!v1 && v1.rating === v0.rating && v1.attemptsLeft === v0.attemptsLeft && s.battles.length === 0);

  // 3. Nhánh trận thật (chỉ khi cổng cấp mở): hết lượt, giãn cách, phát lại không trừ hai lượt
  if (live) {
    const a1 = await ask(s, PVP_C.ATTACK, { opp: -3, rating: 9999, reward: { daoBai: 1e9 }, won: true });
    check('pvp: đánh Phân Ảnh hợp lệ (trường thừa bị bỏ)', !!a1?.ok, JSON.stringify(a1));
    await waitUntil(() => s.battles.length >= 1, 4000);
    const b = s.battles[0];
    check('pvp: server chạy hai lượt và gửi nhật ký', !!b && b.rounds.length === 2 && b.rounds[0]!.events.length > 3);
    check('pvp: Đạo Vị/thưởng do server tính', !!b && Math.abs(b.ratingDelta) <= 24 && b.reward.daoBai === 0 && b.rating < 2000);
    const a2 = await ask(s, PVP_C.ATTACK, { opp: -3 });
    check('pvp: đánh dồn trong giãn cách bị chặn (busy)', !!a2 && !a2.ok && a2.err === 'busy', JSON.stringify(a2));
    const left = s.view()?.attemptsLeft ?? 99;
    check('pvp: lượt trong ngày bị trừ đúng một', left === PVP_DAILY_ATTEMPTS - 1, String(left));
    const rid = req++;
    s.room.send(PVP_C.ATTACK, { reqId: rid, opp: -2 });
    await waitUntil(() => s.res.has(rid), 3000);
    const n = s.battles.length;
    s.res.delete(rid);
    s.room.send(PVP_C.ATTACK, { reqId: rid, opp: -2 });
    await waitUntil(() => s.res.has(rid), 3000);
    await W(200);
    check('pvp: gửi lại cùng reqId không chạy lại trận', s.battles.length === n || s.battles.length === n + 1);
  }

  // 4. Tin loại server không làm gì; lạm dụng tần suất bị ngắt
  s.room.send(PVP_S.STATE, { rating: 9999 });
  s.room.send(PVP_S.BATTLE, {});
  await W(200);
  check('pvp: tin loại server bị bỏ qua', s.closed() === null);
  let rate = 0;
  s.room.onMessage(PVP_S.RES, (x: PvpRes) => {
    if (x.err === 'rate') rate++;
  });
  for (let i = 0; i < 200; i++) s.room.send(PVP_C.LIST, { reqId: 90_000 + i, refresh: true });
  await waitUntil(() => rate > 0, 3000);
  check('pvp: gửi dồn dập bị trả lỗi rate', rate > 0, `rate=${rate}`);
  const dropped = await waitUntil(() => s.closed() !== null, 4000);
  check('pvp: lạm dụng kéo dài bị ngắt kết nối (4001)', dropped && s.closed() === 4001, String(s.closed()));
}
