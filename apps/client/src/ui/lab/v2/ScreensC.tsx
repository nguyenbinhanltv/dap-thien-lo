import { useEffect, useRef, useState } from 'react';
import { MONSTERS, monsterName, realmName, t } from '@dtl/content';
import { Game } from '../../../game/engine';
import { gmRun } from '../../../game/debug/gmRpc';
import { Segmented } from '../../u2/win';
import { GmBtn } from '../GmBtn';
import { labGm } from '../labFbStore';
import { Act, L, MiniBar, Sec, useGame } from './Common';
import { labBus, labEvent, useLabBus } from './labBus';
import { PLAY_SPEEDS, sideHp, waveProgress } from './model';

/** Máu hai phe đọc từ view của phòng (người chơi vs quái) + đỉnh số quái của "đợt" hiện tại (ước tính, không phải logic trận). */
interface Battle {
  ally: ReturnType<typeof sideHp>;
  foe: ReturnType<typeof sideHp>;
  foes: number;
  allies: number;
}
const readBattle = (g: Game): Battle => {
  const al: { hp: number; mhp: number }[] = [];
  const fo: { hp: number; mhp: number }[] = [];
  g.view.players.forEach((p) => al.push({ hp: p.hp, mhp: p.mhp }));
  g.view.monsters.forEach((m) => {
    if (m.hp > 0) fo.push({ hp: m.hp, mhp: m.mhp });
  });
  return { ally: sideHp(al), foe: sideHp(fo), foes: fo.length, allies: al.length };
};

/** Đọc trận ~4 lần/giây, nhớ đỉnh số quái để suy tiến trình đợt; tăng đỉnh/dọn đợt ghi một dòng sự kiện. */
export function useBattle(): { b: Battle | null; peak: number; wave: number } {
  const b = useGame(readBattle, 250);
  const peak = useRef(0);
  const wave = useRef(1);
  const foes = b?.foes ?? 0;
  if (foes > peak.current) peak.current = foes;
  useEffect(() => {
    if (foes === 0 && peak.current > 0) {
      labEvent('wave', L('wave.clear', { n: wave.current }));
      wave.current += 1;
      peak.current = 0;
    }
  }, [foes]);
  return { b, peak: peak.current, wave: wave.current };
}

/** Thanh máu hai phe + tiến trình đợt (chữ + thanh; không dựa vào màu). `compact` dùng trong lớp phủ HUD. */
export function SideBars({ compact }: { compact?: boolean }) {
  const { b, peak, wave } = useBattle();
  const a = b?.ally;
  const f = b?.foe;
  return (
    <div className="lab2-sides" data-testid="lab2-sides" data-compact={compact ? '1' : undefined}>
      <div className="lab2-kv">
        <span>{L('auto.wave', { n: wave })}</span>
        <b>{L('auto.alive', { n: b?.foes ?? 0, peak })}</b>
      </div>
      <MiniBar frac={waveProgress(peak, b?.foes ?? 0)} label={L('auto.wave', { n: wave })} />
      <div className="lab2-kv">
        <span>{L('auto.ally')}</span>
        <b>{a ? `${Math.round(a.hp)} / ${Math.round(a.mhp)}` : '—'}</b>
      </div>
      <MiniBar frac={a?.frac ?? 0} label={L('auto.ally')} />
      <div className="lab2-kv">
        <span>{L('auto.foe')}</span>
        <b>{f ? `${Math.round(f.hp)} / ${Math.round(f.mhp)}` : '—'}</b>
      </div>
      <MiniBar frac={f?.frac ?? 0} label={L('auto.foe')} tone="foe" />
    </div>
  );
}

/** Tốc độ phát x1/x2/x4 (chỉ đổi cách client vẽ: `timeScale`; không gửi gì lên server). */
export function SpeedControl() {
  const speed = useGame((g) => Math.round(g.timeScale * 100), 200) ?? 100;
  const set = (n: number) => {
    if (Game.current) Game.current.timeScale = n / 100;
  };
  return (
    <div className="lab2-row-btns">
      <Segmented label={L('auto.speed')} value={speed} onChange={set} options={PLAY_SPEEDS.map((n) => ({ value: n, label: 'x' + n / 100 }))} />
      <Act pressed={speed === 0} onClick={() => set(speed === 0 ? 100 : 0)}>
        {speed === 0 ? L('tl.play') : L('tl.pause')}
      </Act>
    </div>
  );
}

/** Màn Trận tự động: hai phe, đợt, tốc độ phát, nhật ký sự kiện. Dùng dữ liệu của phòng hiện có (dữ liệu trận tự động thật tới ở P2/P3). */
export function AutoBattle() {
  useLabBus();
  const rows = labBus.events.slice(-8).reverse();
  return (
    <>
      <Sec title={L('auto.title')}>
        <SideBars />
      </Sec>
      <Sec title={L('auto.speed')}>
        <SpeedControl />
      </Sec>
      <Sec title={L('hud.events')}>
        <ol className="lab2-events" data-testid="lab2-auto-events">
          {rows.length === 0 && <li className="lab2-ev-none">{L('hud.none')}</li>}
          {rows.map((e) => (
            <li key={e.at + e.kind + e.note}>
              <time>{(e.at / 1000).toFixed(2)}</time>
              <span>{L('ev.' + e.kind)}</span>
              <i>{e.note}</i>
            </li>
          ))}
        </ol>
      </Sec>
      <p className="lab2-note">{L('auto.note')}</p>
    </>
  );
}

const BRANCHES = ['kiem', 'hophap', 'dansu'] as const;
const LEVELS = [10, 16, 20, 24, 28, 30, 36, 44];
const TRIAL_SEC = 30;

/** Xưởng thử build: chọn nhánh + cảnh giới, "Thử 30 s" = preset + hình nộm + đo DPS bằng các lệnh GM có sẵn, rồi đọc kết quả đo của server. */
export function BuildTrial() {
  const [branch, setBranch] = useState<(typeof BRANCHES)[number]>('kiem');
  const [lv, setLv] = useState(30);
  const [dummy, setDummy] = useState(MONSTERS[0]?.id ?? '');
  const [left, setLeft] = useState(0);
  const [result, setResult] = useState('');
  const timer = useRef<number | null>(null);
  useEffect(() => () => void (timer.current !== null && window.clearInterval(timer.current)), []);
  const run = async () => {
    if (left > 0) return;
    setResult('');
    await labGm(`preset ${branch} ${lv}`);
    await labGm(`dummy ${dummy} ${lv}`);
    await labGm('dps start');
    labEvent('wave', L('trial.start'));
    setLeft(TRIAL_SEC);
    timer.current = window.setInterval(() => {
      setLeft((n) => {
        if (n > 1) return n - 1;
        if (timer.current !== null) window.clearInterval(timer.current);
        timer.current = null;
        void gmRun(['dps'])
          .then((r) => setResult(r.ok ? (r.m[0] ?? '') : (r.e ?? '')))
          .finally(() => void labGm('dps stop'));
        return 0;
      });
    }, 1000);
  };
  return (
    <>
      <Sec title={L('trial.build')}>
        <Segmented
          label={t('ui.gm.branch')}
          value={branch}
          onChange={setBranch}
          options={BRANCHES.map((v) => ({ value: v, label: t('ui.gm.branch.' + v) }))}
        />
        <label className="lab2-find">
          <span>{t('ui.debug.realm')}</span>
          <select value={lv} onChange={(e) => setLv(Number(e.target.value))} onKeyDown={(e) => e.stopPropagation()}>
            {LEVELS.map((v) => (
              <option key={v} value={v}>
                {realmName(v)}
              </option>
            ))}
          </select>
        </label>
        <label className="lab2-find">
          <span>{L('trial.dummy')}</span>
          <select value={dummy} onChange={(e) => setDummy(e.target.value)} onKeyDown={(e) => e.stopPropagation()}>
            {MONSTERS.map((m) => (
              <option key={m.id} value={m.id}>
                {monsterName(m.id)}
              </option>
            ))}
          </select>
        </label>
      </Sec>
      <div className="lab2-row-btns">
        <Act primary disabled={left > 0 || !dummy} onClick={() => void run()}>
          {left > 0 ? L('trial.running', { n: left }) : L('trial.go', { n: TRIAL_SEC })}
        </Act>
        <GmBtn cmd="dps">{t('ui.gm.lab.bal.dps_show')}</GmBtn>
        <GmBtn cmd="dummy off">{t('ui.gm.lab.bal.dummy_off')}</GmBtn>
      </div>
      <MiniBar frac={left > 0 ? 1 - left / TRIAL_SEC : 0} label={L('trial.title')} />
      <Sec title={L('trial.result')}>
        <p className="lab2-note mono" data-testid="lab2-trial-result">
          {result || L('trial.none')}
        </p>
      </Sec>
      <p className="lab2-note">{L('trial.note')}</p>
    </>
  );
}
