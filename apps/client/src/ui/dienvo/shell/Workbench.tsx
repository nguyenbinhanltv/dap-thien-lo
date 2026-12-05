import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from 'react';
import { t } from '@dtl/content';
import type { DienVoCtx } from '../../../game/dienvo/mount';
import { pickItem } from '../../../game/dienvo/library';
import { holdRender, labBench } from '../../../game/dienvo/itemLab';
import { useCheckResume } from '../CheckButton';
import { Palette } from '../Palette';
import { FieldBar } from './FieldBar';
import { useUndoKeys } from '../inspect/InspectBody';
import { useAbKey } from '../inspect/PresetPanel';
import { Footer } from './Footer';
import { Inspector } from './Inspector';
import { useShellKeys, useTimeKeys } from './keys';
import { Library } from './Library';
import { ModuleBar } from './ModuleBar';
import { useDecoUrl } from './DecoArt';
import { StageTools } from './StageTools';
import { TimelineDock } from './TimelineDock';
import { ItemsPanel } from '../items/ItemsPanel';
import { LocoStage } from '../inspect/LocoStage';
import '../dienvo.css';
import './shell.css';

/**
 * Vỏ "Xưởng" của Diễn Võ Trường (DV2-0a), thay bảng nổi Đ2. Lưới: thanh mô-đun trên cùng · Thư viện (trái, ~260 px) ·
 * sân khấu 3D (giữa, ô trống trong suốt, không chặn chuột: canvas game nằm dưới toàn màn hình) · Thanh tra (phải, ~340 px) ·
 * Thanh thời gian (dưới sân, ~160 px) · chân số đo. Cột phủ lên canvas (không thu nhỏ vùng render): nhân vật ở giữa màn vẫn nằm
 * trong ô sân. F3 thu gọn cả bảng (còn thanh + chân), 1/2/3 từng cột (Chơi tay: Alt+1/2/3). Điện thoại ≤ 700 px: ngăn kéo đáy
 * (thanh + Thanh tra + chân; Thư viện/Thanh thời gian ẩn), mặc định thu gọn.
 * DV2-0c: ô sân có hàng chế độ sân (Soi · Phát lại · Chơi tay · Biển Quái); camera căn tâm vào ô sân (`setViewOffset`) khi vỏ mở; vỏ mở thì
 * ẩn thanh trên + dock 5 tab của UI idle (Phát lại/Soi), Soi ẩn thêm HUD trận; Chơi tay thu Thanh thời gian còn hàng Transport.
 */
export function Workbench({ ctx }: { ctx: DienVoCtx }) {
  const shell = ctx.shell;
  const [, bump] = useState(0);
  useEffect(() => shell.onChange(() => bump((n) => n + 1)), [shell]);
  const actionMode = !!ctx.act;
  useShellKeys(shell, actionMode);
  useTimeKeys(ctx.time);
  useCheckResume(ctx);
  useUndoKeys(ctx.undo);
  useAbKey(ctx.presets);
  const { shown, cols, mod } = shell;
  // Mô-đun Vật phẩm (DV2-5a): tấm lưới icon + thẻ món đồ phủ ô sân, không có thanh thời gian
  const items = mod === 'item';
  const field = ctx.field.mode;
  useEffect(() => ctx.field.onChange(() => bump((n) => n + 1)), [ctx]);
  const cell = useRef<HTMLDivElement>(null);
  // DV2-V2: giấy xuyến vẽ tay (ô lát xám, CSS nhân lên màu giấy token); chưa có thì giữ giấy của kit `tm`
  const paper = useDecoUrl('paper');
  // căn tâm camera vào ô sân khi vỏ mở (bỏ khi F3 gập; ResizeObserver lo đổi kích thước/thu cột). Mô-đun Vật phẩm: ô xem trước 3D tự gắn (DV2-5b)
  useEffect(() => {
    if (items) return;
    ctx.view.attach(cell.current);
    ctx.viewer?.reframe();
    return () => ctx.view.attach(null);
  }, [ctx, items]);
  // Vật phẩm không có ô xem trước 3D: canvas dừng vẽ (tiết kiệm GPU); rời mô-đun/gập vỏ/gỡ bảng thì vẽ lại
  const lab = useSyncExternalStore(labBench().on, labBench().get);
  const hold = holdRender(shown, mod, lab.preview);
  useEffect(() => {
    ctx.eng.devHoldRender = hold;
    return () => {
      ctx.eng.devHoldRender = false;
    };
  }, [ctx, hold]);
  useEffect(() => ctx.view.setEnabled(shown), [ctx, shown, cols.lib, cols.insp, cols.dock]);
  // UI idle dưới vỏ: thanh trên + dock 5 tab ẩn khi vỏ mở (shell.css theo thuộc tính của body), Soi ẩn thêm HUD trận
  useEffect(() => {
    const b = document.body.dataset;
    b.dvShell = shown ? 'open' : 'closed';
    b.dvField = field;
    return () => {
      delete b.dvShell;
      delete b.dvField;
    };
  }, [shown, field]);
  return (
    <div
      className="dienvo"
      data-open={shown}
      data-mod={mod}
      data-lib={shown && cols.lib}
      data-insp={shown && cols.insp}
      data-dock={shown && cols.dock && !items}
      data-act={actionMode}
      data-field={field}
      data-hold={hold}
      data-paper={paper ? 'art' : 'kit'}
      style={paper ? ({ '--dv-art-paper': `url("${paper}")` } as CSSProperties) : undefined}
      data-testid="dienvo"
      role="region"
      aria-label={t('dienvo.title')}
    >
      <ModuleBar shell={shell} actionMode={actionMode} ctx={ctx} />
      {shown && <Library mod={mod} lib={ctx.lib} pick={(it) => void pickItem(ctx, it)} />}
      <div className="dv-stage" ref={cell} data-testid="dienvo-stage">
        {shown && !items && <FieldBar ctx={ctx} />}
        {shown && !items && <StageTools ctx={ctx} cell={cell} />}
        {shown && mod === 'char' && ctx.loco && <LocoStage ctx={ctx} />}
      </div>
      {shown && items && <ItemsPanel ctx={ctx} />}
      {shown && !items && <TimelineDock ctx={ctx} />}
      {shown && <Inspector ctx={ctx} shell={shell} />}
      <Footer ctx={ctx} />
      <Palette ctx={ctx} />
    </div>
  );
}
