import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { realmName } from '@dtl/content';
import { realmOfLevel } from '@dtl/shared';
import { BrushTabBar, CurrencyPill, InkIconButton, InkSwap, RealmChip, ThanhKhoang, TmToasts, dismissToast, expireToasts, pushToast, usePresence, useValuePulse, type BrushTab, type TmToast } from '../u2/tm';
import { type IdleApi, idleApi, useIdleView } from './api';
import { I, fmt, oreName, term } from './common';
import { FLAGS } from '../../base/flags';
import { HARVEST_OUT_MS, Harvest } from './Harvest';
import { DotPha } from './DotPha';
import { dotPhaTriggered } from './dotphaLogic';
import { IDLE_STAGES, type HarvestReport } from './model';
import { CultivateScreen } from './CultivateScreen';
import { ForgeScreen } from './ForgeScreen';
import { BattleHud } from './BattleHud';
import { PlayHud } from './action/ActionHud';
import { LinkBanner } from './LinkBanner';
import { HomeSide } from './HomeHud';
import { SettingsScreen } from './SettingsScreen';
import { ShopScreen } from './ShopScreen';
import { filterDots, getIdleSettings, subscribeIdleSettings } from './idleSettings';
import { StageScreen } from './StageScreen';
import { TmArt, realmBadgeId } from './TmArt';
import { bannerId, useArtVar } from './ScreenArt';
import { ChallengeScreen } from './ChallengeScreen';
import { setStageInset } from './stageProbe';
import { type LegacyTab, type ShellFlags, type ShellTab, SHELL_TABS, TOAST_TARGET, diffToasts, fromLegacyTab, oreMeter, shellFlags, tabDots, tabLock } from './shell';
import './idle.css';
import '../u2/tm/tm.css';
import './shell.css';

/** Tên tab cũ (`?tab=` của trang xem, công cụ chụp); vẫn nhận, đổi sang tab mới ở `fromLegacyTab`. */
export type IdleTab = LegacyTab;

/** Đài Thí Luyện (bảng Lab của Sandbox) chỉ mở ở bản dev/GM: nạp động để người chơi thường không tải nó (T5). */

type Page = 'home' | ShellTab | 'stage' | 'settings';
const TAB_ICON = { cultivate: 'tu', challenge: 'thu', forge: 'luyen', trial: 'thi', shop: 'bao' } as const;

/**
 * Chỉ HUD của sân khấu (không thanh trên, không dock 5 tab, không trang tab): cho trang công cụ dev (Diễn Võ `/dienvo`) cần HUD trận/chơi tay
 * của game mà không có vỏ idle. Cùng lựa chọn HUD như `IdleApp`.
 */
export function StageHud({ api = idleApi() }: { api?: IdleApi }) {
  return (
    <div className="idle-ui idle-app" data-testid="idle-stage-hud">
      <LinkBanner api={api} />
      {FLAGS.play === 'action' ? <PlayHud api={api} /> : <BattleHud api={api} variant="home" />}
    </div>
  );
}

/**
 * Vỏ UI của game idle (`?game=idle`), U1 của đề xuất UI/UX 30/11: thanh trên (cài đặt, hồ sơ, Linh Thạch, Đạo Bài), thanh dưới 5 tab
 * (Tu Luyện · Thiên Thử · Luyện Bảo · Thí Luyện · Bảo Các) với tab chọn phóng to / khóa / Chấm Báo, thanh Khoáng luôn hiện, toast nhắc việc,
 * và trang tab là cột giữa (≤ 700 px: toàn màn) đè lên sân khấu tối. Thí Luyện = trang chủ (chỉ có sân khấu + HUD trận).
 * Ruột các trang giữ màn cũ (U2–U6 thay dần). Dữ liệu qua `IdleApi`.
 */
export function IdleApp({ api = idleApi(), initialTab = 'home', claim = true }: { api?: IdleApi; initialTab?: IdleTab; claim?: boolean }) {
  const v = useIdleView(api);
  const init = useMemo(() => fromLegacyTab(initialTab), [initialTab]);
  const [page, setPage] = useState<Page>(init.page ?? init.tab);
  const sub = init.sub ?? 'up';
  const [report, setReport] = useState<HarvestReport | null>(null);
  useEffect(() => {
    if (claim) void Promise.resolve(api.claimHarvest()).then(setReport);
  }, [api, claim]);
  // Đột Phá cảnh giới (concept ns05): cấp server gửi vượt sang đại cảnh giới mới so với lần thấy trước; `?dotpha=<cấp>` xem thử ngay khi mở.
  const [dotpha, setDotpha] = useState<number | null>(FLAGS.dotpha);
  /** Cấp thấy trước lần đột phá (để màn ghi căn cơ tăng từ đâu lên đâu; chỉ hiển thị). */
  const [dotphaFrom, setDotphaFrom] = useState<number | undefined>();
  const seenLevel = useRef<number | null>(null);
  useEffect(() => {
    if (dotPhaTriggered(seenLevel.current, v.level)) {
      setDotphaFrom(seenLevel.current ?? undefined);
      setDotpha(v.level);
    }
    seenLevel.current = v.level;
  }, [v.level]);
  const endDotpha = useCallback(() => {
    setDotpha(null);
    // Xem thử: phát lại sau 2,2 s để chụp/duyệt nhịp mà không phải tải lại trang.
    if (FLAGS.dotpha !== null) window.setTimeout(() => setDotpha(FLAGS.dotpha), 2200);
  }, []);
  /** Ải cần mở sẵn khi sang trang Chọn Ải (nút "Đến Ải Chủ" ở Tu Luyện). */
  const [focusStage, setFocusStage] = useState<string | undefined>();
  // Đài Thí Luyện (U7): lớp phủ Lab chỉ ở bản dev/GM; vào thì ẩn vỏ HUD idle.

  // ── Chấm Báo + toast ──
  const prefs = useSyncExternalStore(subscribeIdleSettings, getIdleSettings);
  const flags = useMemo(() => filterDots(shellFlags(v), prefs.dots), [v, prefs.dots]);
  const ore = useMemo(() => oreMeter(v), [v]);
  const [toasts, setToasts] = useState<TmToast[]>([]);
  const prev = useRef<ShellFlags | null>(null);
  const { km: kmOn, forge: forgeOn, boss: bossOn } = flags;
  useEffect(() => {
    const now: ShellFlags = { km: kmOn, forge: forgeOn, boss: bossOn };
    const add = diffToasts(prev.current, now, (k) => I('toast.' + k));
    prev.current = now;
    if (add.length) setToasts((l) => add.reduce((a, t) => pushToast(a, t, Date.now()), l));
  }, [kmOn, forgeOn, bossOn]);
  const hasToast = toasts.length > 0;
  useEffect(() => {
    if (!hasToast) return;
    const id = setInterval(() => setToasts((l) => expireToasts(l, Date.now())), 400);
    return () => clearInterval(id);
  }, [hasToast]);

  const active: ShellTab = page === 'home' || page === 'stage' || page === 'settings' ? 'trial' : page;
  const open = page !== 'home';
  const close = () => setPage('home');
  // Đóng trang có chuyển cảnh (rubric 16, bộ Vân Mực của kit): `usePresence` giữ trang vừa đóng thêm INK_OUT_MS để mực rút về dock. Trong lúc
  // đó trang không nhận chuột/tiêu điểm (`inert`), còn HUD trận, camera và tiêu điểm đã trở về ngay (các effect bên dưới chỉ theo `open`).
  const pres = usePresence<Page>(open ? page : null);
  /** Trang đang vẽ: trang mở, hoặc trang vừa đóng trong lúc chuyển cảnh. */
  const shown: Page = pres.item ?? 'home';
  const out = pres.leaving;
  // Thu Hoạch đóng cũng tan vào sương thay vì biến mất: giữ báo cáo thêm một nhịp (đã `ackHarvest` ngay lúc bấm); nhịp dài hơn trang vì ấn "Nhận" đóng trước (#C32).
  const hv = usePresence(report, HARVEST_OUT_MS);
  /** Gốc loang của trang: tab dock tương ứng (Chọn Ải thuộc Thí Luyện); Thiết Lập mở từ nút ở thanh trên. */
  const inkTab = SHELL_TABS.indexOf(shown === 'stage' || shown === 'home' || shown === 'settings' ? 'trial' : shown);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setPage('home');
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const pageRef = useRef<HTMLElement | null>(null);
  // Bàn phím (Q6): mở/đổi trang thì tiêu điểm vào trang để Tab đi tiếp từ nội dung trang; đóng thì trả về nút đã mở nó.
  // Nút mở có thể bị gỡ ngay khi trang mở (cột trang chủ) nên phải nhớ từ `focusin`, không đọc `activeElement` lúc effect chạy.
  const lastFocus = useRef<{ el: HTMLElement; id?: string } | null>(null);
  useEffect(() => {
    const onFocus = (e: FocusEvent): void => {
      const el = e.target;
      if (el instanceof HTMLElement && !pageRef.current?.contains(el)) lastFocus.current = { el, id: el.dataset.testid };
    };
    document.addEventListener('focusin', onFocus);
    return () => document.removeEventListener('focusin', onFocus);
  }, []);
  useEffect(() => {
    if (open) pageRef.current?.focus({ preventScroll: true });
  }, [open, page]);
  useEffect(() => {
    if (!open) return;
    return () => {
      const f = lastFocus.current;
      const back = f?.el.isConnected ? f.el : f?.id ? document.querySelector<HTMLElement>(`[data-testid="${f.id}"]`) : null;
      back?.focus({ preventScroll: true });
    };
  }, [open]);

  // Báo cho sân khấu vùng cột trang che (camera dời tâm nhìn; hợp đồng ở stageProbe.ts / u3-proto.md mục 4). ≤ 700 px: không che giữa.
  useEffect(() => {
    if (!open) return;
    const apply = () => {
      const el = pageRef.current;
      if (!el || window.innerWidth <= 700) return setStageInset(null);
      const r = el.getBoundingClientRect();
      setStageInset({ left: Math.round(r.left), right: Math.round(r.right), top: Math.round(r.top), bottom: Math.round(r.bottom) });
    };
    apply();
    window.addEventListener('resize', apply);
    return () => {
      window.removeEventListener('resize', apply);
      setStageInset(null);
    };
  }, [open, page]);

  const goTab = (id: string) => {
    if (id === 'trial') return setPage('home');
    setPage((p) => (p === id ? 'home' : (id as ShellTab)));
  };
  const pickToast = (key: string) => {
    setToasts((l) => dismissToast(l, key));
    const to = TOAST_TARGET[key];
    if (to) setPage(to);
  };

  const dots = tabDots(flags, v);
  const farmIdx = v.farm ? IDLE_STAGES.findIndex((s) => s.id === v.farm?.stage) : -1;
  const tabs: BrushTab[] = SHELL_TABS.map((id) => {
    const lock = tabLock(id, v);
    return {
      id,
      label: term(id),
      icon: TAB_ICON[id],
      sub: id === 'trial' && v.farm && farmIdx >= 0 ? I('tab.sub', { n: farmIdx + 1, t: v.farm.tier }) : undefined,
      locked: !!lock,
      lockReason: lock ? I('lock.' + lock.reason, { n: lock.n ?? 0 }) : undefined,
      dot: dots[id],
      dotLabel: I('dot.label'),
    };
  });
  /** Lực chiến đổi thì con số nảy (tăng) / chìm (giảm), cùng nhịp với viên tiền. */
  const lcRef = useValuePulse<HTMLElement>(v.lc.lc);
  const pageLcRef = useValuePulse<HTMLElement>(v.lc.lc);
  /** Băng-rôn Thủy Mặc của trang đang mở (art.json `banner`, nạp lười): nền thanh tiêu đề, nửa trái để chữ. */
  const [chTab, setChTab] = useState<string>('boss');
  const banner = useArtVar('banner', pres.item ? bannerId(shown, chTab) : undefined, '--idle-banner');
  const title: Record<string, string> = { cultivate: term('cultivate'), challenge: term('challenge'), forge: term('forge'), shop: term('shop'), stage: term('trial'), settings: term('settings') };

  return (
    <div className={['idle-ui idle-app', open ? 'idle-app--open' : ''].filter(Boolean).join(' ')} data-testid="idle-shell">
      <LinkBanner api={api} />
      <header className="idle-top">
        <InkIconButton icon="gear" label={term('settings')} onClick={() => setPage('settings')} />
        <span title={`${realmName(v.level)} · ${I('up.level', { n: v.level })}`}>
          <RealmChip level={v.level} realm={realmOfLevel(v.level)} badge={<TmArt id={realmBadgeId(v.level)} size={24} fallback="tu" />} />
        </span>
        <CurrencyPill icon="stone" label={I('hdr.stone')} value={fmt(v.linhThach)} amount={v.linhThach} format={fmt} onPlus={() => setPage('stage')} plusLabel={I('plus.label')} />
        {api.arena && <CurrencyPill icon="dao" label={term('arenaCoin')} value={fmt(v.ores['dao_bai'] ?? 0)} amount={v.ores['dao_bai'] ?? 0} format={fmt} onPlus={() => setPage('challenge')} plusLabel={I('plus.label')} />}
        <span className="idle-top-grow" />
        <span className="idle-top-lc" title={I('hdr.lc')}>
          {I('hdr.lc')} <b ref={lcRef} data-testid="idle-lc">{fmt(v.lc.lc)}</b>
        </span>
      </header>
      {page === 'home' && <HomeSide api={api} onOpenStage={() => setPage('stage')} />}
      {pres.item && <div className={out ? 'idle-scrim tm-mist-lift is-leaving' : 'idle-scrim tm-mist-veil'} onClick={close} aria-hidden="true" />}
      {pres.item && (
        <section
          ref={pageRef}
          className={out ? 'idle-page tm-ink-ebb is-leaving' : 'idle-page tm-ink-bloom'}
          style={{ ['--tm-ink-i' as string]: inkTab }}
          data-ink={shown === 'settings' ? 'top' : undefined}
          tabIndex={-1}
          aria-label={title[shown] ?? ''}
          data-testid={'idle-page-' + shown}
          inert={out || undefined}
        >
          <div className={banner ? 'idle-page-h has-banner' : 'idle-page-h'} style={banner}>
            <span key={shown} className="idle-page-t tm-mist-rise">
              <b>{title[shown]}</b>
              {/* Màn hẹp (vòng #21): Lực chiến của Luyện Bảo gom lên thanh tiêu đề trang (màn rộng đã có trên thanh trên và trong trang). */}
              {shown === 'forge' && (
                <small className="idle-page-lc" title={I('hdr.lc')}>
                  {I('hdr.lc')} <b ref={pageLcRef}>{fmt(v.lc.lc)}</b>
                </small>
              )}
            </span>
            {/* Trang đang mở: toast nhắc việc hiện ở khoảng trống giữa thanh tiêu đề, KHÔNG nằm trên dock (ở đó nó đè lên nút hành động dính đáy của trang và nuốt cú bấm). */}
            {open && <TmToasts items={toasts} onPick={pickToast} />}
            <InkIconButton icon="close" label={I('page.close')} size={32} onClick={close} />
          </div>
          {/* khóa theo trang: đổi tab thì ruột dựng lại; ruột mới loang ra như mực, ruột cũ để lại bóng tan dần (khung giữ nguyên, cú bấm rơi ngay vào ruột mới) */}
          <InkSwap k={shown} className="idle-body">
            {shown === 'cultivate' && (
              <CultivateScreen
                api={api}
                initial={sub === 'build' ? 'gear' : 'km'}
                goStage={(id) => {
                  setFocusStage(id);
                  setPage('stage');
                }}
              />
            )}
            {shown === 'challenge' && (
              <ChallengeScreen
                api={api}
                onTab={setChTab}
                goStage={(id) => {
                  setFocusStage(id);
                  setPage('stage');
                }}
              />
            )}
            {shown === 'forge' && (
              <ForgeScreen
                api={api}
                onGoStage={(id) => {
                  setFocusStage(id);
                  setPage('stage');
                }}
              />
            )}
            {shown === 'stage' && <StageScreen api={api} focusStage={focusStage} />}
            {shown === 'shop' && <ShopScreen api={api} />}
            {shown === 'settings' && (
              <SettingsScreen api={api} />
            )}
          </InkSwap>
        </section>
      )}
      <footer className="idle-dock">
        {/* luôn gắn: mở trang thì toast trên dock CHÌM vào sương (toast trong thanh tiêu đề trang nổi lên); hết thì không còn phần tử nào ở đây */}
        <TmToasts items={toasts} onPick={pickToast} off={open} />
        {ore && <ThanhKhoang name={oreName(ore.ore)} icon={<TmArt id={ore.ore} size={26} fallback="ore" kind="ore" round />} have={ore.have} need={ore.need} ready={ore.ready && prefs.dots.forge} readyLabel={I('ore.ready')} onClick={() => setPage('forge')} />}
        <BrushTabBar tabs={tabs} value={active} onChange={goTab} label={I('nav')} />
      </footer>
      {/* chế độ chơi tay (mặc định): HUD riêng (thanh kỹ năng, Tự động, cần ảo), lúc phát lại Tháp/Luận Đạo thì HUD phát lại; `?play=idle` = chỉ phát lại */}
      {FLAGS.play === 'action' ? <PlayHud api={api} /> : <BattleHud api={api} variant="home" />}
      {dotpha !== null && <DotPha level={dotpha} from={dotphaFrom} onDone={endDotpha} />}
      {hv.item && (
        <Harvest
          report={hv.item}
          leaving={hv.leaving}
          onClose={() => {
            setReport(null);
            api.ackHarvest?.();
          }}
        />
      )}
    </div>
  );
}
