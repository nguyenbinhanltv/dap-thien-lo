import { useEffect, useRef, type ReactNode } from 'react';
import { t } from '@dtl/content';
import { FLAGS } from '../../../base/flags';
import { activeDisplay } from '../../../game/dienvo/meters';
import { fxQuality } from '../../../game/fx/fxSettings';
import type { DienVoCtx } from '../../../game/dienvo/mount';
import { DV_SECTIONS, moduleLabel, sectionLabel, type DvSection, type DvShell } from '../../../game/dienvo/modules';
import { ActionGroup } from '../ActionGroup';
import { AnimGroup } from '../AnimGroup';
import { CheckButton } from '../CheckButton';
import { CrowdGroup } from '../CrowdGroup';
import { GmGroup } from '../GmGroup';
import { HudGroup } from '../HudGroup';
import { SceneGroup } from '../SceneGroup';
import { ShareButton } from '../ShareButton';
import { StatusBar } from '../StatusBar';
import { SwordGroup } from '../SwordGroup';
import { CameraGroup, TimeGroup } from '../TimeGroup';
import { UiGroup } from '../UiGroup';
import { FxBenchPanel } from '../inspect/FxBenchPanel';
import { FxEventPanel } from '../inspect/FxEventPanel';
import { InspectBlocks, SelTitle } from '../inspect/InspectBody';
import { ItemsInspector } from '../items/ItemsInspector';
import { TryOnPanel } from '../items/TryOnPanel';
import { usePresets } from '../inspect/PresetPanel';
import { CamRoomPanel } from '../inspect/CamRoomPanel';
import { ClipPanel } from '../inspect/ClipPanel';
import { EventLogPanel } from '../inspect/EventLogPanel';
import { LayersPanel } from '../inspect/LayersPanel';
import { LocoPanel } from '../inspect/LocoPanel';
import { MonPanel } from '../inspect/MonPanel';
import { BatchPanel } from '../inspect/BatchPanel';
import { DvIco, InkMountains, TitleWash, type DvIcoName } from './Deco';
import { InkArt } from './DecoArt';

const SEC_ICO: Record<DvSection, DvIcoName> = { scene: 'scene', play: 'user', fx: 'sword', time: 'hourglass', hud: 'grid', ui: 'list', cam: 'camera', log: 'film' };

/** Ruột từng mục của mô-đun Trận = đúng các nhóm của thẻ cũ (Đ2/Đ3), không đổi logic. */
function SectionBody({ ctx, k }: { ctx: DienVoCtx; k: DvSection }) {
  const GM = FLAGS.dienvoGm;
  switch (k) {
    case 'scene':
      return GM ? <GmGroup /> : <SceneGroup scene={ctx.scene} display={activeDisplay(ctx.meters().backend, fxQuality(), FLAGS.chrHi)} />;
    case 'play':
      return GM ? (
        <p className="dv-hint">{t('dienvo.act.gm_off')}</p>
      ) : (
        <>
          <ActionGroup act={ctx.act} scene={ctx.scene} />
          <CrowdGroup crowd={ctx.crowd} />
        </>
      );
    case 'fx':
      return (
        <>
          <SwordGroup />
          <AnimGroup bench={ctx.anim} cam={ctx.cam} />
        </>
      );
    case 'time':
      return (
        <>
          <TimeGroup tr={ctx.time} />
          <CameraGroup ctx={ctx} />
        </>
      );
    case 'hud':
      return <HudGroup hud={ctx.hud} />;
    case 'ui':
      return <UiGroup scene={ctx.scene} />;
    case 'cam':
      return <CamRoomPanel ctx={ctx} />;
    case 'log':
      return <EventLogPanel ctx={ctx} />;
  }
}

/** Mục gập của Thanh tra: tiêu đề là nút gập/mở; mở từ palette/Kiểm toàn bộ thì cuộn tới. */
function Section({ shell, k, children }: { shell: DvShell; k: DvSection; children: ReactNode }) {
  const open = shell.isOpen(k);
  const ref = useRef<HTMLElement>(null);
  const focus = shell.focus === k;
  useEffect(() => {
    if (focus) ref.current?.scrollIntoView({ block: 'nearest' });
  }, [focus]);
  return (
    <section ref={ref} className="dv-sec" data-open={open}>
      <button type="button" className="dv-sec-h" aria-expanded={open} aria-controls={`dv-sec-${k}`} onClick={() => shell.toggleSec(k)} data-testid={`dienvo-sec-${k}`}>
        <span className="dv-sec-ico" aria-hidden="true">
          <DvIco name={SEC_ICO[k]} size={16} />
        </span>
        <span className="dv-sec-l">{sectionLabel(k)}</span>
        <span className="dv-sec-chev" aria-hidden="true">
          <DvIco name={open ? 'up' : 'down'} size={14} />
        </span>
      </button>
      {open && (
        <div id={`dv-sec-${k}`} role="region" aria-label={sectionLabel(k)} className="dv-panel" data-testid={`dienvo-panel-${k}`}>
          {children}
        </div>
      )}
    </section>
  );
}

/**
 * Công tắc A/B ở đầu Thanh tra (DV2-V, theo concept), nối vào khe A/B của bộ chỉnh (DV2-1c, `ctx.presets`). Bấm khe là áp khe đó, như bấm khe ở
 * mục Bộ chỉnh A/B. Khe trống thì nút mờ; lưu khe ở mục đó.
 */
function AbSwitch({ ctx }: { ctx: DienVoCtx }) {
  const p = ctx.presets;
  usePresets(p);
  const { active } = p.ab;
  return (
    <span className="dv-ab" role="group" aria-label={t('dienvo.inspect.ab')} title={t('dienvo.preset.ab_hint')}>
      {(['A', 'B'] as const).map((s) => (
        <button key={s} type="button" aria-pressed={active === s} disabled={!p.ab[s]} onClick={() => void p.use(s)} data-testid={`dienvo-insp-ab-${s}`}>
          {s}
        </button>
      ))}
    </span>
  );
}

/**
 * Cột phải Thanh tra. Mọi mô-đun (DV2-1b): tiêu đề đối tượng đang chọn (`dvSelection`) + Hoàn tác/Làm lại, rồi ba mục chung Núm (nguồn núm lọc
 * theo mô-đun; chưa có núm thì "sắp có") · Số đo (`ctx.probe`) · Ghi chú (theo đối tượng). Mô-đun Trận (DV2-0a) thêm trước đó: thanh trạng thái,
 * hàng công cụ (Chia sẻ kịch bản, Kiểm toàn bộ) và các mục gập = thẻ cũ (Trận · Chơi tay · Chiêu/VFX · Thời gian/Camera · HUD · Màn UI).
 * Mô-đun Vật phẩm (DV2-5a) thêm điều khiển xem thẻ món đồ (mẫu · phẩm · khí giai · cấp Đồ Phổ · hạt giống · bộ), không có mục Núm.
 */
export function Inspector({ ctx, shell }: { ctx: DienVoCtx; shell: DvShell }) {
  const mod = shell.mod;
  return (
    <aside className="dv-insp dv-col" aria-label={t('dienvo.insp.title')} data-testid="dienvo-insp">
      <InkArt id="corner" artClass="dv-insp-corner-art" fallback={<InkMountains className="dv-deco dv-insp-mtn" seed={47} />} />
      <h3 className="dv-col-h">
        <TitleWash className="dv-col-wash" seed={9} />
        <span className="dv-col-t">{t('dienvo.insp.title')}</span>
        <span className="dv-col-sub">{moduleLabel(mod)}</span>
        <AbSwitch ctx={ctx} />
      </h3>
      <div className="dv-col-body">
        <SelTitle ctx={ctx} />
        {mod === 'item' && (
          <>
            <ItemsInspector ctx={ctx} />
            <TryOnPanel />
          </>
        )}
        {mod === 'battle' && (
          <>
            <StatusBar ctx={ctx} />
            {!FLAGS.dienvoGm && (
              <div className="dv-row dv-tools">
                <ShareButton ctx={ctx} />
                <CheckButton ctx={ctx} />
              </div>
            )}
            <div className="dv-secs" role="group" aria-label={t('dienvo.sec.label')}>
              {DV_SECTIONS.map((k) => (
                <Section key={k} shell={shell} k={k}>
                  <SectionBody ctx={ctx} k={k} />
                </Section>
              ))}
            </div>
          </>
        )}
        {mod === 'skill' && (
          <>
            <FxEventPanel ctx={ctx} />
            <FxBenchPanel ctx={ctx} />
          </>
        )}
        {mod === 'char' && <ClipPanel ctx={ctx} />}
        {mod === 'char' && <LayersPanel ctx={ctx} />}
        {mod === 'char' && <LocoPanel ctx={ctx} />}
        {mod === 'monster' && <MonPanel ctx={ctx} />}
        {mod === 'check' && <BatchPanel ctx={ctx} />}
        <InspectBlocks ctx={ctx} mod={mod} />
        {mod === 'battle' && <p className="dv-hint">{FLAGS.dienvoGm ? t('dienvo.hint_gm') : t('dienvo.hint')}</p>}
      </div>
    </aside>
  );
}
