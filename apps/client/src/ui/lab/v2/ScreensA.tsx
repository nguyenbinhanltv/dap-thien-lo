import { useEffect, useMemo, useState } from 'react';
import { ITEMS, MONSTERS, SETS, OUTFITS, SKILL, itemName, itemTier, monsterName, skillName, t } from '@dtl/content';
import { Game } from '../../../game/engine';
import { gmStateNow, gmStateSub } from '../../../game/debug/gmRpc';
import { Badge } from '../../u2';
import { Segmented } from '../../u2/win';
import { CharPreview3D } from '../../CharPreview3D';
import { GmBtn } from '../GmBtn';
import { labPalette } from '../LabPalette';
import { palEntries, palSearch, type PalEntry } from '../palette';
import { labGm } from '../labFbStore';
import { Act, Find, L, Sec } from './Common';
import { matchAll } from './model';
import { type Screen, lab2Screen } from './nav';

const GROUPS: { screen: Screen; key: string }[] = [
  { screen: 'auto', key: 'auto' },
  { screen: 'build', key: 'build' },
  { screen: 'set', key: 'set' },
  { screen: 'spawn', key: 'spawn' },
  { screen: 'time', key: 'time' },
  { screen: 'room', key: 'room' },
  { screen: 'log', key: 'log' },
  { screen: 'kit', key: 'kit' },
];

/** S1 · Trung tâm: tìm lệnh ngay trong màn (không phải mở bảng thứ hai) + thẻ nhóm. */
export function Hub() {
  const [q, setQ] = useState('');
  const entries = useMemo(() => palEntries(), []);
  const found: PalEntry[] = q.trim() ? palSearch(q, entries, new Set(), [], 6) : [];
  return (
    <>
      <Find value={q} onChange={setQ} label={L('hub.find')} testId="lab2-hub-find" />
      {found.length > 0 && (
        <ul className="lab2-list" data-testid="lab2-hub-results">
          {found.map((e) => (
            <li key={e.key}>
              <button
                type="button"
                className="lab2-row"
                // Lệnh cố định chạy ngay; lệnh có tham số mở biểu mẫu của palette (một nguồn với Ctrl+K).
                onClick={() => (e.quick ? void labGm(e.quick) : labPalette(true))}
              >
                <b>{e.label}</b>
                <i>{e.groupLabel}</i>
              </button>
            </li>
          ))}
        </ul>
      )}
      <Sec title={L('hub.groups')}>
        <div className="lab2-cards">
          {GROUPS.map((g) => (
            <button key={g.key} type="button" className="lab2-card" data-go={g.screen} onClick={() => lab2Screen(g.screen)}>
              <b>{L('hub.' + g.key)}</b>
              <i>{L('hub.' + g.key + '_d')}</i>
            </button>
          ))}
        </div>
      </Sec>
      <div className="lab2-row-btns">
        <Act onClick={() => labPalette(true)}>{L('hub.palette')}</Act>
        <GmBtn cmd="labreset">{t('ui.gm.lab.reset')}</GmBtn>
        <GmBtn cmd="dvt">{t('ui.gm.lab.enter')}</GmBtn>
      </div>
    </>
  );
}

type SetMode = 'skill' | 'outfit' | 'weapon';
const WEAPONS = ITEMS.filter((i) => i.kind === 'weapon')
  .sort((a, b) => itemTier(a.id) - itemTier(b.id) || (a.reqLevel ?? 1) - (b.reqLevel ?? 1))
  .map((i) => ({ id: i.id, label: itemName(i.id), tier: itemTier(i.id) }));
const SKILLS = [...SKILL.values()].map((s) => ({ id: s.id, label: skillName(s.id), kind: s.kind as string, unlock: s.unlock }));
const OUTFIT_IDS = [...new Set([...SETS.map((s) => s.id), ...Object.keys(OUTFITS)])].map((id) => ({ id, label: t('set.' + id + '.name') }));
const SHOWN = 36;

/** S2 · Bộ chuyển Asset/Skill: lưới thẻ có tìm không dấu, lọc theo loại, xem trước 3D khi chọn trang phục. */
export function SetPicker() {
  const [mode, setMode] = useState<SetMode>('skill');
  const [q, setQ] = useState('');
  const [kind, setKind] = useState('');
  const [sel, setSel] = useState('');
  const [gender, setGender] = useState<'m' | 'f'>('m');
  const kinds = useMemo(() => [...new Set(SKILLS.map((s) => s.kind))].sort(), []);
  const all: { id: string; label: string; tag?: string; sub?: string }[] =
    mode === 'skill'
      ? SKILLS.filter((s) => !kind || s.kind === kind).map((s) => ({ id: s.id, label: s.label, tag: s.kind, sub: 'NK ' + s.unlock }))
      : mode === 'outfit'
        ? OUTFIT_IDS
        : WEAPONS.map((w) => ({ id: w.id, label: w.label, sub: 'T' + w.tier }));
  const list = matchAll(all, q, (x) => `${x.id} ${x.label}`);
  const cur = list.some((x) => x.id === sel) ? sel : (list[0]?.id ?? '');
  const apply = () => {
    if (!cur) return;
    void labGm(mode === 'skill' ? `learn ${cur} 5` : mode === 'outfit' ? `outfit ${cur} ${gender}` : `weapon ${cur}`);
  };
  return (
    <>
      <Segmented
        label={L('set.mode')}
        value={mode}
        onChange={(m) => {
          setMode(m);
          setSel('');
          setKind('');
        }}
        options={[
          { value: 'skill', label: L('set.skill') },
          { value: 'outfit', label: L('set.outfit') },
          { value: 'weapon', label: L('set.weapon') },
        ]}
      />
      <Find value={q} onChange={setQ} label={L('find')} testId="lab2-set-find" />
      {mode === 'skill' && (
        <label className="lab2-find">
          <span>{L('set.kind')}</span>
          <select value={kind} onChange={(e) => setKind(e.target.value)} onKeyDown={(e) => e.stopPropagation()}>
            <option value="">{L('set.all')}</option>
            {kinds.map((k) => (
              <option key={k} value={k}>
                {k}
              </option>
            ))}
          </select>
        </label>
      )}
      <div className="lab2-split">
        <ul className="lab2-grid" data-testid="lab2-set-grid">
          {list.slice(0, SHOWN).map((x) => (
            <li key={x.id}>
              <button type="button" className="lab2-tile" aria-pressed={x.id === cur} title={x.id} onClick={() => setSel(x.id)}>
                <b>{x.label}</b>
                <span>
                  {x.tag && <Badge tone="ngoc">{x.tag}</Badge>} {x.sub}
                </span>
              </button>
            </li>
          ))}
          {list.length > SHOWN && <li className="lab2-more">{L('more', { n: list.length - SHOWN })}</li>}
        </ul>
        {mode === 'outfit' && Game.current && (
          <div className="lab2-preview" data-testid="lab2-set-preview">
            <CharPreview3D
              testId="lab2-char-preview"
              look={() => ({ ...Game.current!.ents.localLookNow(), set: cur || undefined, g: gender })}
              deps={[cur, gender]}
            />
            <p>{L('set.rotate')}</p>
          </div>
        )}
      </div>
      <div className="lab2-row-btns">
        {mode === 'outfit' && (
          <Segmented
            label={t('ui.gm.gender')}
            value={gender}
            onChange={setGender}
            options={[
              { value: 'm', label: t('ui.gm.gender.m') },
              { value: 'f', label: t('ui.gm.gender.f') },
            ]}
          />
        )}
        <Act primary disabled={!cur} onClick={apply}>
          {L('set.apply')}
        </Act>
        {mode === 'outfit' && <GmBtn cmd="outfit off">{t('ui.gm.outfit_off')}</GmBtn>}
      </div>
    </>
  );
}

const COUNTS = [1, 5, 10, 20];
/** S3 · Gọi quái: tìm + chọn trong MỘT danh sách, số lượng, công tắc khóa máu/đứng yên/bất tử đọc từ trạng thái server. */
export function Spawner() {
  const [q, setQ] = useState('');
  const [sel, setSel] = useState('');
  const [n, setN] = useState(1);
  const [st, setSt] = useState(gmStateNow());
  useEffect(() => gmStateSub(setSt), []);
  const list = matchAll(MONSTERS, q, (m) => `${m.id} ${monsterName(m.id)}`);
  const cur = list.some((m) => m.id === sel) ? sel : (list[0]?.id ?? '');
  const sw = (on: boolean | undefined) => (on ? L('on') : L('off'));
  return (
    <>
      <Find value={q} onChange={setQ} label={L('find')} testId="lab2-spawn-find" />
      <ul className="lab2-list" data-testid="lab2-spawn-list">
        {list.slice(0, 8).map((m) => (
          <li key={m.id}>
            <button type="button" className="lab2-row" aria-pressed={m.id === cur} onClick={() => setSel(m.id)}>
              <b>{monsterName(m.id)}</b>
              <i>{m.boss ? L('spawn.boss') : m.elite ? L('spawn.elite') : m.id}</i>
            </button>
          </li>
        ))}
        {list.length === 0 && <li className="lab2-more">{L('none')}</li>}
      </ul>
      <Segmented label={t('ui.gm.spawn_n')} value={n} onChange={setN} options={COUNTS.map((v) => ({ value: v, label: String(v) }))} />
      <div className="lab2-row-btns">
        <Act primary disabled={!cur} onClick={() => void labGm(`spawn ${cur} ${n}`)}>
          {t('ui.debug.spawn_btn')}
        </Act>
        <GmBtn cmd="spawn clear">{t('ui.gm.spawn_clear')}</GmBtn>
        <GmBtn cmd="killall">{t('ui.debug.killall')}</GmBtn>
      </div>
      <div className="lab2-row-btns" role="group" aria-label={L('spawn.state')}>
        <GmBtn cmd="lockhp">{L('spawn.lockhp', { s: sw(st?.lockhp) })}</GmBtn>
        <GmBtn cmd="freeze">{L('spawn.freeze', { s: sw(st?.freeze) })}</GmBtn>
        <GmBtn cmd="god">{L('spawn.god', { s: sw(st?.god) })}</GmBtn>
      </div>
    </>
  );
}
