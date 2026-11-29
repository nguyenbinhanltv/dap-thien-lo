import { useState } from 'react';
import { Badge, IconFrame, SkillButton } from '../../u2';
import { Button, Segmented, Slider, Tabs } from '../../u2/win';
import { L, Sec } from './Common';
import { MiniBar } from './ScreensB';

/** S0 · Khung kiểu: mỗi thành phần của UI Kit hiện có đúng một lần trên nền giấy (khóa phong cách, không thêm token). */
export function KitSpecimen() {
  const [tab, setTab] = useState('a');
  const [seg, setSeg] = useState(1);
  const [v, setV] = useState(0.5);
  return (
    <div data-testid="lab2-kit">
      <Sec title={L('kit.tabs')}>
        <Tabs
          label={L('kit.tabs')}
          value={tab}
          onChange={setTab}
          items={[
            { id: 'a', label: L('kit.tab_a') },
            { id: 'b', label: L('kit.tab_b') },
            { id: 'c', label: L('kit.tab_c'), disabled: true },
          ]}
        />
        <Segmented label={L('kit.seg')} value={seg} onChange={setSeg} options={[1, 2, 3].map((n) => ({ value: n, label: String(n) }))} />
      </Sec>
      <Sec title={L('kit.buttons')}>
        <div className="lab2-row-btns">
          <Button size="s" variant="primary">{L('kit.b_primary')}</Button>
          <Button size="s">{L('kit.b_normal')}</Button>
          <Button size="s" pressed>{L('kit.b_pressed')}</Button>
          <Button size="s" disabled>{L('kit.b_disabled')}</Button>
        </div>
      </Sec>
      <Sec title={L('kit.badges')}>
        <div className="lab2-row-btns">
          {(['son', 'ngoc', 'kim', 'lam', 'xam'] as const).map((k) => (
            <Badge key={k} tone={k}>{k}</Badge>
          ))}
        </div>
      </Sec>
      <Sec title={L('kit.bars')}>
        <MiniBar frac={0.72} label={L('kit.bars')} />
        <Slider label={L('kit.slider')} value={v} min={0} max={1} step={0.05} format={(x) => x.toFixed(2)} onChange={setV} />
      </Sec>
      <Sec title={L('kit.slots')}>
        <div className="lab2-row-btns">
          <IconFrame on="light" size="m" />
          <IconFrame on="light" size="m" empty />
          <span className="lab2-kit-dark">
            <SkillButton keyLabel="1" cooldown={0.45} cdText="0,4" label={L('kit.skill')} />
            <SkillButton keyLabel="2" label={L('kit.skill')} />
          </span>
        </div>
      </Sec>
    </div>
  );
}
