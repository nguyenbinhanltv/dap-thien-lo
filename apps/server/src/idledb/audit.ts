// Đối soát sổ cái (dùng chung cho `pnpm ledger:check` và test): tổng biến động trong ledger phải khớp đúng số dư hiện có.
//   gold  ↔ characters.gold        item  ↔ items (+ trang bị đang mặc)     mat   ↔ materials        shard ↔ blueprints.shards
// `xp` và `noop` chỉ để truy vết, không đối soát. Trả danh sách lỗi (rỗng = khớp).
import type Database from 'better-sqlite3';
import { EQUIP_SLOTS } from '@dtl/shared';

export interface AuditResult {
  problems: string[];
  chars: number;
  rows: number;
  totalGold: number;
}

type Totals = Map<number, Map<string, number>>;

function put(m: Totals, charId: number, ref: string, v: number): void {
  let x = m.get(charId);
  if (!x) m.set(charId, (x = new Map()));
  x.set(ref, (x.get(ref) ?? 0) + v);
}

export function auditLedger(sqlite: Database.Database): AuditResult {
  const problems: string[] = [];
  const chars = sqlite.prepare('SELECT id, name, gold, equip FROM characters').all() as { id: number; name: string; gold: number; equip: string }[];
  const gold = new Map<number, number>();
  const kinds: Record<string, Totals> = { item: new Map(), mat: new Map(), shard: new Map() };
  for (const r of sqlite.prepare('SELECT char_id, kind, ref, SUM(delta) AS total FROM ledger GROUP BY char_id, kind, ref').all() as { char_id: number; kind: string; ref: string; total: number }[]) {
    if (r.kind === 'gold') gold.set(r.char_id, (gold.get(r.char_id) ?? 0) + r.total);
    else if (kinds[r.kind]) put(kinds[r.kind] as Totals, r.char_id, r.ref, r.total);
  }
  const compare = (label: string, name: string, have: Map<string, number>, led: Map<string, number> | undefined): void => {
    for (const id of new Set([...have.keys(), ...(led?.keys() ?? [])])) {
      const a = have.get(id) ?? 0;
      const b = led?.get(id) ?? 0;
      if (a < 0) problems.push(`[số lượng âm] ${name}: ${label} ${id} = ${a}`);
      if (a !== b) problems.push(`[lệch ${label}] ${name}: ${id} đang có ${a}, sổ cái ${b}`);
    }
  };
  for (const c of chars) {
    if ((gold.get(c.id) ?? 0) !== c.gold) problems.push(`[lệch tiền] ${c.name}: số dư ${c.gold}, sổ cái ${gold.get(c.id) ?? 0}`);
    if (c.gold < 0) problems.push(`[tiền âm] ${c.name}: ${c.gold}`);
    const have = new Map<string, number>();
    for (const it of sqlite.prepare('SELECT slot, item_id, qty FROM items WHERE char_id = ?').all(c.id) as { slot: number; item_id: string; qty: number }[]) {
      have.set(it.item_id, (have.get(it.item_id) ?? 0) + it.qty);
      if (it.qty <= 0) problems.push(`[số lượng âm] ${c.name}: ô ${it.slot} ${it.item_id} = ${it.qty}`);
    }
    try {
      const eq = JSON.parse(c.equip) as Record<string, { id: string } | undefined>;
      for (const s of EQUIP_SLOTS) {
        const e = eq[s];
        if (e) have.set(e.id, (have.get(e.id) ?? 0) + 1);
      }
    } catch {
      problems.push(`[trang bị hỏng] ${c.name}`);
    }
    compare('vật phẩm', c.name, have, kinds['item']?.get(c.id));
    const mat = new Map<string, number>();
    for (const r of sqlite.prepare('SELECT mat_id, qty FROM materials WHERE char_id = ?').all(c.id) as { mat_id: string; qty: number }[]) mat.set(r.mat_id, r.qty);
    compare('nguyên liệu', c.name, mat, kinds['mat']?.get(c.id));
    const sh = new Map<string, number>();
    for (const r of sqlite.prepare('SELECT bp_id, shards FROM blueprints WHERE char_id = ?').all(c.id) as { bp_id: string; shards: number }[]) sh.set(r.bp_id, r.shards);
    compare('mảnh Đồ Phổ', c.name, sh, kinds['shard']?.get(c.id));
  }
  const rows = (sqlite.prepare('SELECT COUNT(*) AS n FROM ledger').get() as { n: number }).n;
  return { problems, chars: chars.length, rows, totalGold: chars.reduce((s, c) => s + c.gold, 0) };
}
