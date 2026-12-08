import { t } from '@dtl/content';
import { I } from './common';
import { TmArt, pathArtId } from './TmArt';

/** Tab Nâng cấp / Tu Luyện: dòng thông tin hướng tu hiện tại (chỉ còn Kiếm tu; Lâm Thồn là hình nhân vật, đổi ở thẻ Hướng Tu). */
export function PathLine({ path }: { path: string }) {
  return (
    <p className="idle-dim idle-pathline" data-testid="idle-pathline">
      <TmArt id={pathArtId(path)} size={36} fallback="sword" />
      <span>{I('path.line', { name: t('path.' + path + '.name') })}</span>
    </p>
  );
}
