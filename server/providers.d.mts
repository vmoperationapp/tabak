export const MODELS: Record<string, { by: 'gemini' | 'openai' | 'claude'; in: number; out: number; think: string; once?: string; image(w: number, h: number): number }>;
export const LABELS: Record<string, string>;
export function worstCost(model: string, w: number, h: number): number;
