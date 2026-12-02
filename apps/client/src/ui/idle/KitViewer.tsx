import { useState } from 'react';
import {
  BrushBar,
  BrushButton,
  BrushTabBar,
  CurrencyPill,
  InkIconButton,
  InkRing,
  PaperCard,
  ThanhKhoang,
  TmToasts,
  WaveBar,
  InkRange,
  JadeSwitch,
  type BrushTab,
} from '../u2/tm';
import { I, oreName, term } from './common';
import '../u2/tm/tm.css';
import './kit.css';

/** Trang xem kit Thủy Mặc (`?ui=idle&kit=1`): mọi thành phần `tm` một lần, mọi trạng thái; dùng để chụp ảnh duyệt và kiểm token/chữ. */
export function KitViewer() {
  const [tab, setTab] = useState('thi');
  const tabs: BrushTab[] = [
    { id: 'tu', label: term('cultivate'), icon: 'tu', dot: true, dotLabel: I('dot.label') },
    { id: 'thu', label: term('challenge'), icon: 'thu', locked: true, lockReason: I('kit.sample.lockreason') },
    { id: 'luyen', label: term('forge'), icon: 'luyen', dot: true, dotLabel: I('dot.label') },
    { id: 'thi', label: term('trial'), sub: `${term('stage')} 3 · T4`, icon: 'thi' },
    { id: 'bao', label: term('shop'), icon: 'bao' },
  ];
  return (
    <div className="idle-ui idle-kit" data-testid="idle-kit">
      <h2>{I('kit.title')}</h2>
      <section>
        <h3>{I('kit.btn')}</h3>
        <div className="idle-kit-row">
          <BrushButton icon="sword">{I('kit.s.normal')}</BrushButton>
          <BrushButton icon="sword" locked title={I('kit.sample.lockreason')}>{I('kit.s.lock')}</BrushButton>
          <BrushButton icon="sword" selected>{I('kit.s.sel')}</BrushButton>
          <BrushButton icon="sword" dot dotLabel={I('dot.label')}>{I('kit.s.gift')}</BrushButton>
          <BrushButton variant="gold" size="l" icon="luyen">{I('kit.s.main')}</BrushButton>
          <BrushButton variant="gold" size="s">{term('tier')}</BrushButton>
          <InkIconButton icon="gear" label={term('settings')} dot dotLabel={I('dot.label')} />
          <InkIconButton icon="scroll" label={term('daily')} />
        </div>
      </section>
      <section>
        <h3>{I('kit.tabs')}</h3>
        <div className="idle-kit-wide">
          <ThanhKhoang name={oreName('kt_thanh_mach')} have={59} need={50} ready readyLabel={I('ore.ready')} />
          <BrushTabBar tabs={tabs} value={tab} onChange={setTab} label={I('nav')} />
        </div>
      </section>
      <section>
        <h3>{I('kit.cards')}</h3>
        <div className="idle-kit-grid">
          <PaperCard onClick={() => undefined}>
            {term('ore')} ×20<b>{I('kit.sample.free')}</b>
          </PaperCard>
          <PaperCard selected onClick={() => undefined}>
            {term('blueprintShard')}<b>{term('bestBuy')} · 340</b>
          </PaperCard>
          <PaperCard locked>
            {term('arenaCoin')}<b>{I('kit.sample.lockreason')}</b>
          </PaperCard>
          <PaperCard stamp={I('kit.sample.bought')} locked>
            {term('sweep')}
          </PaperCard>
        </div>
        <div className="idle-kit-row">
          <InkRing>36%</InkRing>
          <InkRing>1/4</InkRing>
          <InkRing size={64} tone="gold">LC 42k</InkRing>
        </div>
      </section>
      <section>
        <h3>{I('kit.bars')}</h3>
        <div className="idle-kit-col">
          <BrushBar value={40} max={100} label="40%" />
          <BrushBar value={100} max={100} label="100%" tone="gold" />
          <WaveBar total={5} filled={2} label="2/5" lastElite />
        </div>
      </section>
      <section>
        <h3>{I('kit.ctl')}</h3>
        <div className="idle-kit-row">
          <InkRange value={70} aria-label={I('kit.ctl')} onChange={() => undefined} />
          <InkRange value={20} aria-label={I('kit.ctl')} onChange={() => undefined} />
          <JadeSwitch checked aria-label={I('kit.ctl')} onChange={() => undefined} />
          <JadeSwitch checked={false} aria-label={I('kit.ctl')} onChange={() => undefined} />
        </div>
      </section>
      <section>
        <h3>{I('kit.misc')}</h3>
        <div className="idle-kit-row">
          <CurrencyPill icon="stone" label={I('hdr.stone')} value="24,2k" onPlus={() => undefined} plusLabel={I('plus.label')} />
          <CurrencyPill icon="dao" label={term('arenaCoin')} value="12" onPlus={() => undefined} plusLabel={I('plus.label')} />
        </div>
        <TmToasts items={[{ key: 'a', text: I('kit.sample.toast') }]} onPick={() => undefined} />
      </section>
    </div>
  );
}
