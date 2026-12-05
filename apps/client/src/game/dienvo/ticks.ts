// Nhiều người nghe trên móc khung `Game.devTick` (một ô, gọi sau `ents.update`, trước camera/vẽ): bầy quái giả (crowd.ts), chế độ Soi
// (viewer.ts) và đồng hồ Thanh thời gian (transport.ts) cùng dùng mà không giành chỗ của nhau. Chỉ phòng tập dev.
import type { Game } from '../engine';

type Tick = (dt: number) => void;
const lists = new WeakMap<Game, Set<Tick>>();

/** Thêm một hàm chạy mỗi khung (dt đã nhân tốc độ/Dừng/Bước của phòng tập); trả hàm gỡ. */
export function addDevTick(eng: Pick<Game, 'devTick'>, f: Tick): () => void {
  const key = eng as Game;
  let set = lists.get(key);
  if (!set) {
    const s = new Set<Tick>();
    set = s;
    lists.set(key, s);
  }
  const s = set;
  s.add(f);
  eng.devTick = (dt) => {
    for (const g of s) g(dt);
  };
  return () => {
    s.delete(f);
    if (!s.size && lists.get(key) === s) eng.devTick = null;
  };
}
