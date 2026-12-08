// Giao diện lưu trạng thái idle. Bản dev/test: `MemoryIdleStore`. Worker DB thay bằng SQLite (một transaction: trạng thái + sổ cái + khóa idempotency).
import type { IdleCharState, IdleHarvestReport } from '@dtl/shared';

export type IdleCommitKind = 'create' | 'join' | 'leave' | 'farm_ctl' | 'farm' | 'boss' | 'tower' | 'model' | 'gm' | 'forge' | 'km' | 'tactics' | 'offline' | 'milestone' | 'scan' | 'auto' | 'seen' | 'quest' | 'alch' | 'comp' | 'shop' | 'action';

export interface IdleCommit {
  charId: number;
  kind: IdleCommitKind;
  /** `seq` kỳ vọng của trạng thái đang lưu (-1 = chưa có, tạo mới). Lệch thì store từ chối: không áp hai lần, không ghi đè phiên khác. */
  expectSeq: number;
  /** Trạng thái mới (`seq` = expectSeq + 1, hoặc 0 khi tạo). */
  state: IdleCharState;
  /** Trạng thái ngay trước commit (null khi tạo): store quan hệ dùng để suy ra delta. */
  prev: IdleCharState | null;
  /** Thay đổi tiền/vật phẩm để ghi sổ cái (kiểu `tuVi`, `linhThach`, `ore:kt_x`, `shard:dp_x`, `forge`, …). Rỗng với kind không đổi kinh tế. */
  delta: Record<string, number>;
  /** Khóa idempotency: `<kind>:<charId>:<seq mới>` (trận chơi tay: `action:<charId>:<token>`). */
  key: string;
}

export interface IdleStore {
  load(charId: number): IdleCharState | null;
  /** Trạng thái khởi tạo cho nhân vật chưa có trạng thái idle (store quan hệ nhận cấp/Tu Vi/Linh Thạch đang có). Không có thì dùng `newCharState`. */
  initial?(charId: number, path: string, now: number): IdleCharState;
  /** Xem báo cáo Thu Hoạch offline chưa xác nhận (không xóa). */
  peekReport?(charId: number): IdleHarvestReport | null;
  /** Xác nhận đã nhận báo cáo: xóa. */
  ackReport?(charId: number): void;
  /** Áp commit nguyên tử. Trả false nếu `expectSeq` lệch hoặc khóa đã dùng. */
  commit(c: IdleCommit): boolean;
}

export class MemoryIdleStore implements IdleStore {
  readonly states = new Map<number, IdleCharState>();
  readonly ledger: IdleCommit[] = [];
  private keys = new Set<string>();

  load(charId: number): IdleCharState | null {
    const s = this.states.get(charId);
    return s ? structuredClone(s) : null;
  }

  commit(c: IdleCommit): boolean {
    const cur = this.states.get(c.charId);
    const have = cur ? cur.seq : -1;
    if (have !== c.expectSeq || this.keys.has(c.key)) return false;
    if (c.state.seq !== (c.expectSeq < 0 ? 0 : c.expectSeq + 1)) return false;
    this.keys.add(c.key);
    this.states.set(c.charId, structuredClone(c.state));
    this.ledger.push({ ...c, state: structuredClone(c.state) });
    return true;
  }
}
