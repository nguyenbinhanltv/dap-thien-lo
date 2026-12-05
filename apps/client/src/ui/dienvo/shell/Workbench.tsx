import { useEffect, useState } from 'react';
import { t } from '@dtl/content';
import type { DienVoCtx } from '../../../game/dienvo/mount';
import { pickItem } from '../../../game/dienvo/library';
import { Palette } from '../Palette';
import { useUndoKeys } from '../inspect/InspectBody';
import { Footer } from './Footer';
import { Inspector } from './Inspector';
import { useShellKeys, useTimeKeys } from './keys';
import { Library } from './Library';
import { ModuleBar } from './ModuleBar';
import { TimelineDock } from './TimelineDock';
import { ItemsPanel } from '../items/ItemsPanel';
import '../dienvo.css';
import './shell.css';

/**
 * Vỏ "Xưởng" của Diễn Võ Trường (DV2-0a), thay bảng nổi Đ2. Lưới: thanh mô-đun trên cùng · Thư viện (trái, ~260 px) ·
 * sân khấu 3D (giữa, ô trống trong suốt, không chặn chuột: canvas game nằm dưới toàn màn hình) · Thanh tra (phải, ~340 px) ·
 * Thanh thời gian (dưới sân, ~160 px) · chân số đo. Cột phủ lên canvas (không thu nhỏ vùng render): nhân vật ở giữa màn vẫn nằm
 * trong ô sân. F3 thu gọn cả bảng (còn thanh + chân), 1/2/3 từng cột (Chơi tay: Alt+1/2/3). Điện thoại ≤ 700 px: ngăn kéo đáy
 * (thanh + Thanh tra + chân; Thư viện/Thanh thời gian ẩn), mặc định thu gọn.
 */
export function Workbench({ ctx }: { ctx: DienVoCtx }) {
  const shell = ctx.shell;
  const [, bump] = useState(0);
  useEffect(() => shell.onChange(() => bump((n) => n + 1)), [shell]);
  const actionMode = !!ctx.act;
  useShellKeys(shell, actionMode);
  useTimeKeys(ctx.time);
  useUndoKeys(ctx.undo);
  const { shown, cols, mod } = shell;
  // Mô-đun Vật phẩm (DV2-5a): tấm lưới icon + thẻ món đồ phủ ô sân, không có thanh thời gian
  const items = mod === 'item';
  return (
    <div
      className="dienvo"
      data-open={shown}
      data-mod={mod}
      data-lib={shown && cols.lib}
      data-insp={shown && cols.insp}
      data-dock={shown && cols.dock && !items}
      data-testid="dienvo"
      role="region"
      aria-label={t('dienvo.title')}
    >
      <ModuleBar shell={shell} actionMode={actionMode} />
      {shown && <Library mod={mod} lib={ctx.lib} pick={(it) => void pickItem(ctx, it)} />}
      {shown && items ? <ItemsPanel ctx={ctx} /> : <div className="dv-stage" aria-hidden="true" />}
      {shown && !items && <TimelineDock />}
      {shown && <Inspector ctx={ctx} shell={shell} />}
      <Footer ctx={ctx} />
      <Palette ctx={ctx} />
    </div>
  );
}
