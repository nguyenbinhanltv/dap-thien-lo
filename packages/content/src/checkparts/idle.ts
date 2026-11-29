// Kiểm dữ liệu idle auto-battler (P1): id trùng, tham chiếu hỏng, thiếu tên trong glossary.idle.
import { idleDataErrors } from '@dtl/shared';
import { GLOSSARY, METHOD_SKILLS, MONSTERS, PATHS, SKILLS } from '../index';
import { IDLE_DATA } from '../idle';
import { err } from './base';

const names = (o: Record<string, string>): Set<string> => new Set(Object.keys(o));
for (const e of idleDataErrors(IDLE_DATA, {
  monsterIds: new Set(MONSTERS.map((m) => m.id)),
  skillIds: new Set([...SKILLS, ...METHOD_SKILLS].map((s) => s.id)),
  pathIds: new Set(PATHS.map((p) => p.id)),
  names: {
    ores: names(GLOSSARY.idle.ores),
    blueprints: names(GLOSSARY.idle.blueprints),
    stages: names(GLOSSARY.idle.stages),
    bosses: names(GLOSSARY.idle.bosses),
  },
})) err(`idle: ${e}`);
