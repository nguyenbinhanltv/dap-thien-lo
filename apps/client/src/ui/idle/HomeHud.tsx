import { useMemo, useState } from 'react';
import type { IdleBattleMsg, IdleErr } from '@dtl/shared';
import { t } from '@dtl/content';
import { BrushBar, BrushButton, BrushToggle, InkIconButton, InkRing, WaveBar, usePresence, useSeatSlide } from '../u2/tm';
import { type IdleApi, useIdleView } from './api';
import { I, bossName, stageName } from './common';
import { claimableCount, homeBoss, milestoneRows } from './stagepage';
import { IDLE_BOSSES, buildOfState, stageOf } from './model';
import { type ReplayState, hpFractions } from './replay';
import { QuestPanel } from './QuestPanel';
import { ultGauge } from './ultGauge';
import './battleHud.css';
import { bossGo } from './bossGo';
import { PortraitArt } from './TmArt';

const SPEEDS = [1, 2, 4] as const;
type Speed = (typeof SPEEDS)[number];
const monName = (id?: string): string => (id ? t('mon.' + id) : '');

/**
 * HUD trang chủ Thí Luyện (U3a, theo ảnh concept 02): dải tên Ải + Tầng, thanh đợt chia đoạn, chân dung Ải Chủ kèm nút Khiêu Chiến kim tuyến,
 * hai thanh máu nét cọ, tốc độ ×1/×2/×4. Chỉ hiển thị lại nhật ký server đã phát (`replay.ts`); mọi quyết định do server (`api.boss`).
 */
export function HomeView({ api, msg, state, speed, onSpeed, onSkip }: { api: IdleApi; msg: IdleBattleMsg; state: ReplayState; speed: Speed; onSpeed: (s: Speed) => void; onSkip: () => void }) {
  const v = useIdleView(api);
  const [err, setErr] = useState<IdleErr | null>(null);
  const [showLog, setShowLog] = useState(false);
  const f = hpFractions(state, msg);
  const stage = stageOf(msg.stage);
  const fighting = msg.kind === 'boss' ? IDLE_BOSSES.find((b) => b.stage === msg.stage && b.tier === msg.tier) : null;
  const waves = msg.kind === 'farm' ? stage.waves.length : 1;
  const wave = Math.min(waves, Math.max(1, state.wave));
  const filled = state.ended && msg.winner === 'A' ? waves : Math.max(0, wave - 1);
  const hb = useMemo(() => homeBoss(v, v.farm?.stage ?? msg.stage), [v, msg.stage]);
  // Hồi chiêu danh nghĩa của tuyệt kỹ trong build hiện tại (chỉ để bút đầy dần; null = chưa có tuyệt kỹ → không vẽ bút).
  const ultCd = useMemo(() => {
    const b = buildOfState(v);
    if (!b.ult) return null;
    const sk = b.skills.find((x) => x.id === b.ult!.skill);
    return sk && sk.cd > 0 ? sk.cd : undefined;
  }, [v]);
  const done = state.ended;
  const lines = state.log.slice(-5);
  const title = msg.kind === 'tower' ? I('hud.tower') : fighting ? bossName(fighting.id) : stageName(msg.stage);
  const go = () => {
    if (!hb || !hb.ready) return;
    void bossGo(api, hb.boss.stage, hb.boss.tier).then((r) => setErr(r.ok ? null : r.err));
  };
  return (
    <div className="idle-ui hh" data-testid="idle-hud" data-enraged={state.enraged ? '1' : undefined}>
      <div className="hh-ribbon">
        <b>{title}</b>
        <span>
          {I('hud.tier', { n: msg.tier })}
          {state.enraged ? ' · ' + I('hud.enrage') : ''}
        </span>
      </div>
      <div className="hh-wave">
        <WaveBar total={waves} filled={filled} label={I('hud2.wave', { n: wave, max: waves })} lastElite={waves > 1} />
        {hb && (
          <span className="hh-boss" title={bossName(hb.boss.id)}>
            <InkRing size={46} tone={hb.ready ? 'gold' : undefined}>
              <PortraitArt id={hb.boss.enemy} size={40} fallback="thi" />
            </InkRing>
            <small>{I('hud.tier', { n: hb.boss.tier })}</small>
          </span>
        )}
      </div>
      {hb && !hb.done && (
        <div className="hh-go" data-ready={hb.ready ? '1' : '0'}>
          <BrushButton variant="gold" size={hb.ready ? 'l' : 's'} icon="sword" locked={!hb.ready} title={hb.ready ? bossName(hb.boss.id) : I('hud2.boss.need', { n: hb.boss.tier })} dot={hb.ready} dotLabel={I('dot.label')} onClick={go} data-testid="idle-hud-boss">
            {I('hud2.boss.go')}
          </BrushButton>
        </div>
      )}
      {ultCd !== null && <UltBrush msg={msg} state={state} cdSec={ultCd} />}
      <div className="hh-bars">
        <BrushBar value={Math.round(f.you * 100)} max={100} label={I('hud.you')} tone="jade" text={`${I('hud.you')} ${Math.round(f.you * 100)}%`} />
        <BrushBar value={Math.round(f.foe * 100)} max={100} label={I('hud.foe')} tone="ink" text={`${I('hud.foe')} ${Math.round(f.foe * 100)}%`} />
      </div>
      {err && (
        <p className="idle-note idle-warn" role="alert">
          {I('err.' + err)}
        </p>
      )}
      {showLog && (
        <ul className="hh-log tm-mist-rise" aria-live="off">
          {lines.map((l, i) => (
            <li key={l.t + ':' + i} data-k={l.kind}>
              {l.kind === 'wave' ? I('log.wave', { n: l.v ?? 0 }) : l.kind === 'death' && l.dst !== 0 ? I('log.kill', { mon: monName(l.mon) }) : l.kind === 'enrage' ? I('log.enrage') : I('log.hit', { who: l.src === 0 ? I('log.you') : I('log.foe'), v: String(Math.round(l.v ?? 0)) })}
            </li>
          ))}
        </ul>
      )}
      <div className="hh-ctl">
        <BrushButton variant="text" size="s" selected={showLog} onClick={() => setShowLog((x) => !x)} data-testid="idle-hud-logtoggle">
          {I('hud.log')}
        </BrushButton>
        {done ? (
          <b className="hh-result" data-win={msg.winner === 'A' ? '1' : '0'} data-testid="idle-hud-result">
            {msg.winner === 'A' ? I('hud.win') : msg.winner === 'timeout' ? I('hud.timeout') : I('hud.lose')}
          </b>
        ) : (
          <span className="hh-speed" role="group" aria-label={I('hud.speed')}>
            {SPEEDS.map((sp) => (
              <BrushButton key={sp} variant="text" size="s" selected={sp === speed} onClick={() => onSpeed(sp)}>
                ×{sp}
              </BrushButton>
            ))}
            <BrushButton variant="text" size="s" onClick={onSkip}>
              {I('hud.skip')}
            </BrushButton>
          </span>
        )}
      </div>
    </div>
  );
}

/**
 * Bút tuyệt kỹ (concept ns01): cây bút lông dựng đứng cạnh phải HUD, thân thấm kim tuyến dần giữa hai lần mình tung tuyệt kỹ, bừng sáng lúc tung.
 * Chỉ đọc nhật ký đã phát (`ultGauge`), không quyết định gì.
 */
function UltBrush({ msg, state, cdSec }: { msg: IdleBattleMsg; state: ReplayState; cdSec?: number }) {
  const g = ultGauge(msg, state.cursor, state.tick, cdSec);
  if (!g) return null;
  const pct = Math.round(g.frac * 100);
  return (
    <div className="hh-ult" data-flash={g.flash ? '1' : undefined} role="progressbar" aria-label={I('hud2.ult')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} title={I('hud2.ult.tip')} data-testid="idle-hud-ult">
      <i className="hh-ult-cap" />
      <span className="hh-ult-shaft">
        <i style={{ height: `${pct}%` }} />
      </span>
      <i className="hh-ult-tip" />
      <small>{I('hud2.ult')}</small>
    </div>
  );
}

/** Dock của vỏ idle (nơi toast hiện): cụm nút trang chủ dồn chỗ theo nó. */
const dockOf = (el: HTMLElement): Element | null => el.closest('.idle-app')?.querySelector('.idle-dock') ?? null;

/**
 * Cụm nút cạnh phải trang chủ (không phụ thuộc có trận hay chưa): Chọn Ải, Tự Đẩy Tầng (khi server hỗ trợ), Mốc Thưởng (chấm báo khi có mốc nhận được).
 * Màn hẹp cụm nút neo ngay trên toast của dock (`--idle-dock-h`): toast hiện / tắt thì cụm nút TRƯỢT dồn chỗ cùng nhịp với toast (`useSeatSlide`,
 * panel Nhật Khóa `position: fixed` đứng ngoài cú trượt). Nút cọ trong cụm rê chuột / nhấn có sức nặng (`tm-weighty`), Tự Đẩy Tầng bật thì loang kim.
 */
export function HomeSide({ api, onOpenStage }: { api: IdleApi; onOpenStage: () => void }) {
  const v = useIdleView(api);
  const stageId = v.farm?.stage;
  const claimable = useMemo(() => {
    if (!api.milestones || !stageId) return 0;
    return claimableCount(milestoneRows(v, stageOf(stageId), api.milestones.claimed(stageId)));
  }, [api, v, stageId]);
  const auto = api.autoPush;
  const [questOpen, setQuestOpen] = useState(false);
  // panel đóng thì chìm vào sương (Vân Mực) thay vì biến mất: giữ thêm một nhịp, `inert`
  const quest = usePresence(questOpen ? true : null);
  const questReady = v.badges?.quest ?? 0;
  const side = useSeatSlide<HTMLDivElement>(dockOf, '.idle-float');
  return (
    <div ref={side} className="hh-side tm-weighty" data-testid="idle-home-side">
      <BrushButton icon="thi" onClick={onOpenStage} data-testid="idle-pick-stage">
        {I('pick.stage')}
      </BrushButton>
      {auto && (
        <BrushToggle on={auto.on()} onClick={() => void auto.set(!auto.on())} title={I('hud2.auto.tip')} data-testid="idle-autopush">
          {I('hud2.auto')}
        </BrushToggle>
      )}
      {api.questClaim && v.quest && (
        <span className="hh-ms">
          <InkIconButton icon="scroll" label={I('quest.open')} dot={questReady > 0} dotLabel={I('dot.label')} onClick={() => setQuestOpen((o) => !o)} data-testid="idle-quest-open" />
          <small>{I('quest.open')}</small>
        </span>
      )}
      {quest.item && <QuestPanel api={api} leaving={quest.leaving} onClose={() => setQuestOpen(false)} />}
      {api.milestones && stageId && (
        <span className="hh-ms">
          <InkIconButton icon="scroll" label={I('hud2.ms')} dot={claimable > 0} dotLabel={I('dot.label')} onClick={onOpenStage} />
          <small>{I('hud2.ms')}</small>
        </span>
      )}
    </div>
  );
}
