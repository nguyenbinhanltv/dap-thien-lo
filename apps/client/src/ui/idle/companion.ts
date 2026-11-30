// Tên Linh Bạn (glossary `idle.companions`).
import { GLOSSARY } from '@dtl/content';

const G = (GLOSSARY.idle as unknown as { companions: Record<string, string> }).companions;
export const companionName = (id: string): string => G[id] ?? id;
