import { useEffect, useState } from 'react';
import { t } from '@dtl/content';
import { BrushButton } from '../u2/tm';
import { DV_ARENAS, DV_LEVEL_MAX, DV_PATHS, loadCatalog, skillIds, usesSkill, type DvArena, type DvCatalog, type DvPath, type Scene } from '../../game/dienvo/scene';
import type { DvDisplay } from '../../game/dienvo/meters';
import { reloadWith } from '../../game/dienvo/reload';
import { stageName } from '../idle/common';

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="dv-field">
      <span>{label}</span>
      {children}
    </label>
  );
}

/**
 * Nhóm Cảnh: đấu trường, Ải/Tầng, nhân vật (hướng tu, cấp), chiêu thử (Hình nộm/Quái/Ải Chủ: `DV_SKILL_ARENAS`), số hình nộm. Đổi là dựng lại trận ngay.
 * Nhóm Hiển thị đánh dấu lựa chọn ĐANG chạy (`display`); bấm lựa chọn khác thì tải lại trang.
 */
export function SceneGroup({ scene, display }: { scene: Scene; display: DvDisplay }) {
  const [, bump] = useState(0);
  const [cat, setCat] = useState<DvCatalog | null>(null);
  const [skills, setSkills] = useState<string[]>([]);
  useEffect(() => scene.onChange(() => bump((n) => n + 1)), [scene]);
  useEffect(() => {
    void loadCatalog().then(setCat);
  }, []);
  const s = scene.s;
  useEffect(() => {
    let live = true;
    void skillIds(s.path, s.level).then((ids) => live && setSkills(ids));
    return () => {
      live = false;
    };
  }, [s.path, s.level]);
  const set = (p: Partial<typeof s>): void => void scene.set(p);
  const tiers = cat?.stages.find((x) => x.id === s.stage)?.tiers ?? 20;
  const bossTiers = cat?.bossTiers[s.stage] ?? [];
  const usesStage = s.arena !== 'tower' && s.arena !== 'pvp' && s.arena !== 'monster';
  const [q, setQ] = useState('');
  const mons = (cat?.monsters ?? []).filter((m) => !q || m.id.includes(q.toLowerCase()) || t(`mon.${m.id}`).toLowerCase().includes(q.toLowerCase())).slice(0, 80);
  const mechs = cat?.bossMechs[`${s.stage}:${s.tier}`] ?? [];
  const mechLabel = (k: string): string =>
    k === 'shield' ? t('dienvo.mech.shield') : k === 'heal' ? t('dienvo.mech.heal') : k === 'summon' ? t('dienvo.mech.summon') : k === 'buff_purge' ? t('dienvo.mech.buff_purge') : t('dienvo.mech.enrage_dmg');
  return (
    <section className="dv-group" data-testid="dienvo-scene">
      <h4>{t('dienvo.scene.title')}</h4>
      <div className="dv-row">
        {DV_ARENAS.map((a: DvArena) => (
          <BrushButton key={a} size="s" variant="ink" selected={s.arena === a} onClick={() => set({ arena: a })} data-testid={`dienvo-arena-${a}`}>
            {t(`dienvo.arena.${a}`)}
          </BrushButton>
        ))}
      </div>
      {usesStage && (
        <Field label={t('dienvo.scene.stage')}>
          <select value={s.stage} onChange={(e) => set({ stage: e.target.value, tier: 10 })} data-testid="dienvo-stage">
            {(cat?.stages ?? []).map((x) => (
              <option key={x.id} value={x.id}>
                {stageName(x.id)}
              </option>
            ))}
          </select>
        </Field>
      )}
      {s.arena === 'monster' && (
        <>
          <Field label={t('dienvo.mon.search')}>
            <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('dienvo.mon.search_ph')} data-testid="dienvo-mon-search" />
          </Field>
          <Field label={t('dienvo.mon.pick')}>
            <select value={s.monster} onChange={(e) => set({ monster: e.target.value })} data-testid="dienvo-mon">
              {!mons.some((m) => m.id === s.monster) && <option value={s.monster}>{t(`mon.${s.monster}`)}</option>}
              {mons.map((m) => (
                <option key={m.id} value={m.id}>
                  {`${m.boss ? '★ ' : m.elite ? '☆ ' : ''}${t(`mon.${m.id}`)}`}
                </option>
              ))}
            </select>
          </Field>
          <Field label={`${t('dienvo.mon.count')} ${s.count}`}>
            <input type="range" min={1} max={8} value={s.count} onChange={(e) => set({ count: Number(e.target.value) })} data-testid="dienvo-mon-count" />
          </Field>
          <div className="dv-row">
            <BrushButton size="s" variant="ink" selected={s.row === 'front'} onClick={() => set({ row: 'front' })} data-testid="dienvo-row-front">
              {t('dienvo.mon.front')}
            </BrushButton>
            <BrushButton size="s" variant="ink" selected={s.row === 'back'} onClick={() => set({ row: 'back' })} data-testid="dienvo-row-back">
              {t('dienvo.mon.back')}
            </BrushButton>
            <BrushButton size="s" variant="ink" selected={s.hpLock} onClick={() => set({ hpLock: !s.hpLock })} data-testid="dienvo-hplock">
              {t('dienvo.mon.hplock')}
            </BrushButton>
            <BrushButton size="s" variant="ink" selected={s.hostile} onClick={() => set({ hostile: !s.hostile })} data-testid="dienvo-hostile">
              {t('dienvo.mon.hostile')}
            </BrushButton>
          </div>
          <p className="dv-hint">{t('dienvo.mon.hint')}</p>
        </>
      )}
      {s.arena === 'boss' && mechs.length > 0 && (
        <Field label={t('dienvo.mech.title')}>
          <select value={s.mech} onChange={(e) => set({ mech: Number(e.target.value) })} data-testid="dienvo-mech">
            <option value={-1}>{t('dienvo.mech.all')}</option>
            {mechs.map((m, i) => (
              <option key={i} value={i}>
                {`${mechLabel(m.kind)} ${m.atHpFrac !== undefined ? `@${Math.round(m.atHpFrac * 100)}%` : `@${m.atSec ?? 0}s`}`}
              </option>
            ))}
          </select>
        </Field>
      )}
      {s.arena === 'action' && (
        <div className="dv-row">
          <BrushButton size="s" variant="ink" selected={!s.actBoss} onClick={() => set({ actBoss: false })} data-testid="dienvo-act-farm">
            {t('dienvo.act.farm')}
          </BrushButton>
          <BrushButton size="s" variant="ink" selected={s.actBoss} onClick={() => set({ actBoss: true, tier: bossTiers.includes(s.tier) ? s.tier : (bossTiers[0] ?? s.tier) })} data-testid="dienvo-act-boss">
            {t('dienvo.act.boss')}
          </BrushButton>
        </div>
      )}
      {(s.arena === 'stage' || s.arena === 'boss' || s.arena === 'action') && (
        <Field label={t('dienvo.scene.tier')}>
          {(s.arena === 'boss' || (s.arena === 'action' && s.actBoss)) && bossTiers.length > 0 ? (
            <select value={s.tier} onChange={(e) => set({ tier: Number(e.target.value) })} data-testid="dienvo-tier">
              {bossTiers.map((x) => (
                <option key={x} value={x}>
                  {x}
                </option>
              ))}
            </select>
          ) : (
            <input type="number" min={1} max={tiers} value={s.tier} onChange={(e) => set({ tier: Math.max(1, Math.min(tiers, Number(e.target.value) || 1)) })} data-testid="dienvo-tier" />
          )}
        </Field>
      )}
      {s.arena === 'tower' && (
        <Field label={t('dienvo.scene.floor')}>
          <input type="number" min={1} max={300} value={s.floor} onChange={(e) => set({ floor: Math.max(1, Math.min(300, Number(e.target.value) || 1)) })} data-testid="dienvo-floor" />
        </Field>
      )}
      <div className="dv-row">
        {DV_PATHS.map((p: DvPath) => (
          <BrushButton key={p} size="s" variant="ink" selected={s.path === p} onClick={() => set({ path: p })} data-testid={`dienvo-path-${p}`}>
            {t(`dienvo.path.${p}`)}
          </BrushButton>
        ))}
      </div>
      <Field label={`${t('dienvo.scene.level')} ${s.level}`}>
        <input type="range" min={1} max={DV_LEVEL_MAX} value={s.level} onChange={(e) => set({ level: Number(e.target.value) })} data-testid="dienvo-level" />
      </Field>
      {usesSkill(s.arena) && (
        <Field label={t('dienvo.scene.skill')}>
          <select value={s.skill} onChange={(e) => set({ skill: e.target.value })} data-testid="dienvo-skill">
            <option value="">{t('dienvo.scene.skill_default')}</option>
            {s.skill && !skills.includes(s.skill) && <option value={s.skill}>{t(`skill.${s.skill}.name`)}</option>}
            {skills.map((id) => (
              <option key={id} value={id}>
                {t(`skill.${id}.name`)}
              </option>
            ))}
          </select>
        </Field>
      )}
      {s.arena === 'dummy' && (
        <Field label={`${t('dienvo.scene.dummies')} ${s.dummies}`}>
          <input type="range" min={1} max={5} value={s.dummies} onChange={(e) => set({ dummies: Number(e.target.value) })} data-testid="dienvo-dummies" />
        </Field>
      )}
      {s.arena === 'pvp' && (
        <>
          <Field label={t('dienvo.pvp.opp')}>
            <span className="dv-row">
              {DV_PATHS.map((p: DvPath) => (
                <BrushButton key={p} size="s" variant="ink" selected={s.oppPath === p} onClick={() => set({ oppPath: p })} data-testid={`dienvo-pvp-opp-${p}`}>
                  {t(`dienvo.path.${p}`)}
                </BrushButton>
              ))}
            </span>
          </Field>
          <div className="dv-row">
            <BrushButton size="s" variant="ink" selected={s.ghost} onClick={() => set({ ghost: !s.ghost })} data-testid="dienvo-pvp-ghost">
              {t('dienvo.pvp.ghost')}
            </BrushButton>
            <BrushButton size="s" variant="ink" selected={s.round === 1} onClick={() => set({ round: 1 })} data-testid="dienvo-pvp-round1">
              {t('dienvo.pvp.round1')}
            </BrushButton>
            <BrushButton size="s" variant="ink" selected={s.round === 2} onClick={() => set({ round: 2 })} data-testid="dienvo-pvp-round2">
              {t('dienvo.pvp.round2')}
            </BrushButton>
          </div>
        </>
      )}
      <Field label={t('dienvo.scene.seed')}>
        <input type="number" min={1} max={2147483647} value={s.seed} onChange={(e) => set({ seed: Math.max(1, Math.min(2147483647, Math.round(Number(e.target.value)) || 1)) })} data-testid="dienvo-seed" />
      </Field>
      {scene.notice && (
        <p className="dv-hint" role="status" data-testid="dienvo-notice">
          {scene.notice}
        </p>
      )}
      {scene.error && (
        <p className="dv-err" role="alert" data-testid="dienvo-err">
          {scene.error}
        </p>
      )}
      <h4>{t('dienvo.disp.title')}</h4>
      <div className="dv-row">
        <BrushButton size="s" variant="ink" selected={display.chr === 'lowpoly'} onClick={() => display.chr !== 'lowpoly' && reloadWith({ chr: null })} data-testid="dienvo-chr-lp">
          {t('dienvo.disp.lowpoly')}
        </BrushButton>
        <BrushButton size="s" variant="ink" selected={display.chr === 'hi'} onClick={() => display.chr !== 'hi' && reloadWith({ chr: 'hi' })} data-testid="dienvo-chr-hi">
          {t('dienvo.disp.hires')}
        </BrushButton>
      </div>
      <div className="dv-row">
        {(['webgpu', 'webgl2'] as const).map((r) => (
          <BrushButton key={r} size="s" variant="ink" selected={display.renderer === r} onClick={() => display.renderer !== r && reloadWith({ renderer: r })} data-testid={`dienvo-rend-${r}`}>
            {r === 'webgpu' ? 'WebGPU' : 'WebGL2'}
          </BrushButton>
        ))}
        {(['low', 'medium', 'high'] as const).map((q) => (
          <BrushButton key={q} size="s" variant="ink" selected={display.fxq === q} onClick={() => display.fxq !== q && reloadWith({ fxq: q })} data-testid={`dienvo-fxq-${q}`}>
            {q === 'low' ? t('dienvo.disp.q_low') : q === 'medium' ? t('dienvo.disp.q_medium') : t('dienvo.disp.q_high')}
          </BrushButton>
        ))}
      </div>
    </section>
  );
}
