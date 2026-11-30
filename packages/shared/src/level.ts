// Kiểu và hằng số địa hình dùng chung (client + server). Bản đồ Vân Lam đã gỡ ở X5b. Đơn vị: mét. x về phía đông, z về phía nam.


export const WORLD_SIZE = 4096;
export const WORLD_MARGIN = 24;
export const TERRAIN_SEED = 20261112;

export interface Feature {
  x: number;
  z: number;
  /** Độ cao mục tiêu của vùng phẳng. */
  y: number;
  /** Trong bán kính này địa hình phẳng hẳn. */
  flatR: number;
  /** Ngoài bán kính này địa hình tự nhiên. */
  outerR: number;
}

export const WATER_Y = 30;
/** Người và quái lội nước sâu tối đa chừng này. */
export const WADE_DEPTH = 1.3;
export interface CircleCollider {
  x: number;
  z: number;
  r: number;
}

export function dist2(ax: number, az: number, bx: number, bz: number): number {
  const dx = ax - bx;
  const dz = az - bz;
  return dx * dx + dz * dz;
}

// ---- Địa hình dữ liệu hóa (E1-A): mỗi level một TerrainDef; `terrainOf(levelId)` ở terrain.ts dựng hàm từ đây ----

/** Biome tính theo trọng số khu (xem `TerrainDef.biomes`). */
export type Biome = 'sect' | 'valley' | 'forest' | 'lake' | 'wild' | 'dungeon';

/** Khu đặt vào địa hình: vùng phẳng + chuyển tiếp mượt. Áp theo thứ tự khai báo. */
export interface TerrainFeature extends Feature {
  id: string;
  /** Giữ hình tròn (không méo bằng nhiễu): kiến trúc/đấu trường dựng theo bán kính. */
  round?: boolean;
  /** Hệ số nhiễu chi tiết cộng vào độ cao mục tiêu (m). */
  detail?: number;
  /** Cộng thêm sống núi nhỏ (vách đá). */
  ridge?: { amp: number; freq: number; oct: number; seedOff: number };
  /**
   * Nhấp nhô mặt khu tròn (E3-I, đảo nổi): biên độ `amp` (m), tần số `freq` (1/m), `crease` = nếp gấp (gò đá nhọn thay vì đồi tròn). Về 0 ở rìa
   * (6–46 m trong mép) nên đầu cầu, thang và vách vẫn ở đúng `y`.
   */
  relief?: { amp: number; freq: number; crease?: boolean };
  /** Khu là hồ: bãi ven hồ, đảo giữa hồ, kẹp rìa lòng hồ. Cần `water`. */
  lake?: { islandR: number; islandTop: number; shelfR: number; shelfOut: number; shelfY: number; waterR: number };
}

export interface NaturalDef {
  /** Tần số nhiễu nền (1/m). */
  freq: number;
  baseOct: number;
  ridgeOct: number;
  /** Độ cao nền, biên độ nhiễu nền, biên độ sống núi. */
  level: number;
  baseAmp: number;
  ridgeAmp: number;
  /** Mặt nạ vùng núi: tần số, số tầng, ngưỡng dưới/trên. */
  maskFreq: number;
  maskOct: number;
  maskLo: number;
  maskHi: number;
  /** Ngọn núi lớn dưới chân tâm khu (nếu có): cộng `amp` khi gần, hết ở `r0`, đầy ở `r1`. */
  hill?: { x: number; z: number; amp: number; r0: number; r1: number };
  /** Dãy núi quanh rìa thế giới. */
  edge?: { amp: number; r0: number; r1: number };
}

export interface IslandDef {
  x: number;
  z: number;
  /** Mặt đảo phẳng trong bán kính này. */
  r: number;
  /** Chuyển tiếp ra ngoài thêm chừng này (m). */
  edge: number;
  y: number;
}

/** Cầu xích nối hai điểm trên đảo (E3-N): dải đi được, độ cao nội suy giữa hai đầu, võng nhẹ ở giữa. */
export interface BridgeDef {
  id: string;
  ax: number;
  az: number;
  ay: number;
  bx: number;
  bz: number;
  by: number;
  /** Nửa bề rộng mặt cầu (m). */
  halfW: number;
  /** Độ võng giữa nhịp (m). */
  sag: number;
  /** Client dựng cầu riêng (MAP-2 Đoạn Mạch: cầu treo ở `game/world/doanMachArt.ts`): `SkyIslands` không dựng cầu xích cho cầu này. */
  own?: boolean;
}

export interface TerrainDef {
  id: string;
  seed: number;
  /** Cạnh thế giới (m) và lề không đi vào. */
  size: number;
  margin: number;
  natural: NaturalDef;
  features: TerrainFeature[];
  /** Đảo nổi: có thì nền tự nhiên bị thay bằng `voidFloor`, chỉ còn đảo và các khu. */
  islands?: IslandDef[];
  /** Độ cao khoảng trống giữa các đảo (m): sàn mây đi bộ được, rơi xuống đây không chết. */
  voidFloor?: number;
  /** Cầu xích nối các đảo (E3-N). */
  bridges?: BridgeDef[];
  /** Hồ gương nông trên đảo (E3-I): lòng chảo lõm `depth` m, đi bộ được (không phải `water`), client vẽ mặt nước phẳng. */
  ponds?: { x: number; z: number; r: number; depth: number }[];
  /** Đảo giả (E3-N): chỉ để vẽ, KHÔNG vào `heightAt` (bước lên là rơi xuống sàn mây); thần thức làm chúng mờ đi. */
  fakeIslands?: IslandDef[];
  /** Mặt nước, độ lội tối đa, đĩa nước của hồ. */
  water?: { y: number; wade: number; lake?: { x: number; z: number; r: number } };
  /**
   * Hẻm núi (DV-3K, phó bản Xích Tẫn Khích): sàn phẳng hình chữ nhật bo tròn nửa rộng `halfW` (x) × nửa dài `halfL` (z) quanh (`cx`, `cz`), vách dựng lên `wallH` m
   * trong `rise` m (dốc hơn `MAX_SLOPE_UP` nên chặn leo, xem `blockRise`), mép vách uốn lượn `wobble` m, gân đá `rib` m; ngoài vách là cao nguyên phẳng ở `wallH`.
   * Cộng vào độ cao nền (`natural.level` là cao độ sàn).
   */
  canyon?: { cx: number; cz: number; halfW: number; halfL: number; wallH: number; rise: number; wobble: number; rib: number };
  /** Ranh vùng chơi: ô vuông bo tròn quanh tâm, vách dựng lên sau `half - 10`. */
  play?: {
    cx: number;
    cz: number;
    half: number;
    wallH: number;
    /**
     * Vách gồ ghề có bậc (TN-3, Vấn Đỉnh): chân vách lùi ra thêm tới `amp` m theo nhiễu tần số `freq` (không bao giờ lấn vào vùng chơi),
     * dốc kéo dài `ramp` m thay vì 60 m và chia `steps` bậc thang (gờ nhô). Thiếu = vách phẳng như các level cũ.
     */
    rough?: { amp: number; freq: number; ramp: number; steps: number };
  };
  /**
   * Cao độ lớp biển mây thấp nhất (m) của level (TN-7, Thiên Lộ Giới); hai lớp trên cao hơn 12 và 25 m. Thiếu = 96 (Vân Lam, biển mây dưới núi).
   * Đặt thấp hơn mặt cao nguyên thì mây chỉ dày ở nơi đất thấp hơn lớp mây (rìa vách), mặt cao nguyên không bị mây phủ.
   */
  seaY?: number;
  /** Biome theo khu, ưu tiên từ trên xuống; mặc định 'wild'. */
  biomes?: { feature: string; biome: Biome; min: number }[];
  /** Va chạm tĩnh hình tròn của level. */
  colliders: CircleCollider[];
}
