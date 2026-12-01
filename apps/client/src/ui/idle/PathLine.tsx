import { t } from '@dtl/content';
import { I } from './common';

/** Tab Nâng cấp / Tu Luyện: dòng thông tin hướng tu hiện tại (chọn hướng lúc tạo đã bỏ từ 01/12; chỉ còn nhận Lâm Thồn ở cấp 30). */
export function PathLine({ path }: { path: string }) {
  return (
    <p className="idle-dim" data-testid="idle-pathline">
      {I('path.line', { name: t('path.' + path + '.name') })}
    </p>
  );
}
