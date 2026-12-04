import { useState } from 'react';
import type { IdleErr, QuestKind, QuestPeriodView } from '@dtl/shared';
import { BrushBar, BrushButton, InkIconButton, PaperCard } from '../u2/tm';
import { type IdleApi, useIdleView } from './api';
import { I, fmt } from './common';
import { questLabel, questResets } from './quest';
import './quest.css';
import { TmArt, chestArtId } from './TmArt';
import { EmptyArt } from './ScreenArt';

/**
 * Cuộn giấy Nhật Khóa / Tuần Khóa (P7-1, kit `tm`): 3 nhiệm vụ mỗi kỳ, thanh Điểm Khóa với 3 rương Tín Vật.
 * Chỉ hiển thị `view.quest` do server tính; nhận rương gửi `idle.quest.claim` (server kiểm điểm, một lần mỗi rương).
 */
export function QuestPanel({ api, onClose, leaving }: { api: IdleApi; onClose: () => void; leaving?: boolean }) {
  const v = useIdleView(api);
  const [err, setErr] = useState<IdleErr | null>(null);
  const q = v.quest;
  if (!q) return null;
  const claim = (kind: QuestKind, tier: number) => void Promise.resolve(api.questClaim?.(kind, tier)).then((r) => setErr(r && !r.ok ? r.err : null));
  const period = (kind: QuestKind, p: QuestPeriodView) => (
    <section className="qp-sec" data-testid={'idle-quest-' + kind} key={kind}>
      <header>
        <b>{I(kind === 'daily' ? 'quest.daily' : 'quest.weekly')}</b>
        <small>{questResets(p.endsAt, v.now)}</small>
      </header>
      {p.quests.length === 0 && <EmptyArt kind="quest">{I('quest.none')}</EmptyArt>}
      {p.quests.map((r) => (
        <PaperCard key={r.id} locked={r.done} className="qp-row" data-testid={'idle-quest-row-' + r.id}>
          <span>{questLabel(r)}</span>
          <BrushBar value={r.progress} max={r.target} label={questLabel(r)} tone={r.done ? 'jade' : 'ink'} text={`${fmt(r.progress)}/${fmt(r.target)}`} />
        </PaperCard>
      ))}
      <small className="idle-dim">{I('quest.points', { n: p.points })}</small>
      <div className="qp-chests">
        {p.chests.map((c) => {
          const rw = c.reward;
          const text = I('quest.reward', { stone: fmt(rw.linhThach), tin: rw.tinVat }) + (rw.tickets ? I('quest.reward.ticket', { n: rw.tickets }) : '') + (rw.daoBai ? I('quest.reward.dao', { n: rw.daoBai }) : '');
          return (
            <div key={c.tier} className="qp-chest" data-testid={`idle-quest-chest-${kind}-${c.tier}`}>
              <TmArt id={chestArtId(c.tier)} size={44} fallback="bag" />
              <b>{I('quest.chest', { n: c.tier })}</b>
              <small>{text}</small>
              <BrushButton variant="gold" size="s" icon="bag" disabled={c.claimed} locked={!c.ready && !c.claimed} dot={c.ready} dotLabel={I('dot.label')} title={c.ready || c.claimed ? undefined : I('quest.need', { n: c.need })} onClick={() => claim(kind, c.tier)}>
                {c.claimed ? I('quest.claimed') : I('quest.claim')}
              </BrushButton>
            </div>
          );
        })}
      </div>
    </section>
  );
  return (
    <div className={'idle-ui idle-float qp ' + (leaving ? 'tm-mist-sink' : 'tm-mist-rise')} role="dialog" aria-label={I('quest.title')} data-testid="idle-quest-panel" inert={leaving || undefined}>
      <div className="qp-h">
        <b>{I('quest.title')}</b>
        <small className="qp-bag">
          <TmArt id="tin_vat" size={22} fallback="seal" kind="token" />
          {I('quest.bag', { n: v.bag?.tin_vat ?? 0 })}
        </small>
        <InkIconButton icon="close" label={I('page.close')} size={28} onClick={onClose} />
      </div>
      {period('daily', q.daily)}
      {period('weekly', q.weekly)}
      {err && (
        <p className="idle-note idle-warn" role="alert">
          {I('err.' + err)}
        </p>
      )}
    </div>
  );
}
