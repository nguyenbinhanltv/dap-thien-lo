import { useEffect, useState } from 'react';
import { monsterName, t } from '@dtl/content';
import type { GmState } from '@dtl/shared';
import { gmRefreshState, gmRun, gmStateNow, gmStateSub } from '../../game/debug/gmRpc';
import './labfb.css';

const SWITCHES = ['god', 'lockhp', 'phaseLock', 'freeze', 'dummy'] as const;

/**
 * Dải trạng thái thử chiến đấu, đọc từ SERVER (`GmState`), không đoán ở client: đồng hồ DPS đang đo + số liệu, boss/hình nộm đang có (pha, máu),
 * các công tắc đang bật (bất tử, khóa máu, khóa pha, đóng băng, hình nộm) và chiêu đang lặp. Làm mới 2 giây một lần khi nhóm đang mở.
 */
export function CombatStatus() {
  const [st, setSt] = useState<GmState | null>(gmStateNow());
  const [dps, setDps] = useState('');
  useEffect(() => {
    let live = true;
    const off = gmStateSub(setSt);
    const tick = async () => {
      try {
        const s = await gmRefreshState();
        if (!live) return;
        if (s?.meter) {
          const m = await gmRun(['dps']);
          if (live && m.ok) setDps(m.m[0] ?? '');
        } else setDps('');
      } catch {
        /* không phải tài khoản thử / chưa vào phòng: dải báo "chưa có trạng thái" */
      }
    };
    void tick();
    const id = window.setInterval(() => void tick(), 2000);
    return () => {
      live = false;
      window.clearInterval(id);
      off();
    };
  }, []);
  if (!st) return <div className="lab-st lab-st-off">{t('ui.gm.lab.gm.nostate')}</div>;
  const mon = st.spawned[0];
  return (
    <div className="lab-st" data-testid="lab-combat-status">
      <span className="lab-st-chip" data-on={st.meter ? '1' : '0'}>
        {t(st.meter ? 'ui.lab.st.meter_on' : 'ui.lab.st.meter_off')}
      </span>
      {mon && (
        <span className="lab-st-chip" data-on="1">
          {t('ui.lab.st.mon', { name: monsterName(mon.def), phase: mon.phase + 1, hp: Math.round((mon.hp / Math.max(1, mon.mhp)) * 100) })}
        </span>
      )}
      {SWITCHES.filter((k) => st[k]).map((k) => (
        <span key={k} className="lab-st-chip" data-on="1">
          {t('ui.gm.sw.' + k)}
        </span>
      ))}
      {st.loop && (
        <span className="lab-st-chip" data-on="1">
          {t('ui.lab.st.loop', { k: st.loop })}
        </span>
      )}
      {dps && <div className="lab-st-dps mono">{dps}</div>}
    </div>
  );
}
