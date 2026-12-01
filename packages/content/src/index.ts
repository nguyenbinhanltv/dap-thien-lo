import { clampTier, pathOfKey, ROOT_IDS, registerMethodVoices, pickedBranch, skillGate, isEquipSlot, registerTerrain, registerCollision, terrainOf, SANDBOX_LEVEL, dienVoV2Shapes, resolveSkill, type BranchPicks, type JointDef, type MarkDef, type PathBasic, type LabScene, type PathDef, type ResolvedSkill, type TerrainDef } from '@dtl/shared';
import type { ArtifactDef, PillQualityCfg, AppearanceData, MethodDef, SkillVariant, ItemDef, ForgeRecipe, ItemSysData, SetDef, QualityDef, SlotDef, LevelAssets, LevelDef, MonsterDef, PoseDef, RealmDef, OriginDef, RootDef, RecipeDef, SkillDef } from '@dtl/shared';
import './colliders'; // COL-1: đăng ký va chạm 3D theo level khi nạp content (client và server cùng dữ liệu)
export { COLLIDER_LIB, INST_BY_LEVEL, propShapesOf } from './colliders';
import itemsJson from '../data/items.json';
import monstersJson from '../data/monsters.json';
import skillsJson from '../data/skills.json';
import methodsJson from '../data/methods.json';
import marksJson from '../data/marks.json';
import jointsJson from '../data/joints.json';
import pathsJson from '../data/paths.json';
import labScenesJson from '../data/lab/scenes.json';
import recipesJson from '../data/recipes.json';
import artifactsJson from '../data/artifacts.json';
import alchemyJson from '../data/alchemy.json';
import realmsJson from '../data/realms.json';
import originsJson from '../data/origins.json';
import sandboxTerrainJson from '../data/levels/sandbox.terrain.json';
import dienVoV2Json from '../data/levels/dien_vo_v2.json';
import dienVoV2AssetsJson from '../data/levels/dien_vo_v2.assets.json';
import glossaryJson from '../data/glossary.json';
import viJson from '../data/i18n/vi.json';
import viUiJson from '../data/i18n/vi.ui.json';
import poseKiemThuJson from '../data/poses/kiem_thu.json';
import poseChemNgangJson from '../data/poses/chem_ngang.json';
import posePhiKiemJson from '../data/poses/phi_kiem.json';
import poseKiemKhiTramJson from '../data/poses/kiem_khi_tram.json';
// Thân Pháp T4 (pilot TP-1, sinh bằng tools/poses/thanphap.mjs): chỉ được chọn khi bật `?thanphap=1`.
import poseKiemKhiTramTpJson from '../data/poses/kiem_khi_tram_tp.json';
import posePhiKiemTpJson from '../data/poses/phi_kiem_tp.json';
import poseThienKiemVuTpJson from '../data/poses/thien_kiem_vu_tp.json';
import posePhiKiem2TpJson from '../data/poses/phi_kiem_2_tp.json';
import posePhiKiem3TpJson from '../data/poses/phi_kiem_3_tp.json';
import poseTheIdleNenQuyenJson from '../data/poses/the_idle_nen_quyen.json';
import poseTheIdleVanVaiJson from '../data/poses/the_idle_van_vai.json';
import poseKiemIdleXoayJson from '../data/poses/kiem_idle_xoay.json';
import poseKiemIdleChapTayJson from '../data/poses/kiem_idle_chap_tay.json';
import poseHoTheJson from '../data/poses/ho_the.json';
import poseThienKiemVuJson from '../data/poses/thien_kiem_vu.json';
import poseHoiNguyenJson from '../data/poses/hoi_nguyen.json';
import poseLoiDinhJson from '../data/poses/loi_dinh.json';
import poseNguKiemJson from '../data/poses/ngu_kiem.json';
import poseNguKhongJson from '../data/poses/ngu_khong.json';
import poseNiemChuJson from '../data/poses/niem_chu.json';
import poseTamThienJson from '../data/poses/tam_thien.json';
import poseRutKiemJson from '../data/poses/rut_kiem.json';
import poseTraKiemJson from '../data/poses/tra_kiem.json';
import poseKiemAnhJson from '../data/poses/kiem_anh.json';
import poseVanKiemJson from '../data/poses/van_kiem.json';
import poseXuanPhongJson from '../data/poses/xuan_phong.json';
import posePhiKiem2Json from '../data/poses/phi_kiem_2.json';
import posePhiKiem3Json from '../data/poses/phi_kiem_3.json';
import poseHoanhKiemJson from '../data/poses/hoanh_kiem.json';
import poseThuanDiTramJson from '../data/poses/thuan_di_tram.json';
import poseThienKiemHoaHinhJson from '../data/poses/thien_kiem_hoa_hinh.json';
import poseKiemVuJson from '../data/poses/kiem_vu.json';
import poseKiemDanJson from '../data/poses/kiem_dan.json';
import posePhanAnhKiemAnhJson from '../data/poses/phan_anh_kiem_anh.json';
import poseKtIdleJson from '../data/poses/kt_idle.json';
import poseKtRunJson from '../data/poses/kt_run.json';
import poseKtAtk1Json from '../data/poses/kt_atk1.json';
import poseKtCastPhiKiemJson from '../data/poses/kt_cast_phi_kiem.json';
import poseKtUltJson from '../data/poses/kt_ult.json';
import poseKtMeditateJson from '../data/poses/kt_meditate.json';
import poseKtAtk2Json from '../data/poses/kt_atk2.json';
import poseKtAtk3Json from '../data/poses/kt_atk3.json';
import poseKtDodgeJson from '../data/poses/kt_dodge.json';
import poseKtHitLJson from '../data/poses/kt_hit_l.json';
import poseKtHitHJson from '../data/poses/kt_hit_h.json';
import poseKtDeathJson from '../data/poses/kt_death.json';
import poseKtWinJson from '../data/poses/kt_win.json';
import poseKtCastKiemKhiJson from '../data/poses/kt_cast_kiem_khi.json';
import poseKtCastAoeJson from '../data/poses/kt_cast_aoe.json';
import poseKtBuffHoTheJson from '../data/poses/kt_buff_ho_the.json';
import poseKtHealJson from '../data/poses/kt_heal.json';
import poseKtCastLoiJson from '../data/poses/kt_cast_loi.json';
import poseKtNguTranJson from '../data/poses/kt_ngu_tran.json';
import poseKtNghichPhongJson from '../data/poses/kt_nghich_phong.json';
import poseKtKiemAnhBoJson from '../data/poses/kt_kiem_anh_bo.json';
import poseKtBreakthroughJson from '../data/poses/kt_breakthrough.json';
import poseKtIdleRareJson from '../data/poses/kt_idle_rare.json';
import poseKtIdleRare2Json from '../data/poses/kt_idle_rare2.json';
import poseKtTruyHonJson from '../data/poses/kt_truy_hon.json';
import poseKtPhanAnhJson from '../data/poses/kt_phan_anh.json';
import poseKtIdleCombatJson from '../data/poses/kt_idle_combat.json';
import poseKtEnterJson from '../data/poses/kt_enter.json';
import poseKtStunJson from '../data/poses/kt_stun.json';
import poseKtKnockJson from '../data/poses/kt_knock.json';
import poseKtGetupJson from '../data/poses/kt_getup.json';
import poseKtUlt2Json from '../data/poses/kt_ult2.json';
import poseKtBanMenhJson from '../data/poses/kt_ban_menh.json';
import appearanceJson from '../data/appearance.json';
import equipSlotsJson from '../data/equipment/slots.json';
import equipQualitiesJson from '../data/equipment/qualities.json';
import equipTemplatesJson from '../data/equipment/templates.json';
import equipAffixesJson from '../data/equipment/affixes.json';
import equipSetsJson from '../data/equipment/sets.json';
import equipSetItemsJson from '../data/equipment/setItems.json';
import forgeJson from '../data/equipment/forge.json';

/** Mẫu trang bị chỉ để rơi (chưa có icon trong atlas, dùng iconFallback) nằm ở data/equipment/templates.json. */
export const ITEMS = [
  ...(itemsJson as ItemDef[]),
  ...(equipTemplatesJson as ItemDef[]),
  ...(equipSetItemsJson as ItemDef[]),
  ...(methodsJson.items as ItemDef[]),
  ...(artifactsJson.items as ItemDef[]),
  ...(alchemyJson.items as ItemDef[]),
];
export const MONSTERS = monstersJson as unknown as MonsterDef[];
/** 6 chiêu chung (ô 1–6 trên thanh chiêu). Chiêu công pháp nằm riêng ở `METHOD_SKILLS`. */
export const SKILLS = skillsJson as SkillDef[];
/** Công pháp chủ tu và chiêu của chúng (Phase 3-5, data/methods.json). */
export const METHODS = methodsJson.methods as MethodDef[];
export const METHOD_SKILLS = methodsJson.skills as SkillDef[];
/** Ấn trên mục tiêu (VS-2c, data/marks.json): id → định nghĩa. */
export const MARKS = marksJson as MarkDef[];
export const MARK: ReadonlyMap<string, MarkDef> = new Map(MARKS.map((m) => [m.id, m]));
/** Hướng tu (VS-3, data/paths.json): gom hào quang, tranh đạo, bộ động tác, bảng màu, tiếng đòn của một lối tu. */
export const PATHS = pathsJson as PathDef[];
/** Cảnh mẫu của Diễn Võ Trường (phòng tập GM). */
export const LAB_SCENES = labScenesJson as LabScene[];
export const PATH: ReadonlyMap<string, PathDef> = new Map(PATHS.map((p) => [p.id, p]));
/** Hướng tu của một khóa (id công pháp, id hướng, hoặc bí danh cũ); không ra thì undefined. */
export function pathOf(key: string | undefined): PathDef | undefined {
  return pathOfKey(PATHS, key);
}
/** Đòn thường riêng của hướng tu đang dùng `method`, CHỈ cho chuỗi đòn thường (chiêu có `combo`); không có thì undefined. */
export function pathBasicOf(skill: { combo?: unknown }, method: string | undefined): PathBasic | undefined {
  return skill.combo ? pathOf(method)?.basic : undefined;
}
/** Tầm (m) của `skill` với người tu `method`: chuỗi đòn thường của hướng cận chiến dùng tầm của hướng, còn lại là tầm của chiêu. */
export function skillRangeFor(skill: { range: number; combo?: unknown }, method: string | undefined): number {
  return pathBasicOf(skill, method)?.range ?? skill.range;
}
// Bộ động tác K-5 theo công pháp: shared giữ bảng, content nạp từ hướng tu.
registerMethodVoices(Object.fromEntries(PATHS.flatMap((p) => p.methods.map((m) => [m, p.voice] as const))));
/** Hợp kích tổ đội (VS-2f, data/joints.json). */
export const JOINTS = jointsJson as JointDef[];
/** id chiêu → biến thức A/B (cả chiêu chung lẫn chiêu công pháp). */
export const VARIANTS = methodsJson.variants as unknown as Record<string, { a: SkillVariant; b: SkillVariant }>;
export const RECIPES = [...(recipesJson as RecipeDef[]), ...(alchemyJson.recipes as RecipeDef[])];
/** Pháp bảo phụ (P3-8): id vật phẩm → định nghĩa. */
export const ARTIFACTS = artifactsJson.artifacts as ArtifactDef[];
/** Phẩm chất đan (P3-8): xác suất theo công pháp và hệ số hiệu lực. */
export const PILL_QUALITY = alchemyJson.quality as PillQualityCfg;
export const REALMS = realmsJson as RealmDef[];
export const LEVELS: Record<string, LevelDef> = {
  dien_vo_v2: dienVoV2Json as LevelDef,
};
// Địa hình dữ liệu hóa của bản đồ mở rộng (E2-A): đăng ký khi nạp @dtl/content để server, client và công cụ cùng thấy `terrainOf('doan_mach')`.
registerTerrain(sandboxTerrainJson as unknown as TerrainDef); // Địa hình Đài Thí Luyện / Diễn Võ (chép từ Cửu Kiều cũ, X2)
// Sandbox v2: dốc/bậc/tường dựng thành hình va chạm trên mặt đất của level (cùng dữ liệu cho client và server).
registerCollision(SANDBOX_LEVEL, dienVoV2Shapes(terrainOf(SANDBOX_LEVEL).groundAt));
/** Asset client theo level (`levels/<id>.assets.json`, E1-D). */
export const LEVEL_ASSETS: Record<string, LevelAssets> = {
  dien_vo_v2: dienVoV2AssetsJson as LevelAssets,
};
/** 14 Bản Nguyên (TN-1, data/origins.json): sáu nguồn `real` đã mở, tám nguồn khóa theo chương. */
export const ORIGINS = originsJson as OriginDef[];
/** Các nguồn người chơi đang được mang (`ROOT_IDS`): năm linh căn ngũ hành (P3-7) + Lôi (TN-1). */
export const ROOTS: RootDef[] = ORIGINS.filter((o) => (ROOT_IDS as readonly string[]).includes(o.id));
export const GLOSSARY = glossaryJson;

/** Key pose cho công cụ tư thế IK (client nướng thành AnimationClip). Thêm tệp mới trong data/poses thì khai báo ở đây. */
export const POSES = [
  poseKiemKhiTramTpJson,
  posePhiKiemTpJson,
  poseThienKiemVuTpJson,
  posePhiKiem2TpJson,
  posePhiKiem3TpJson,
  poseTheIdleNenQuyenJson,
  poseTheIdleVanVaiJson,
  poseKiemIdleXoayJson,
  poseKiemIdleChapTayJson,
  poseKiemThuJson,
  poseChemNgangJson,
  posePhiKiemJson,
  poseKiemKhiTramJson,
  poseHoTheJson,
  poseThienKiemVuJson,
  poseHoiNguyenJson,
  poseLoiDinhJson,
  poseNguKiemJson,
  poseNguKhongJson,
  poseNiemChuJson,
  poseTamThienJson,
  poseRutKiemJson,
  poseTraKiemJson,
  poseKiemAnhJson,
  poseVanKiemJson,
  poseXuanPhongJson,
  posePhiKiem2Json,
  posePhiKiem3Json,
  poseHoanhKiemJson,
  poseThuanDiTramJson,
  poseThienKiemHoaHinhJson,
  poseKiemVuJson,
  poseKiemDanJson,
  posePhanAnhKiemAnhJson,
  poseKtIdleJson,
  poseKtRunJson,
  poseKtAtk1Json,
  poseKtCastPhiKiemJson,
  poseKtUltJson,
  poseKtMeditateJson,
  poseKtAtk2Json,
  poseKtAtk3Json,
  poseKtDodgeJson,
  poseKtHitLJson,
  poseKtHitHJson,
  poseKtDeathJson,
  poseKtWinJson,
  poseKtCastKiemKhiJson,
  poseKtCastAoeJson,
  poseKtBuffHoTheJson,
  poseKtHealJson,
  poseKtCastLoiJson,
  poseKtNguTranJson,
  poseKtNghichPhongJson,
  poseKtKiemAnhBoJson,
  poseKtBreakthroughJson,
  poseKtIdleRareJson,
  poseKtIdleRare2Json,
  poseKtTruyHonJson,
  poseKtPhanAnhJson,
  poseKtIdleCombatJson,
  poseKtEnterJson,
  poseKtStunJson,
  poseKtKnockJson,
  poseKtGetupJson,
  poseKtUlt2Json,
  poseKtBanMenhJson,
] as unknown as PoseDef[];

function index<T extends { id: string }>(list: T[]): Map<string, T> {
  const m = new Map<string, T>();
  for (const e of list) m.set(e.id, e);
  return m;
}

export const ITEM = index(ITEMS);

/** Bậc trang bị của món (thiếu = 1). */
export function itemTier(id: string): number {
  return clampTier(ITEM.get(id)?.tier);
}

/** Đích Thăng Bậc của món `id`: `promoteTo` nếu khai báo, không thì món thường cùng ô ở bậc kế. null nếu không có. */
export function promoteTarget(id: string): string | null {
  const def = ITEM.get(id);
  if (!def || !isEquipSlot(def.kind)) return null;
  if (def.promoteTo) return def.promoteTo;
  const to = itemTier(id) + 1;
  return ITEMS.find((i) => i.kind === def.kind && !i.set && itemTier(i.id) === to)?.id ?? null;
}
export const MONSTER = index(MONSTERS);
/** Mọi chiêu: chung + công pháp. */
export const SKILL = index([...SKILLS, ...METHOD_SKILLS]);
export const METHOD = index(METHODS);
export const POSE = index(POSES);
export * from './fxRegistry';
/** Tra theo id trên CẢ 14 nguồn (nguồn nào được chọn do `isRootId` quyết định, không phải bảng này). */
export const ROOT = index(ORIGINS);
export const ORIGIN = ROOT;
export const ARTIFACT = index(ARTIFACTS);

/** Ngoại hình người chơi: chỉ giới tính. */
export const APPEARANCE = appearanceJson as AppearanceData;

/** Bảng trang bị 8 ô: ô, phẩm, dòng phụ (truyền vào các hàm roll/tính chỉ số của `@dtl/shared`). */
export const ITEM_SYS: ItemSysData = {
  slots: equipSlotsJson as SlotDef[],
  qualities: equipQualitiesJson as QualityDef[],
  affixes: equipAffixesJson.affixes as ItemSysData['affixes'],
  params: equipAffixesJson.params,
};

/** Bộ trang bị (P3-4) và công thức chế ở Thiết lão. */
export const SETS = equipSetsJson as unknown as SetDef[];
export const SET = index(SETS);

/** Hành trình theo chương (U2-4): màn "Bản đồ chương". */
export const FORGE = forgeJson as ForgeRecipe[];

/** Vật phẩm dùng để cường hóa trang bị. */
export const ENHANCE_ORE = 'itm_thiet_tinh';

// ---- i18n ----

const STRINGS: Record<string, string> = { ...(viJson as Record<string, string>), ...(viUiJson as Record<string, string>) };

/** Lấy chuỗi hiển thị theo key, thay {tham_số}. Thiếu key thì trả về chính key để dễ phát hiện. */
export function t(key: string, params?: Record<string, string | number>): string {
  let s = STRINGS[key];
  if (s === undefined) return key;
  if (params) {
    for (const k in params) s = s.split('{' + k + '}').join(String(params[k]));
  }
  return s;
}

/**
 * Nạp lại tức thì (chỉ máy phát triển, gọi qua `@dtl/content/hot`): chép chuỗi mới/đổi vào bảng đang dùng. Trả số chuỗi đã đổi.
 * Key bị xóa khỏi file vẫn còn tới lần tải lại.
 */
export function hotStrings(patch: Record<string, string>): number {
  let n = 0;
  for (const k in patch)
    if (STRINGS[k] !== patch[k]) {
      STRINGS[k] = patch[k]!;
      n++;
    }
  return n;
}

export function hasString(key: string): boolean {
  return STRINGS[key] !== undefined;
}

export function realmName(level: number): string {
  return t('realm.' + level);
}

export function itemName(id: string, plus?: number): string {
  const n = t('item.' + id + '.name');
  if (!plus) return n;
  // Đan: `plus` là phẩm chất (1 Trung, 2 Thượng), không phải cường hóa.
  if (ITEM.get(id)?.kind === 'consumable') return `${n} (${t('ui.pill.q' + plus)})`;
  return `${n} +${plus}`;
}

/** Model kiếm mặc định (không đeo vũ khí, vũ khí lạ): kiếm Thanh Phong. */
export const SWORD_MODEL_DEFAULT = 'prop_kiem_thanh_phong';
/** Model theo phẩm (`rarity` 0..4) cho vũ khí chưa khai báo `model`: gần nhất theo phẩm. */
const SWORD_MODEL_BY_RARITY = [
  'prop_kiem_thiet',
  'prop_kiem_thanh_phong',
  'prop_kiem_han_quang',
  'prop_kiem_han_giao',
  'prop_kiem_tram_ta',
];
/** Kiếm bậc mới (E2): Liệt Mạch (bậc 2) đã gắn vật phẩm `itm_liet_mach_kiem`; Kính Quang (bậc 3) và Tinh Khuyết (bậc 4) đã nhập model, chờ E3/E4 thêm vật phẩm. */
const SWORD_MODELS_TIER = [
  'prop_kiem_liet_mach',
  'prop_kiem_kinh_quang',
  'prop_kiem_tinh_khuyet',
  'prop_kiem_liet_mach_cuoi',
  'prop_kiem_tinh_khuyet_cuoi',
  'prop_kiem_kinh_quang_cuoi',
];
/** Dạng cuối khi cường hóa +10 (`glowStage` = 2): model kiếm → model dạng cuối (T-5). Kiếm chưa có dạng cuối giữ model cũ. */
export const SWORD_FINAL: Record<string, string> = {
  prop_kiem_liet_mach: 'prop_kiem_liet_mach_cuoi',
  prop_kiem_tinh_khuyet: 'prop_kiem_tinh_khuyet_cuoi',
  prop_kiem_kinh_quang: 'prop_kiem_kinh_quang_cuoi',
};
/** Màu hào quang cường hóa theo model kiếm (ưu tiên hơn màu của bộ): Tinh Khuyết là tím sao, Kính Quang là lam băng, không phải xanh ngọc của kiếm thấp. */
export const SWORD_GLOW_TINT: Record<string, string> = {
  prop_kiem_tinh_khuyet: '#9B84F2',
  prop_kiem_tinh_khuyet_cuoi: '#9B84F2',
  prop_kiem_kinh_quang: '#8FD8F0',
  prop_kiem_kinh_quang_cuoi: '#8FD8F0',
};
export const SWORD_MODELS = [...new Set([SWORD_MODEL_DEFAULT, ...SWORD_MODEL_BY_RARITY, ...SWORD_MODELS_TIER])];

/** Asset model 3D của kiếm đang cầm: `model` của món nếu có, không thì theo phẩm; id không phải vũ khí → kiếm mặc định. */
export function swordModelOf(itemId: string | undefined, glowStage = 0): string {
  const base = swordBaseModelOf(itemId);
  return glowStage >= 2 ? (SWORD_FINAL[base] ?? base) : base;
}

function swordBaseModelOf(itemId: string | undefined): string {
  const it = itemId ? ITEM.get(itemId) : undefined;
  if (!it || it.kind !== 'weapon') return SWORD_MODEL_DEFAULT;
  return it.model ?? SWORD_MODEL_BY_RARITY[Math.max(0, Math.min(SWORD_MODEL_BY_RARITY.length - 1, it.rarity))] ?? SWORD_MODEL_DEFAULT;
}

export function monsterName(id: string): string {
  return t('mon.' + id);
}

export function methodName(id: string): string {
  return t('method.' + id + '.name');
}

export function skillName(id: string): string {
  return t('skill.' + id + '.name');
}

/** Ô trên thanh chiêu 8 ô: 6 chiêu chung, rồi chiêu đặc trưng và tối thượng của công pháp (thiếu công pháp thì không có). */
export function skillBar(methodId: string | undefined): SkillDef[] {
  const m = methodId ? METHOD.get(methodId) : undefined;
  const bar = [...SKILLS];
  if (m) {
    const sig = SKILL.get(m.sig);
    const ult = SKILL.get(m.ult);
    if (sig) bar.push(sig);
    if (ult) bar.push(ult);
  }
  return bar;
}

/** Chiêu tư thế của công pháp (VS-2e, mỗi công pháp một chiêu `kind: 'stance'`); chưa có công pháp thì không có. */
export function stanceSkill(methodId: string | undefined): SkillDef | undefined {
  return methodId ? METHOD_SKILLS.find((s) => s.method === methodId && s.kind === 'stance') : undefined;
}

/** Phím tắt hàng chiêu bậc cao: Shift + số (E2-G). */
const TIER_MIN_UNLOCK = 16;
/** Cấp mở thần thông ô 9 (Kết Đan sơ kỳ, E2-E). */
const THAN_THONG_UNLOCK = 20;

/** Cấp mở thần thông ô 10 (Hóa Thần sơ kỳ, E4-K). */
const THAN_THONG_10_UNLOCK = 28;

/** Thần thông ô 10 của công pháp (chiêu cấp 28): chỉ số `BAR_SIZE + 1` trong `Game.bar()`, phím `` ` `` (Backquote), ngay sau ô 9. */
export function thanThong10Skill(methodId: string | undefined): SkillDef | undefined {
  if (!methodId) return undefined;
  return METHOD_SKILLS.find((s) => s.method === methodId && s.unlock === THAN_THONG_10_UNLOCK && !s.locked);
}

/**
 * Thần thông của công pháp (chiêu mở ở Kết Đan sơ kỳ, cấp 20): nằm ở **ô chiêu 9** (chỉ số `BAR_SIZE` trong `Game.bar()`, phím 0).
 * Ô 10 (Hóa Thần, cấp 28) là `thanThong10Skill`. Không có công pháp thì không có thần thông.
 */
export function thanThongSkill(methodId: string | undefined, picks?: BranchPicks): SkillDef | undefined {
  if (!methodId) return undefined;
  const at20 = METHOD_SKILLS.filter((s) => s.method === methodId && s.unlock === THAN_THONG_UNLOCK && !s.locked);
  // VS-2d: mốc Kết Đan có hai nhánh, ô 9 là chiêu của nhánh đã chọn (chưa chọn thì tạm hiện chiêu đầu, server sẽ nhắc chọn nhánh).
  const m = METHOD.get(methodId);
  const picked = m ? pickedBranch(m, picks, THAN_THONG_UNLOCK) : undefined;
  return (picked && at20.find((s) => picked.grants.includes(s.id))) ?? at20[0];
}

/**
 * Chiêu bậc 2–3 của công pháp (mở theo cảnh giới Trúc Cơ/Kết Đan), xếp theo cảnh giới mở, **trừ thần thông ô 9** (đã ở ô chính).
 * Hàng này nằm sau ô 9 và ô 10 (chỉ số ≥ `BAR_SIZE + 2` trong `Game.bar()`), phím Shift+1…
 * Chiêu còn khóa (Nguyên Anh trở lên, cơ chế chưa làm) không có trong hàng.
 */
export function tierBar(methodId: string | undefined, picks?: BranchPicks): SkillDef[] {
  if (!methodId) return [];
  const m = METHOD.get(methodId);
  // VS-2d: hàng này là chiêu của mốc Trúc Cơ (16) và Nguyên Anh (24); mốc Kết Đan (20) và Hóa Thần (28) nằm ở ô 9, ô 10.
  // Mốc đã chọn nhánh chỉ hiện chiêu của nhánh đó; mốc chưa chọn hiện cả hai để người chơi thấy mình đang chọn giữa gì.
  return METHOD_SKILLS.filter(
    (s) =>
      s.method === methodId &&
      s.unlock >= TIER_MIN_UNLOCK &&
      !s.locked &&
      s.unlock !== THAN_THONG_UNLOCK &&
      s.unlock !== THAN_THONG_10_UNLOCK &&
      (!m || skillGate(m, picks, s.id) !== 'other'),
  ).sort((a, b) => a.unlock - b.unlock);
}

/** Chiêu `skill` đã gộp cấp chiêu và biến thức theo trạng thái công pháp server gửi (null = chưa có: cấp 1, không biến thức). */
export function resolveBarSkill(
  m: { lv: Record<string, number>; vr: Record<string, 'a' | 'b'> } | null | undefined,
  skill: SkillDef,
): ResolvedSkill {
  return resolveSkill(skill, m?.lv[skill.id] ?? 1, VARIANTS[skill.id], m?.vr[skill.id]);
}
