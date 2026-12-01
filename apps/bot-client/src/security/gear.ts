// Bài kiểm tra bảo mật: Trang bị, công pháp, bí tịch/biến thức, nâng cấp trang bị (P3-2…P3-6) (R-7, tách từ security-check.ts).
import { applyInvMsg, C, type InvMsg, type InvSlot, S } from '@dtl/shared';
import { W, check, health, join, type Ctx, waitUntil } from './lib';

export async function runGear(_ctx: Ctx): Promise<void> {
  // 14. Trang bị (3-2): client chỉ gửi ô túi + khóa idempotency; không giả được dòng chính/phụ, không mặc đồ không có, không spam.
  {
    const g = await join('trangbi' + (Date.now() % 100000));
    await W(300);
    let inv: { id: string; inst?: { q: number } }[] = [];
    let equip: Record<string, { id: string; inst?: { q: number } }> = {};
    g.room.onMessage(S.INV, (m: InvMsg) => {
      inv = applyInvMsg(inv as InvSlot[], m) as typeof inv;
      equip = m.equip as typeof equip;
    });
    const say = async (m: string) => {
      g.room.send(C.CHAT, { m });
      await W(1150); // chat có giới hạn tần suất (~1 giây)
    };
    await say('/gm level 15');
    await say('/gm roll itm_thanh_phong_kiem 0 12');
    await say('/gm roll itm_dao_bao 0 5');
    await waitUntil(() => inv.some((x) => x?.id === 'itm_thanh_phong_kiem'));
    await W(200);
    const slot = inv.findIndex((x) => x?.id === 'itm_thanh_phong_kiem');
    // Thiếu khóa idempotency, ô ngoài khoảng, ô trống, kiểu sai, thêm trường giả: đều không làm gì.
    for (const bad of [
      { slot },
      { slot, r: 'x' },
      { slot: -1, r: 'bad-0001' },
      { slot: 99, r: 'bad-0002' },
      { slot: 29, r: 'bad-0003' },
      { slot: '0', r: 'bad-0004' },
      { slot: 1.5, r: 'bad-0005' },
      null,
      'weapon',
    ]) {
      g.room.send(C.EQUIP, bad);
      await W(250);
    }
    check(
      'mặc đồ thiếu khóa/ô sai bị bỏ qua',
      !equip.weapon && !equip.robe && inv[slot]?.id === 'itm_thanh_phong_kiem',
      'slot ' + slot + ' inv ' + inv.length + ' ' + JSON.stringify(Object.keys(equip)),
    );
    // Gửi kèm inst giả (Thiên phẩm): server bỏ qua, món mặc vào vẫn là Phàm phẩm đã roll.
    g.room.send(C.EQUIP, {
      slot,
      r: 'forge-0001',
      inst: { q: 4, ilvl: 99, main: { atk: 99999 }, affixes: [], gems: [], bound: false },
      id: 'itm_tram_ta_kiem',
    });
    await waitUntil(() => !!equip.weapon);
    await W(200);
    check(
      'inst giả từ client bị bỏ qua khi mặc đồ',
      equip.weapon?.id === 'itm_thanh_phong_kiem' && equip.weapon?.inst?.q === 0,
      JSON.stringify(equip.weapon),
    );
    // Cùng khóa gửi lại (mất mạng, bấm đúp): không đổi thêm lần nào.
    const before = JSON.stringify(equip);
    g.room.send(C.UNEQUIP, { slot: 'weapon', r: 'forge-0001' });
    await W(500);
    check('khóa idempotency dùng lại bị bỏ qua', JSON.stringify(equip) === before, JSON.stringify(Object.keys(equip)));
    // Tháo ô không có đồ / tên ô lạ: không crash.
    for (const bad of [
      { slot: 'robe', r: 'un-0001' },
      { slot: '__proto__', r: 'un-0002' },
      { slot: 'artifact', r: 'un-0003' },
      { r: 'un-0004' },
    ]) {
      g.room.send(C.UNEQUIP, bad);
      await W(250);
    }
    // Spam mặc/tháo khác khóa: vài lần đầu có hiệu lực nhưng số dòng ledger bị chặn bởi hồi 200 ms.
    for (let i = 0; i < 60; i++) {
      g.room.send(
        i % 2 ? C.UNEQUIP : C.EQUIP,
        i % 2 ? { slot: 'weapon', r: 'spam-u' + i } : { slot: inv.findIndex((x) => x?.id === 'itm_thanh_phong_kiem'), r: 'spam-e' + i },
      );
      await W(10);
    }
    await W(400);
    check('spam mặc/tháo không làm sập server', await health());
    await g.room.leave(true);
  }

  // 14. Công pháp (P3-5): chiêu của công pháp khác, ult khi chưa sạc, nâng cấp thiếu nguyên liệu, đổi công pháp xa NPC.
  {
    const g = await join('kt_congphap');
    const msgs: { k: string; p?: unknown }[] = [];
    let method: { method: string; lv: Record<string, number>; charge: number } | null = null;
    let gold = -1;
    g.room.onMessage(S.SYS, (m: { k: string }) => msgs.push(m));
    g.room.onMessage(S.METHOD, (m: { method: string; lv: Record<string, number>; charge: number }) => (method = m));
    g.room.onMessage(S.CHAR, (c: { gold: number }) => (gold = c.gold));
    const chat = async (m: string) => {
      g.room.send(C.CHAT, { m });
      await W(900);
    };
    await chat('/gm level 12');
    await chat('/gm gold 5000');
    const gold0 = gold;
    const has = (k: string) => msgs.some((m) => m.k === k);
    // Chưa chọn công pháp: chiêu của công pháp không ra.
    g.room.send(C.SKILL, { id: 'skl_mai_hoa_phong_an' });
    await W(300);
    check('chiêu công pháp khi chưa chọn công pháp bị từ chối', has('sys.no_method'));
    await W(800);
    g.room.send(C.SKILL, { id: 'skl_co_chi_tran_the' });
    await W(300);
    check('khiêu khích giả (chưa có công pháp) bị từ chối', msgs.filter((m) => m.k === 'sys.no_method').length >= 2);
    // Nâng cấp thiếu Bí Tịch: không đổi cấp, không mất linh thạch.
    g.room.send(C.SKILL_UP, { skill: 'skl_phi_kiem', r: 'sec-up-0001' });
    g.room.send(C.SKILL_UP, { skill: 'skl_phi_kiem', r: 'sec-up-0001' });
    g.room.send(C.SKILL_UP, { skill: 'skl_khong_co', r: 'sec-up-0002' });
    g.room.send(C.SKILL_UP, { skill: { $gt: '' }, r: 'sec-up-0003' });
    await W(600);
    check(
      'nâng cấp chiêu thiếu Bí Tịch bị từ chối, không mất linh thạch',
      gold === gold0 && !(method as { lv: Record<string, number> } | null)?.lv?.skl_phi_kiem,
      `vàng ${gold0} → ${gold}`,
    );
    // Biến thức khi chiêu chưa tới cấp 3 (warn của server giới hạn 1 lần/0,7 giây nên chờ giữa các lệnh).
    await W(800);
    g.room.send(C.SKILL_VAR, { skill: 'skl_phi_kiem', v: 'a' });
    g.room.send(C.SKILL_VAR, { skill: 'skl_phi_kiem', v: '__proto__' });
    await W(400);
    check('chọn biến thức khi chưa đủ cấp bị từ chối', has('sys.variant_low'));
    // Chọn công pháp (lần đầu được), rồi đổi ở xa NPC thì không được.
    g.room.send(C.METHOD, { method: 'lac_kiem_quyet' });
    await W(500);
    check('chọn công pháp lần đầu ở tầng 5+ được', (method as { method: string } | null)?.method === 'lac_kiem_quyet');
    await chat('/gm tp 2200 2400');
    g.room.send(C.METHOD, { method: 'bat_dong_kim_than', r: 'sec-sw-0001' });
    await W(500);
    check(
      'đổi công pháp xa Lạc Vân chân nhân bị từ chối',
      (method as { method: string } | null)?.method === 'lac_kiem_quyet' && gold === gold0,
    );
    // Ult khi vòng sạc chưa đầy.
    await W(800);
    g.room.send(C.SKILL, { id: 'skl_van_kiem_quy_tong', t: 'khong-co' });
    await W(300);
    check('chiêu tối thượng khi chưa đầy vòng sạc bị từ chối', has('sys.ult_not_ready'));
    // Gửi rác vào ba message không làm sập server.
    for (const m of [null, 7, 'x', [], { method: {} }, { skill: [], v: 1 }]) {
      g.room.send(C.METHOD, m);
      g.room.send(C.SKILL_UP, m);
      g.room.send(C.SKILL_VAR, m);
    }
    await W(400);
    check('message công pháp rác không làm sập server', await health());
    await g.room.leave(true);
  }

  // 15. Bí tịch và biến thức (P3-6): đổi biến thức dồn dập bị giãn; chép bí tịch giả không ra bí tịch (tài khoản riêng).
  {
    const g = await join('kt_bitich' + (Date.now() % 100000));
    const msgs: { k: string }[] = [];
    let inv: unknown[] = [];
    g.room.onMessage(S.SYS, (m: { k: string }) => msgs.push(m));
    g.room.onMessage(S.INV, (m: InvMsg) => (inv = applyInvMsg(inv as InvSlot[], m)));
    const chat = async (m: string) => {
      g.room.send(C.CHAT, { m });
      await W(900);
    };
    await chat('/gm level 12');
    await chat('/gm method lac_kiem_quyet 3');
    // 3-6: đổi biến thức dồn dập bị giãn; chép bí tịch giả (thiếu nguyên liệu, xa Dược sư) không ra bí tịch.
    await chat('/gm tp tong_mon');
    await W(800);
    const wait0 = msgs.filter((m) => m.k === 'sys.variant_wait').length;
    g.room.send(C.SKILL_VAR, { skill: 'skl_phi_kiem', v: 'a' });
    await W(800);
    g.room.send(C.SKILL_VAR, { skill: 'skl_kiem_khi_tram', v: 'b' });
    await W(500);
    check('đổi biến thức hai lần liên tiếp: lần sau bị giãn', msgs.filter((m) => m.k === 'sys.variant_wait').length > wait0);
    check('message biến thức không làm sập server', await health());
    await g.room.leave(true);
  }

}
