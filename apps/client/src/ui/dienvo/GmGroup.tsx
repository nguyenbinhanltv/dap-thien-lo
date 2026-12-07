import { useState } from 'react';
import { t } from '@dtl/content';
import { IDLE_BOSSES, IDLE_ORES, IDLE_STAGES } from '@dtl/content/idle';
import { BrushButton } from '../u2/tm';
import { GM_CMDS, gmAvailable, gmSend, type GmCmdDef, type GmResult } from '../../game/dienvo/gm';
import { stageName } from '../idle/common';

/** Nhãn lệnh: khóa i18n literal (content:check không thấy khóa dựng động theo id lệnh thiếu dấu chấm). */
const cmdLabel = (c: string): string =>
  c === 'level'
    ? t('dienvo.gm.c_level')
    : c === 'gold'
      ? t('dienvo.gm.c_gold')
      : c === 'ore'
        ? t('dienvo.gm.c_ore')
        : c === 'stage'
          ? t('dienvo.gm.c_stage')
          : c === 'boss'
            ? t('dienvo.gm.c_boss')
            : c === 'tower'
              ? t('dienvo.gm.c_tower')
              : c === 'herb'
                ? t('dienvo.gm.c_herb')
                : c === 'shard'
                  ? t('dienvo.gm.c_shard')
                  : c === 'tinvat'
                    ? t('dienvo.gm.c_tinvat')
                    : c === 'pvp'
                      ? t('dienvo.gm.c_pvp')
                      : t('dienvo.gm.c_friend');

const errLabel = (e: string): string => (e === 'n_range' ? t('dienvo.gm.e_n_range') : e === 'id_required' ? t('dienvo.gm.e_id') : e === 'gm_off' ? t('dienvo.gm.e_off') : e === 'no_channel' ? t('dienvo.gm.e_channel') : `${t('dienvo.gm.e_other')}: ${e}`);

/** Nhóm GM (chỉ khi `/dienvo?gm=1` nối server thật có `IDLE_DEV_GM=1`): server quyết định, ghi sổ cái kind `gm`; UI chỉ gửi ý định. */
export function GmGroup() {
  const [def, setDef] = useState<GmCmdDef>(GM_CMDS[0]!);
  const [n, setN] = useState(def.def);
  const [id, setId] = useState('');
  const [res, setRes] = useState<GmResult | null>(null);
  const [busy, setBusy] = useState(false);
  const pick = (cmd: string): void => {
    const d = GM_CMDS.find((c) => c.cmd === cmd)!;
    setDef(d);
    setN(d.def);
    setId(d.id === 'ore' ? (IDLE_ORES[0]?.id ?? '') : d.id === 'stage' ? (IDLE_STAGES[0]?.id ?? '') : d.id === 'boss' ? (IDLE_BOSSES[0]?.id ?? '') : '');
    setRes(null);
  };
  const run = async (): Promise<void> => {
    setBusy(true);
    setRes(await gmSend(def, n, id));
    setBusy(false);
  };
  if (!gmAvailable()) {
    return (
      <section className="dv-group" data-testid="dienvo-gm">
        <h4>{t('dienvo.gm.title')}</h4>
        <p className="dv-hint">{t('dienvo.gm.unavailable')}</p>
      </section>
    );
  }
  const list = def.id === 'ore' ? IDLE_ORES.map((o) => o.id) : def.id === 'stage' ? IDLE_STAGES.map((s) => s.id) : def.id === 'boss' ? IDLE_BOSSES.map((b) => b.id) : [];
  const idLabel = (v: string): string => (def.id === 'stage' ? `${stageName(v)} (${v})` : v);
  return (
    <section className="dv-group" data-testid="dienvo-gm">
      <h4>{t('dienvo.gm.title')}</h4>
      <p className="dv-hint">{t('dienvo.gm.note')}</p>
      <label className="dv-field">
        <span>{t('dienvo.gm.cmd')}</span>
        <select value={def.cmd} onChange={(e) => pick(e.target.value)} data-testid="dienvo-gm-cmd">
          {GM_CMDS.map((c) => (
            <option key={c.cmd} value={c.cmd}>
              {cmdLabel(c.cmd)}
            </option>
          ))}
        </select>
      </label>
      {def.max > 0 && (
        <label className="dv-field">
          <span>{t('dienvo.gm.n')}</span>
          <input type="number" min={def.min} max={def.max} value={n} onChange={(e) => setN(Number(e.target.value))} data-testid="dienvo-gm-n" />
        </label>
      )}
      {def.id && (
        <label className="dv-field">
          <span>{t('dienvo.gm.id')}</span>
          {list.length > 0 ? (
            <select value={id} onChange={(e) => setId(e.target.value)} data-testid="dienvo-gm-id">
              {list.map((v) => (
                <option key={v} value={v}>
                  {idLabel(v)}
                </option>
              ))}
            </select>
          ) : (
            <input type="text" value={id} onChange={(e) => setId(e.target.value)} data-testid="dienvo-gm-id" />
          )}
        </label>
      )}
      <div className="dv-row">
        <BrushButton size="s" variant="gold" disabled={busy} onClick={() => void run()} data-testid="dienvo-gm-send">
          {t('dienvo.gm.send')}
        </BrushButton>
      </div>
      {res && (
        <p className={res.ok ? 'dv-hint' : 'dv-err'} role={res.ok ? 'status' : 'alert'} data-testid="dienvo-gm-res">
          {res.ok ? t('dienvo.gm.ok') : errLabel(res.err)}
        </p>
      )}
    </section>
  );
}
