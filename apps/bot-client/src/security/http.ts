// Bài kiểm tra bảo mật: Request HTTP xấu, matchmake không đăng nhập, ngoại hình lúc tạo nhân vật (R-7, tách từ security-check.ts).
import { Client, type Room } from 'colyseus.js';
import { ROOM_IDLE_STAGE } from '@dtl/shared';
import { HTTP, WS, W, check, healthProbe, tag } from './lib';

export async function runHttp(): Promise<void> {
  // 1. Request HTTP xấu không được làm sập server (và không được làm nó khởi động lại: uptime không tụt).
  const h0 = await healthProbe();
  for (const path of ['//', '/%', '/..%2f..%2fpackage.json', '/%E0%A4%A']) {
    try {
      await fetch(HTTP + path);
    } catch {
      /* lỗi phía client cũng được, miễn server còn sống */
    }
  }
  await W(300);
  const h1 = await healthProbe();
  const restarted = h0.uptimeS !== undefined && h1.uptimeS !== undefined && h1.uptimeS < h0.uptimeS;
  check('request HTTP xấu không làm sập server', h1.ok && !restarted, `/health: ${h1.why}${restarted ? `; server khởi động lại (uptime ${h0.uptimeS}s → ${h1.uptimeS}s)` : ''}`);

  // Q5: /health qua reverse proxy (có X-Forwarded-For) chỉ trả {ok:true}, không lộ số người/tick/RSS.
  const pub = (await (await fetch(HTTP + '/health', { headers: { 'x-forwarded-for': '203.0.113.9' } })).json()) as Record<string, unknown>;
  check('/health công khai chỉ trả ok', pub.ok === true && Object.keys(pub).length === 1, JSON.stringify(pub).slice(0, 80));

  // 4. Matchmake không có thông tin đăng nhập bị từ chối và không dựng room.
  const before = ((await (await fetch(HTTP + '/health')).json()) as { online: number }).online;
  const r1 = await fetch(HTTP + '/matchmake/joinOrCreate/idle_stage', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: '{}',
  });
  const j1 = (await r1.json()) as { error?: string; code?: number };
  check('matchmake không đăng nhập bị từ chối', !!j1.error || !!j1.code, JSON.stringify(j1).slice(0, 80));

  // 3. Client không tự create được kênh mới.
  const r2 = await fetch(HTTP + '/matchmake/create/world', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ dev: 'kiemthu' }),
  });
  const j2 = (await r2.json()) as { error?: string; code?: number };
  check('client không tự tạo được kênh', !!j2.error || !!j2.code, JSON.stringify(j2).slice(0, 80));
  const after = ((await (await fetch(HTTP + '/health')).json()) as { online: number }).online;
  check('không có người/room mới bị dựng', after <= before, `${before} → ${after}`);

  // Ngoại hình lúc tạo nhân vật: giới tính không tồn tại ('x'; nữ 'f' đã mở nên là ca dương tính bên dưới), màu tự do, dữ liệu sai kiểu/quá lớn → server dùng mặc định, không lỗi.
  const bad: [string, unknown][] = [
    ['ap' + tag + 'a', { g: 'x' }],
    ['ap' + tag + 'b', { g: 'm', dye: '#ff00ff' }],
    ['ap' + tag + 'c', { g: 'm', dye: 'x'.repeat(100000) }],
    ['ap' + tag + 'd', ['m', 'f']],
  ];
  for (const [name, ap] of bad) {
    const c = new Client(WS);
    let r: Room;
    try {
      r = await c.joinOrCreate(ROOM_IDLE_STAGE, { dev: name, ap });
    } catch (e) {
      // Body quá lớn bị chặn trước khi tới onAuth (giới hạn kích thước /matchmake) cũng là đạt.
      const code = (e as { code?: number }).code;
      check(`ngoại hình không hợp lệ bị từ chối (${JSON.stringify(ap).slice(0, 30)})`, code === 413, `mã ${code}`);
      continue;
    }
    r.onMessage('*', () => {});
    await W(400);
    const me = (r.state as unknown as { players: Map<string, { g: string }> }).players.get(r.sessionId);
    check(`ngoại hình không hợp lệ thì về mặc định (${JSON.stringify(ap).slice(0, 30)})`, me?.g === 'm', String(me?.g));
    await r.leave(true);
  }
  // Ca dương tính: nữ tu hợp lệ được nhận lúc tạo nhân vật mới.
  {
    const c = new Client(WS);
    const r = await c.joinOrCreate(ROOM_IDLE_STAGE, { dev: 'ap' + tag + 'f', ap: { g: 'f' } });
    r.onMessage('*', () => {});
    await W(400);
    const me = (r.state as unknown as { players: Map<string, { g: string }> }).players.get(r.sessionId);
    check('giới tính nữ hợp lệ được nhận lúc tạo nhân vật', me?.g === 'f', String(me?.g));
    await r.leave(true);
  }
  // Chỉ nhận lúc tạo: vào lại nhân vật cũ với lựa chọn khác không đổi được giới tính.
  {
    const c = new Client(WS);
    const r = await c.joinOrCreate(ROOM_IDLE_STAGE, { dev: 'ap' + tag + 'a', ap: { g: 'f' } });
    r.onMessage('*', () => {});
    await W(400);
    const me = (r.state as unknown as { players: Map<string, { g: string }> }).players.get(r.sessionId);
    check('ngoại hình chỉ nhận lúc tạo nhân vật', me?.g === 'm', String(me?.g));
    await r.leave(true);
  }
}
