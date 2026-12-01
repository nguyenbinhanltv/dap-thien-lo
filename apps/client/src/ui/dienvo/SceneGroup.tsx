import { useEffect, useState } from 'react';
import { t } from '@dtl/content';
import { BrushButton } from '../u2/tm';
import { FLAGS } from '../../base/flags';
import { DV_ARENAS, DV_LEVEL_MAX, DV_PATHS, loadCatalog, skillIds, type DvArena, type DvCatalog, type DvPath, type Scene } from '../../game/dienvo/scene';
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

/** Nhóm Cảnh: đấu trường, Ải/Tầng, nhân vật (hướng tu, cấp), chiêu thử, số hình nộm. Đổi là dựng lại trận ngay. */
export function SceneGroup({ scene }: { scene: Scene }) {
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
  const usesStage = s.arena !== 'tower' && s.arena !== 'pvp';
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
      {(s.arena === 'stage' || s.arena === 'boss') && (
        <Field label={t('dienvo.scene.tier')}>
          {s.arena === 'boss' && bossTiers.length > 0 ? (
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
      {s.arena === 'dummy' && (
        <>
          <Field label={t('dienvo.scene.skill')}>
            <select value={s.skill} onChange={(e) => set({ skill: e.target.value })} data-testid="dienvo-skill">
              <option value="">{t('dienvo.scene.skill_default')}</option>
              {skills.map((id) => (
                <option key={id} value={id}>
                  {t(`skill.${id}.name`)}
                </option>
              ))}
            </select>
          </Field>
          <Field label={`${t('dienvo.scene.dummies')} ${s.dummies}`}>
            <input type="range" min={1} max={5} value={s.dummies} onChange={(e) => set({ dummies: Number(e.target.value) })} data-testid="dienvo-dummies" />
          </Field>
        </>
      )}
      {scene.error && (
        <p className="dv-err" role="alert" data-testid="dienvo-err">
          {scene.error}
        </p>
      )}
      <h4>{t('dienvo.disp.title')}</h4>
      <div className="dv-row">
        <BrushButton size="s" variant="ink" selected={!FLAGS.chrHi} onClick={() => reloadWith({ chr: null })} data-testid="dienvo-chr-lp">
          {t('dienvo.disp.lowpoly')}
        </BrushButton>
        <BrushButton size="s" variant="ink" selected={FLAGS.chrHi} onClick={() => reloadWith({ chr: 'hi' })} data-testid="dienvo-chr-hi">
          {t('dienvo.disp.hires')}
        </BrushButton>
      </div>
      <div className="dv-row">
        {(['webgpu', 'webgl2'] as const).map((r) => (
          <BrushButton key={r} size="s" variant="ink" selected={FLAGS.renderer === r} onClick={() => reloadWith({ renderer: r })} data-testid={`dienvo-rend-${r}`}>
            {r === 'webgpu' ? 'WebGPU' : 'WebGL2'}
          </BrushButton>
        ))}
        {(['low', 'medium', 'high'] as const).map((q) => (
          <BrushButton key={q} size="s" variant="ink" selected={FLAGS.fxq === q} onClick={() => reloadWith({ fxq: q })} data-testid={`dienvo-fxq-${q}`}>
            {q === 'low' ? t('dienvo.disp.q_low') : q === 'medium' ? t('dienvo.disp.q_medium') : t('dienvo.disp.q_high')}
          </BrushButton>
        ))}
      </div>
    </section>
  );
}
