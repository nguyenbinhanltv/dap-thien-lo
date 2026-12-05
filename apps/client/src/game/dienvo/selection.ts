// Đối tượng đang chọn trong Diễn Võ Trường: Thư viện đặt, Sân khấu (Soi) và Thanh tra đọc.
export type DvKind = 'scene' | 'skill' | 'char' | 'clip' | 'monster' | 'boss' | 'item';
export interface DvSel {
  kind: DvKind;
  id: string;
  /** Chủ sở hữu: id nhân vật của chiêu/clip. */
  owner?: string;
}
type Fn = (s: DvSel | null) => void;
let cur: DvSel | null = null;
const subs = new Set<Fn>();
export const dvSelection = {
  get: (): DvSel | null => cur,
  set(s: DvSel | null): void {
    cur = s;
    for (const f of subs) f(s);
  },
  on(f: Fn): () => void {
    subs.add(f);
    return () => {
      subs.delete(f);
    };
  },
};
