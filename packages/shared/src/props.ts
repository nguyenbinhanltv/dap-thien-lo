// Prop điểm nhấn đặt tay (P2-A4, brief level-dressing P2-A1). Chỉ dữ liệu thuần. Cao độ lấy từ heightAt lúc dựng cảnh (client). Rải tự động theo khu:
// apps/client/src/game/propScatter.ts.

export type { HandProp } from './props.types';
import type { HandProp } from './props.types';

/** Level có bố cục prop điểm nhấn. */
const PROP_LEVELS: Record<string, readonly HandProp[]> = {};

/** Prop điểm nhấn đặt tay của level. */
export function basePropsOf(levelId: string): readonly HandProp[] {
  return PROP_LEVELS[levelId] ?? [];
}

/** Prop điểm nhấn của level (E1-A); level chưa có bố cục thì rỗng. */
export function propsOf(levelId: string): readonly HandProp[] {
  return basePropsOf(levelId);
}

/** Va chạm của prop điểm nhấn theo level. */
export function propCollidersOf(_levelId: string): { x: number; z: number; r: number }[] {
  return [];
}
