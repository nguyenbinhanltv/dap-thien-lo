import { useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { t } from '@dtl/content';
import { TmIcon, type TmIconName } from '../../u2/tm';
import { libReady, moduleLabel, type DvModule } from '../../../game/dienvo/modules';
import {
  charNodeOf,
  groupItems,
  groupPath,
  libFavKey,
  libRows,
  loadOpen,
  saveOpen,
  selKey,
  type DvLibrary,
  type LibGroup,
  type LibItem,
  type LibRow,
} from '../../../game/dienvo/library';
import { favLoad, favToggle, histLoad } from '../../../game/dienvo/palette';
import { dvSelection, type DvKind, type DvSel } from '../../../game/dienvo/selection';
import { DvIco, InkBamboo, InkMountains, TitleWash } from './Deco';
import { InkArt } from './DecoArt';

const ICON: Record<DvKind, TmIconName> = { scene: 'thi', skill: 'sword', char: 'user', clip: 'scroll', monster: 'stone', boss: 'boss', item: 'bp' };

const rowKey = (r: LibRow): string => (r.t === 'g' ? `g/${r.g.key}` : `i/${r.g.key}/${r.it.key}`);
/** Icon dòng nhóm: nút có nhóm con (nhân vật) → nhân vật; còn lại theo loại của mục đầu tiên. */
const groupKind = (g: LibGroup): DvKind | undefined => (g.groups?.length ? 'char' : g.items[0]?.kind);
const groupIcon = (g: LibGroup) => {
  const k = groupKind(g);
  return k ? <TmIcon name={ICON[k]} size={16} /> : null;
};
/** Thụt lề theo cấp (CSS `--dv-d`, shell.css). */
const depthStyle = (d: number): CSSProperties => ({ '--dv-d': d }) as CSSProperties;

/**
 * Cột trái Thư viện (DV2-0b): cây đối tượng của mô-đun đang chọn (dữ liệu thật, `game/dienvo/library.ts`), ô tìm không dấu (dùng chung `palette.ts`),
 * ★ yêu thích + Gần đây (kho chung với palette). Cây nhiều cấp (Nhân vật: nhân vật → nhóm clip → clip, có số đếm mỗi cấp). Bàn phím: ↑/↓ (Home/End)
 * chọn dòng; → mở nhóm, đã mở thì xuống dòng con đầu; ← gập nhóm, đã gập (hoặc đang ở mục) thì về nhóm cha; Enter chọn mục / gập-mở nhóm.
 * Phím chỉ bắt khi tiêu điểm ở cây hoặc ô tìm (không đụng phím 1–4 ô chiêu của Chơi tay). Bấm mục = `pick` (đặt `dvSelection`; cảnh thì áp luôn);
 * mục đang chọn viền kim tuyến. Đang tìm: nhánh có mục khớp tự mở hết.
 */
export function Library({ mod, lib, pick }: { mod: DvModule; lib: DvLibrary; pick: (it: LibItem) => void }) {
  const [q, setQ] = useState('');
  const [open, setOpen] = useState<Set<string>>(() => loadOpen(lib, dvSelection.get()));
  const [fav, setFav] = useState<string[]>(favLoad);
  const [hist, setHist] = useState<string[]>(histLoad);
  const [sel, setSel] = useState<DvSel | null>(dvSelection.get);
  const [cur, setCur] = useState(0);
  const tree = useRef<HTMLDivElement>(null);
  useEffect(
    () =>
      dvSelection.on((s) => {
        setSel(s);
        // gần đây đổi khi chọn (palette / __dienvo.select cũng đi qua pickItem)
        setHist(histLoad());
      }),
    [],
  );
  useEffect(() => {
    setCur(0);
  }, [mod, q]);
  const groups = lib[mod];
  const rows = useMemo(() => libRows(groups, q, open, fav, hist), [groups, q, open, fav, hist]);
  const selK = sel ? selKey(sel) : '';
  const at = Math.min(cur, Math.max(0, rows.length - 1));
  useEffect(() => {
    tree.current?.querySelector(`[data-row="${at}"]`)?.scrollIntoView?.({ block: 'nearest' });
  }, [at]);

  const toggle = (k: string, v?: boolean): void => {
    const n = new Set(open);
    if (v ?? !n.has(k)) n.add(k);
    else n.delete(k);
    setOpen(n);
    saveOpen(n);
  };
  const openAll = (keys: readonly string[]): void => {
    if (keys.every((k) => open.has(k))) return;
    const n = new Set([...open, ...keys]);
    setOpen(n);
    saveOpen(n);
  };
  // chọn từ ngoài (palette, __dienvo.select, Kiểm toàn bộ): mở mọi nhóm tổ tiên của mục rồi cuộn tới viền chọn;
  // chọn một nhân vật (Nhân vật · Kiếm tu / Lâm Thồn) thì mở luôn nút clip của nhân vật đó
  const reveal = useRef(true);
  useEffect(() => {
    reveal.current = true;
    if (!selK || q) return;
    const path = groupPath(groups, selK);
    openAll(mod === 'char' && sel?.kind === 'char' ? [...path, charNodeOf(sel)] : path);
    // chỉ khi đổi lựa chọn / mô-đun (gập/mở tay thì không kéo về)
  }, [selK, mod]);
  useEffect(() => {
    const el = tree.current?.querySelector('[aria-selected="true"]');
    if (!reveal.current || !el) return;
    reveal.current = false;
    el.scrollIntoView?.({ block: 'nearest' });
  }, [rows]);

  const choose = (it: LibItem): void => {
    pick(it);
    setHist(histLoad());
  };
  const star = (it: LibItem): void => setFav(favToggle(libFavKey(it)));

  const onTreeKey = (e: KeyboardEvent): void => {
    const r = rows[at];
    let used = true;
    if (e.key === 'ArrowDown') setCur(Math.min(rows.length - 1, at + 1));
    else if (e.key === 'ArrowUp') setCur(Math.max(0, at - 1));
    else if (e.key === 'Home') setCur(0);
    else if (e.key === 'End') setCur(rows.length - 1);
    else if (e.key === 'ArrowRight' && r?.t === 'g') {
      // nhóm gập: mở; đã mở (hoặc đang tìm: mở sẵn): xuống dòng con đầu
      if (!r.open && !q) toggle(r.g.key, true);
      else if (rows[at + 1]?.parent === r.g.key) setCur(at + 1);
    } else if (e.key === 'ArrowLeft' && r) {
      // nhóm đang mở: gập (đang tìm thì không gập); mục hoặc nhóm đã gập: về dòng nhóm cha
      if (r.t === 'g' && r.open && !q) toggle(r.g.key, false);
      else if (r.parent) setCur(rows.findIndex((x) => x.t === 'g' && x.g.key === r.parent));
    } else if (e.key === 'Enter' && r) {
      if (r.t === 'i') choose(r.it);
      else if (!q) toggle(r.g.key);
    } else used = false;
    if (used) {
      e.preventDefault();
      e.stopPropagation();
    }
  };
  const onSearchKey = (e: KeyboardEvent): void => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setCur(rows.findIndex((x) => x.t === 'i') >= 0 ? rows.findIndex((x) => x.t === 'i') : 0);
      tree.current?.focus();
    } else if (e.key === 'Enter') {
      const first = rows.find((x) => x.t === 'i');
      if (first?.t === 'i') choose(first.it);
    } else if (e.key === 'Escape') setQ('');
    else return;
    e.stopPropagation();
  };

  const ready = libReady(mod);
  const total = groups.reduce((n, g) => n + groupItems(g).length, 0);
  return (
    <aside className="dv-lib dv-col" aria-label={t('dienvo.lib.title')} data-testid="dienvo-lib">
      <InkArt id="mountains" artClass="dv-lib-mtn-art" fallback={<InkMountains className="dv-deco dv-lib-mtn" seed={33} />} />
      <InkArt id="bamboo" artClass="dv-lib-bamboo-art" fallback={<InkBamboo className="dv-deco dv-lib-bamboo" />} />
      <h3 className="dv-col-h">
        <TitleWash className="dv-col-wash" />
        <span className="dv-col-t">{t('dienvo.lib.title')}</span>
        <span className="dv-col-sub">{moduleLabel(mod)}</span>
        {ready && <span className="dv-lib-n">{total}</span>}
        {/* thêm / nhân bản / xóa mục: chưa có (dữ liệu sống là DV2-2) → khóa mờ */}
        <span className="dv-col-acts" role="group" aria-label={t('dienvo.lib.acts')}>
          {([
            ['plus', t('dienvo.lib.act_plus')],
            ['copy', t('dienvo.lib.act_copy')],
            ['trash', t('dienvo.lib.act_trash')],
          ] as const).map(([k, name]) => (
            <button key={k} type="button" className="dv-icob dv-icob-s" disabled data-soon="true" title={t('dienvo.bar.soon_of', { name })} aria-label={name}>
              <DvIco name={k} size={15} />
            </button>
          ))}
        </span>
      </h3>
      <div className="dv-search-w">
        <DvIco name="search" size={14} />
        <input
          className="dv-search"
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={onSearchKey}
          placeholder={t('dienvo.lib.search')}
          aria-label={t('dienvo.lib.search')}
          aria-controls="dv-lib-tree"
          data-testid="dienvo-lib-search"
        />
        {q && (
          <button type="button" className="dv-search-x" onClick={() => setQ('')} aria-label={t('dienvo.lib.clear')} title={t('dienvo.lib.clear')}>
            <DvIco name="clear" size={14} />
          </button>
        )}
      </div>
      {!ready ? (
        <div className="dv-col-body">
          <p className="dv-soon" data-testid="dienvo-lib-soon">
            {t('dienvo.lib.soon', { name: moduleLabel(mod) })}
          </p>
        </div>
      ) : (
        <div
          ref={tree}
          id="dv-lib-tree"
          className="dv-lib-tree"
          role="tree"
          tabIndex={0}
          aria-label={moduleLabel(mod)}
          aria-activedescendant={rows.length ? `dv-lib-r${at}` : undefined}
          onKeyDown={onTreeKey}
          data-testid="dienvo-lib-tree"
        >
          {rows.map((r, i) =>
            r.t === 'g' ? (
              <div
                key={rowKey(r)}
                id={`dv-lib-r${i}`}
                data-row={i}
                role="treeitem"
                aria-expanded={r.open}
                aria-level={r.depth + 1}
                className="dv-lib-g"
                style={depthStyle(r.depth)}
                data-cur={i === at}
                data-sub={r.depth > 0}
                onClick={() => {
                  setCur(i);
                  if (!q) toggle(r.g.key);
                }}
                data-testid={`dienvo-lib-g-${r.g.key}`}
              >
                <span className="dv-lib-chev" aria-hidden="true">
                  <DvIco name={r.open ? 'down' : 'right'} size={12} />
                </span>
                {/* nút nhân vật (có nhóm con): icon nhân vật; nhóm con: không icon (dòng mục đã có) */}
                {r.depth === 0 && groupIcon(r.g)}
                <span className="dv-lib-gl">{r.g.label}</span>
                <span className="dv-lib-n">{r.n}</span>
              </div>
            ) : (
              <div
                key={rowKey(r)}
                id={`dv-lib-r${i}`}
                data-row={i}
                role="treeitem"
                aria-level={r.depth + 1}
                aria-selected={r.it.key === selK}
                className="dv-lib-i"
                style={depthStyle(r.depth)}
                data-cur={i === at}
                data-kind={r.it.kind}
                onClick={() => {
                  setCur(i);
                  choose(r.it);
                }}
                title={r.it.sub ? `${r.it.id} — ${r.it.sub}` : r.it.id}
                data-testid="dienvo-lib-item"
                data-key={r.it.key}
              >
                <TmIcon name={ICON[r.it.kind]} size={14} />
                <span className="dv-lib-l">
                  {r.it.label}
                  {r.it.sub && <small>{r.it.sub}</small>}
                </span>
                {r.it.meta && <span className="dv-lib-meta">{r.it.meta}</span>}
                <button
                  type="button"
                  className="dv-lib-star"
                  tabIndex={-1}
                  aria-pressed={fav.includes(libFavKey(r.it))}
                  aria-label={t('dienvo.pal.fav')}
                  onClick={(ev) => {
                    ev.stopPropagation();
                    star(r.it);
                  }}
                >
                  {fav.includes(libFavKey(r.it)) ? '★' : '☆'}
                </button>
              </div>
            ),
          )}
          {rows.length === 0 && (
            <p className="dv-lib-none" data-testid="dienvo-lib-none">
              {t('dienvo.pal.none')}
            </p>
          )}
        </div>
      )}
    </aside>
  );
}
