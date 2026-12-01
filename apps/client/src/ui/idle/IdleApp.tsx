import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { realmName } from '@dtl/content';
import {
  BrushTabBar,
  CurrencyPill,
  InkIconButton,
  InkRing,
  ThanhKhoang,
  TmToasts,
  dismissToast,
  expireToasts,
  pushToast,
  type BrushTab,
  type TmToast,
} from '../u2/tm';
import { type IdleApi, idleApi, useIdleView } from './api';
import { I, fmt, oreName, term } from './common';
import { Harvest } from './Harvest';
import { IDLE_STAGES, type HarvestReport } from './model';
import { CultivateScreen } from './CultivateScreen';
import { ForgeScreen } from './ForgeScreen';
import { BattleHud } from './BattleHud';
import { LinkBanner } from './LinkBanner';
import { HomeSide } from './HomeHud';
import { PathPicker, isFreshChar } from './PathPicker';
import { SettingsScreen } from './SettingsScreen';
import { ShopScreen } from './ShopScreen';
import { filterDots, getIdleSettings, subscribeIdleSettings } from './idleSettings';
import { StageScreen } from './StageScreen';
import { ChallengeScreen } from './ChallengeScreen';
import { labAvailable } from './labGate';
import { useUI } from '../store';
import { setStageInset } from './stageProbe';
import { type LegacyTab, type ShellFlags, type ShellTab, SHELL_TABS, TOAST_TARGET, diffToasts, fromLegacyTab, oreMeter, shellFlags, tabDots, tabLock } from './shell';
import './idle.css';
import '../u2/tm/tm.css';
import './shell.css';

/** Tên tab cũ (`?tab=` của trang xem, công cụ chụp); vẫn nhận, đổi sang tab mới ở `fromLegacyTab`. */
export type IdleTab = LegacyTab;

/** Đài Thí Luyện (bảng Lab của Sandbox) chỉ mở ở bản dev/GM: nạp động để người chơi thường không tải nó (T5). */
const LabOverlay = lazy(() => import('./LabOverlay').then((m) => ({ default: m.LabOverlay })));

type Page = 'home' | ShellTab | 'stage' | 'settings';
/** Thời lượng chuyển cảnh đóng trang; khớp `idle-brush-out` ở shell.css. */
const PAGE_OUT_MS = 180;
const TAB_ICON = { cultivate: 'tu', challenge: 'thu', forge: 'luyen', trial: 'thi', shop: 'bao' } as const;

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
  /** Ải cần mở sẵn khi sang trang Chọn Ải (nút "Đến Ải Chủ" ở Tu Luyện). */
  const [focusStage, setFocusStage] = useState<string | undefined>();
  const [picked, setPicked] = useState(false);
  // Đài Thí Luyện (U7): lớp phủ Lab chỉ ở bản dev/GM; vào thì ẩn vỏ HUD idle.
  const [lab, setLab] = useState(false);
  const labOk = useUI((u) => labAvailable(u));
  const closeLab = useCallback(() => setLab(false), []);
  // `?path=` trong URL = đã chọn sẵn (trang xem/công cụ chụp): không hiện màn chọn.
  const choosing = !picked && !!api.setPath && !v.pathLocked && isFreshChar(v) && !new URLSearchParams(location.search).has('path');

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
  // Đóng trang có chuyển cảnh (rubric 16): giữ trang vừa đóng thêm PAGE_OUT_MS để nét cọ rút về dock. Trong lúc đó trang không nhận
  // chuột/tiêu điểm (`inert`), còn HUD trận, camera và tiêu điểm đã trở về ngay (các effect bên dưới chỉ theo `open`).
  const [leaving, setLeaving] = useState<Page | null>(null);
  // Tính NGAY trong lúc render (không qua effect): nếu chờ effect thì có một khung trang bị gỡ rồi mới hiện lại, nháy.
  const [lastPage, setLastPage] = useState<Page>(page);
  if (page !== lastPage) {
    setLastPage(page);
    const animate = page === 'home' && lastPage !== 'home' && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    setLeaving(animate ? lastPage : null);
  }
  useEffect(() => {
    if (leaving === null) return;
    const id = window.setTimeout(() => setLeaving(null), PAGE_OUT_MS);
    return () => window.clearTimeout(id);
  }, [leaving]);
  /** Trang đang vẽ: trang mở, hoặc trang vừa đóng trong lúc chuyển cảnh. */
  const shown: Page = open ? page : (leaving ?? 'home');
  const out = !open && leaving !== null;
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
  const title: Record<string, string> = { cultivate: term('cultivate'), challenge: term('challenge'), forge: term('forge'), shop: term('shop'), stage: term('trial'), settings: term('settings') };

  return (
    <div className={['idle-ui idle-app', open ? 'idle-app--open' : '', lab ? 'idle-app--lab' : ''].filter(Boolean).join(' ')} data-testid="idle-shell">
      <LinkBanner api={api} />
      <header className="idle-top">
        <InkIconButton icon="gear" label={term('settings')} onClick={() => setPage('settings')} />
        <span title={`${realmName(v.level)} · ${I('up.level', { n: v.level })}`}>
          <InkRing size={44}>{v.level}</InkRing>
        </span>
        <CurrencyPill icon="stone" label={I('hdr.stone')} value={fmt(v.linhThach)} amount={v.linhThach} format={fmt} onPlus={() => setPage('stage')} plusLabel={I('plus.label')} />
        {api.arena && <CurrencyPill icon="dao" label={term('arenaCoin')} value={fmt(v.ores['dao_bai'] ?? 0)} amount={v.ores['dao_bai'] ?? 0} format={fmt} onPlus={() => setPage('challenge')} plusLabel={I('plus.label')} />}
        <span className="idle-top-grow" />
        <span className="idle-top-lc" title={I('hdr.lc')}>
          {I('hdr.lc')} <b data-testid="idle-lc">{fmt(v.lc.lc)}</b>
        </span>
      </header>
      {page === 'home' && <HomeSide api={api} onOpenStage={() => setPage('stage')} onOpenLab={labOk ? () => setLab(true) : undefined} />}
      {(open || out) && <div className={out ? 'idle-scrim is-leaving' : 'idle-scrim'} onClick={close} aria-hidden="true" />}
      {(open || out) && (
        <section ref={pageRef} className={out ? 'idle-page is-leaving' : 'idle-page'} tabIndex={-1} aria-label={title[shown] ?? ''} data-testid={'idle-page-' + shown} inert={out || undefined}>
          <div className="idle-page-h">
            <b>{title[shown]}</b>
            {/* Trang đang mở: toast nhắc việc hiện ở khoảng trống giữa thanh tiêu đề, KHÔNG nằm trên dock (ở đó nó đè lên nút hành động dính đáy của trang và nuốt cú bấm). */}
            {open && <TmToasts items={toasts} onPick={pickToast} />}
            <InkIconButton icon="close" label={I('page.close')} size={32} onClick={close} />
          </div>
          {/* key theo trang: đổi tab thì ruột trang dựng lại để chuyển cảnh `idle-rise-in` chạy lại (khung giữ nguyên) */}
          <div className="idle-body" key={shown}>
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
              <SettingsScreen
                api={api}
                onOpenLab={
                  labOk
                    ? () => {
                        setPage('home');
                        setLab(true);
                      }
                    : undefined
                }
              />
            )}
          </div>
        </section>
      )}
      <footer className="idle-dock">
        {!open && <TmToasts items={toasts} onPick={pickToast} />}
        {ore && <ThanhKhoang name={oreName(ore.ore)} have={ore.have} need={ore.need} ready={ore.ready && prefs.dots.forge} readyLabel={I('ore.ready')} onClick={() => setPage('forge')} />}
        <BrushTabBar tabs={tabs} value={active} onChange={goTab} label={I('nav')} />
      </footer>
      {lab && (
        <Suspense fallback={null}>
          <LabOverlay onClose={closeLab} />
        </Suspense>
      )}
      {choosing && <PathPicker api={api} current={v.path} onDone={() => setPicked(true)} />}
      <BattleHud api={api} variant="home" />
      {report && (
        <Harvest
          report={report}
          onClose={() => {
            setReport(null);
            api.ackHarvest?.();
          }}
        />
      )}
    </div>
  );
}
