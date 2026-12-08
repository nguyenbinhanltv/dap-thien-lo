import { IDLE_LT_MODEL, realmOfLevel } from '@dtl/shared';
import { ContentIcon } from '../ContentIcon';
import { TmIcon, type TmIconName } from '../u2/tm';
import { I } from './common';

/** Loại vật phẩm có ấn mực dự phòng: viên đan, Dược Liệu, Khoáng Thạch, Tín Vật. */
export type ItemKind = 'pill' | 'herb' | 'ore' | 'token';
/** Chữ trên ấn theo loại (thuật ngữ glossary: Đan · Dược · Khoáng · Tín), khóa i18n `idle.art.seal.*`. */
const SEAL_KEY: Record<ItemKind, string> = { pill: 'art.seal.pill', herb: 'art.seal.herb', ore: 'art.seal.ore', token: 'art.seal.token' };

/** Chữ trên ấn: cả tiếng (Đan, Tín…); ô nhỏ (< 30 px) mà tiếng dài hơn 3 chữ cái thì chỉ chữ đầu (Khoáng → K), như ấn chữ đầu tên của chân dung. */
export function sealGlyph(kind: ItemKind, size: number): string {
  const w = I(SEAL_KEY[kind]);
  const chars = Array.from(w);
  return size < 30 && chars.length > 3 ? chars[0]!.toUpperCase() : w;
}

/**
 * Ấn mực "Tín" (vòng #C64): dự phòng chung của tranh vật phẩm khi ô atlas chưa tải / thiếu / CDN hỏng — đĩa mực loang vành giấy, một chữ
 * thư pháp màu giấy theo loại vật phẩm, nghiêng nhẹ như ấn đóng tay. Thay icon mực nhỏ 60 % (đứng cạnh tranh thật trông như ô trống).
 */
function ItemSeal({ kind, size, round }: { kind: ItemKind; size: number; round?: boolean }) {
  const glyph = sealGlyph(kind, size);
  const d = Math.round(size * (round ? 0.84 : 0.96));
  const n = Array.from(glyph).length;
  const fs = Math.max(9, Math.round(d * (n <= 1 ? 0.58 : n <= 3 ? 0.5 : 0.31)));
  return (
    <i className="tm-art-seal" data-kind={kind} style={{ width: d, height: d, fontSize: fs }}>
      {glyph}
    </i>
  );
}

/**
 * Tranh Thủy Mặc ngoài trang bị (2026-12, tấm atlas trong suốt `tm` + `por` của `icons.json`, thứ tự ô ở `tools/icons/tm-sheets.json`).
 * Nạp lười qua `ContentIcon`; khi tấm chưa tải (hoặc thiếu ô) thì vẽ `fallback` (icon mực `TmIcon` cũ), nên chỗ dùng không bao giờ trống.
 * Vật phẩm (`kind`, có `id`): dự phòng là ấn mực chữ loại (`ItemSeal`) thay icon mực; ô trống (không `id`, vd. lò đan trống) giữ icon.
 * Trang trí thuần (`aria-hidden`): nhãn do control cha. `round` = chân dung khung tròn vẽ bằng mã (đĩa giấy + viền mực, cắt tròn).
 */
export function TmArt({ id, size, fallback, kind, round, tone, className }: { id: string | undefined; size: number; fallback: TmIconName; kind?: ItemKind; round?: boolean; tone?: 'gold'; className?: string }) {
  const fb = id && kind ? <ItemSeal kind={kind} size={size} round={round} /> : <TmIcon name={fallback} size={Math.round(size * (round ? 0.5 : 0.6))} />;
  return (
    <span className={'tm-art' + (round ? ' is-round' : '') + (className ? ' ' + className : '')} data-tone={tone} style={{ width: size, height: size }} aria-hidden="true">
      {id ? <ContentIcon def={{ icon: id }} className="tm-art__img" fallback={fb} /> : fb}
    </span>
  );
}

/** Chiêu có tranh Thủy Mặc (khóa atlas `tm_<id chiêu>`, tách khỏi ô `skl_*` bán tả thực của atlas cũ). */
const TM_SKILLS = new Set([
  'skl_hoanh_kiem_pha_mach',
  'skl_thien_kiem_vu',
  'skl_phi_kiem_truy_hon',
  'skl_kiem_khi_tram',
  'skl_van_kiem_quy_tong',
]);
export const skillArtId = (skill: string): string | undefined => (TM_SKILLS.has(skill) ? 'tm_' + skill : undefined);

/** Icon một chiêu (thanh kỹ năng, Pháp Lệnh): tranh ấn tròn giấy ngà; chưa có tranh thì kiếm/ấn mực như cũ. */
export function SkillArt({ skill, size, ult }: { skill: string; size: number; ult?: boolean }) {
  return <TmArt id={skillArtId(skill)} size={size} fallback={ult ? 'seal' : 'sword'} className="tm-art-skill" />;
}

/** Huy hiệu 9 đại cảnh giới có Ải (Ngưng Khí → Dương Thực); cảnh giới cao hơn giữ huy hiệu cuối. */
const REALM_BADGES = ['ngung_khi', 'truc_co', 'ket_dan', 'nguyen_anh', 'hoa_than', 'anh_bien', 'van_dinh', 'am_hu', 'duong_thuc'] as const;
export const realmBadgeId = (level: number): string => 'realm_' + REALM_BADGES[Math.max(0, Math.min(REALM_BADGES.length - 1, realmOfLevel(level)))];
/** Hướng Tu (chỉ còn Kiếm tu: kiếm thẳng). */
export const pathArtId = (_path: string): string => 'path_kiem_tu';
/** Tranh của model nhân vật: Lâm Thồn = lưỡi liềm mực (ô atlas `path_tuyet_thuc` giữ tên cũ), còn lại tranh Kiếm tu. */
export const modelArtId = (model: string | undefined): string => (model === IDLE_LT_MODEL ? 'path_tuyet_thuc' : 'path_kiem_tu');
/** Đạo Vị Luận Đạo (`so`, `trung`, `cao`, `dai_thanh`, `tong_su`). */
export const pvpTierArtId = (tier: string): string => 'pvp_' + tier;
/** Rương {n} của Nhật Khóa / Mốc Thưởng (bậc 1–3; bậc cao hơn dùng rương 3). */
export const chestArtId = (tier: number): string => 'chest_' + Math.max(1, Math.min(3, Math.round(tier)));
/** Chân dung người chơi theo model nhân vật (Luận Đạo): Lâm Thồn (ô atlas `por_tuyet_thuc` giữ tên cũ) hoặc Kiếm tu. */
export const playerPortraitId = (model: string | undefined): string => (model === IDLE_LT_MODEL ? 'por_tuyet_thuc' : 'por_kiem_tu');

/**
 * Chân dung tròn (Ải Chủ theo id quái `boss_*`, boss Tông Môn `sb_*`, Linh Bạn `lb_*`, người chơi `por_*`). Tranh `por` là bán thân vẽ
 * sát mép trên (búi tóc, sừng, tai) nên `.tm-art-por` thu tranh lại trong khung tròn để đỉnh đầu không bị vành cắt (`idle.css`, #C50).
 */
export function PortraitArt({ id, size, fallback = 'boss', tone }: { id: string | undefined; size: number; fallback?: TmIconName; tone?: 'gold' }) {
  return <TmArt id={id} size={size} fallback={fallback} round tone={tone} className="tm-art-por" />;
}

