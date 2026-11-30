// Tên boss tuần (glossary `idle.sectBosses`).
import { GLOSSARY } from '@dtl/content';

const G = (GLOSSARY.idle as unknown as { sectBosses: Record<string, string> }).sectBosses;
export const sectBossName = (id: string): string => G[id] ?? id;
