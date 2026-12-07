import { useEffect, useMemo, useRef, useState } from 'react';
import { t } from '@dtl/content';
import type { DienVoCtx } from '../../game/dienvo/mount';
import { FLAGS } from '../../base/flags';
import { DV_ARENAS, loadCatalog, skillIds } from '../../game/dienvo/scene';
import { DV_RATES } from '../../game/dienvo/transport';
import { DV_CAM_MODES } from '../../game/dienvo/camera';
import { DV_MODULES, DV_SECTIONS, moduleLabel, sectionLabel } from '../../game/dienvo/modules';
import { copyShare } from './share';
import { favLoad, favToggle, histLoad, histPush, order, search, type PalEntry } from '../../game/dienvo/palette';
import { allItems, libFavKey, pickItem } from '../../game/dienvo/library';

const arenaLabel = (a: string): string =>
  a === 'dummy' ? t('dienvo.arena.dummy') : a === 'stage' ? t('dienvo.arena.stage') : a === 'monster' ? t('dienvo.arena.monster') : a === 'boss' ? t('dienvo.arena.boss') : a === 'tower' ? t('dienvo.arena.tower') : a === 'action' ? t('dienvo.arena.action') : t('dienvo.arena.pvp');
const camLabel = (m: string): string => (m === 'overview' ? t('dienvo.cam.overview') : m === 'director' ? t('dienvo.cam.director') : t('dienvo.cam.free'));

/** Dựng toàn bộ mục của palette từ dữ liệu (chiêu, quái) và trạng thái phòng tập (clip, đấu trường, thời gian, camera). */
async function buildEntries(ctx: DienVoCtx): Promise<PalEntry[]> {
  const gChieu = t('dienvo.pal.g_skill');
  const gQuai = t('dienvo.pal.g_monster');
  const gClip = t('dienvo.pal.g_clip');
  const gCanh = t('dienvo.pal.g_scene');
  const gLenh = t('dienvo.pal.g_cmd');
  // `/dienvo?gm=1`: sân khấu phát trận của server, không được đổi bằng kịch bản cục bộ (Scene.apply ghi đè stage.next)
  const GM = FLAGS.dienvoGm;
  const cat = await loadCatalog();
  const { path, level } = ctx.scene.s;
  const out: PalEntry[] = [];
  // DV2-0a: chuyển mô-đun của vỏ, mở mục của Thanh tra (= thẻ cũ Đ2) + chia sẻ kịch bản
  for (const k of DV_MODULES) out.push({ key: `mod:${k}`, group: t('dienvo.pal.g_mod'), label: moduleLabel(k), hay: k, run: () => ctx.shell.setMod(k) });
  for (const k of DV_SECTIONS) out.push({ key: `sec:${k}`, group: t('dienvo.pal.g_sec'), label: sectionLabel(k), hay: k, run: () => ctx.shell.openSec(k) });
  if (!GM) out.push({ key: 'cmd:share', group: gLenh, label: t('dienvo.share.btn'), run: () => void copyShare(ctx) });
  if (!GM) for (const id of await skillIds(path, level)) out.push({ key: `skill:${id}`, group: gChieu, label: t(`skill.${id}.name`), hay: id, run: () => void ctx.scene.set({ arena: 'dummy', skill: id }) });
  if (!GM) for (const m of cat.monsters) out.push({ key: `mon:${m.id}`, group: gQuai, label: t(`mon.${m.id}`), hay: m.id, run: () => void ctx.scene.set({ arena: 'monster', monster: m.id }) });
  if (!GM) for (const a of DV_ARENAS) out.push({ key: `arena:${a}`, group: gCanh, label: arenaLabel(a), run: () => void ctx.scene.set({ arena: a }) });
  // DV2-0b: mọi mục của Thư viện (chung nguồn `ctx.lib`; chọn = như bấm ở Thư viện, khóa ★/gần đây chung)
  for (const { mod, item } of allItems(ctx.lib))
    out.push({ key: libFavKey(item), group: `${t('dienvo.lib.title')} · ${moduleLabel(mod)}`, label: item.label, hay: `${item.hay} ${item.sub}`, run: () => void pickItem(ctx, item) });
  for (const c of ctx.anim.clips()) out.push({ key: `clip:${c.name}`, group: gClip, label: c.name, run: () => void ctx.anim.hold(c.name, 0, true) });
  out.push({ key: 'cmd:pause', group: gLenh, label: t('dienvo.time.pause') + ' / ' + t('dienvo.time.play'), run: () => ctx.time.toggle() });
  out.push({ key: 'cmd:step', group: gLenh, label: t('dienvo.time.step1'), run: () => ctx.time.step(1) });
  if (ctx.time.restartable) out.push({ key: 'cmd:restart', group: gLenh, label: t('dienvo.time.restart'), run: () => void ctx.time.restart() });
  for (const r of DV_RATES) out.push({ key: `cmd:rate${r}`, group: gLenh, label: `${t('dienvo.time.title')} ${Math.round(r * 100)}%`, run: () => ctx.time.setRate(r) });
  for (const m of DV_CAM_MODES) out.push({ key: `cmd:cam${m}`, group: gLenh, label: `${t('dienvo.cam.title')}: ${camLabel(m)}`, run: () => ctx.cam.set(m) });
  return out;
}

/** Palette Ctrl/⌘+K: ô tìm (không dấu), ↑/↓ chọn, Enter chạy, Esc đóng, ★ yêu thích; mục gần đây và yêu thích lên đầu. */
export function Palette({ ctx }: { ctx: DienVoCtx }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [all, setAll] = useState<PalEntry[]>([]);
  const [sel, setSel] = useState(0);
  const [fav, setFav] = useState<string[]>(favLoad);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        e.stopPropagation();
        setOpen((o) => !o);
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);
  useEffect(() => {
    if (!open) return;
    setQ('');
    setSel(0);
    setFav(favLoad());
    void buildEntries(ctx).then(setAll);
    window.setTimeout(() => input.current?.focus(), 0);
  }, [open, ctx]);
  const rows = useMemo(() => (q.trim() ? search(all, q) : order(all, fav, histLoad()).slice(0, 40)), [all, q, fav]);
  if (!open) return null;
  const run = (e: PalEntry | undefined): void => {
    if (!e) return;
    histPush(e.key);
    e.run();
    setOpen(false);
  };
  const onKey = (e: React.KeyboardEvent): void => {
    e.stopPropagation();
    if (e.key === 'Escape') setOpen(false);
    else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSel((s) => Math.min(rows.length - 1, s + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSel((s) => Math.max(0, s - 1));
    } else if (e.key === 'Enter') run(rows[sel]);
  };
  return (
    <div className="dv-pal" role="dialog" aria-label={t('dienvo.pal.title')} data-testid="dienvo-pal" onKeyDown={onKey}>
      <input ref={input} className="dv-pal-in" value={q} placeholder={t('dienvo.pal.placeholder')} onChange={(e) => { setQ(e.target.value); setSel(0); }} data-testid="dienvo-pal-input" />
      <ul className="dv-pal-list" role="listbox">
        {rows.map((e, i) => (
          <li key={e.key} role="option" aria-selected={i === sel} data-sel={i === sel} onMouseEnter={() => setSel(i)} onClick={() => run(e)}>
            <button type="button" className="dv-pal-fav" aria-label={t('dienvo.pal.fav')} onClick={(ev) => { ev.stopPropagation(); setFav(favToggle(e.key)); }}>
              {fav.includes(e.key) ? '★' : '☆'}
            </button>
            <span className="dv-pal-g">{e.group}</span>
            <span>{e.label}</span>
          </li>
        ))}
        {rows.length === 0 && <li className="dv-pal-none">{t('dienvo.pal.none')}</li>}
      </ul>
    </div>
  );
}
