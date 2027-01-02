export const MODEL: string;
export const LIMITS: { bytes: number; side: number; perClient: number; grams: number; foods: number; name: number };
export const ORIGINS: string[];
export const PROMPT: string;
export function jpegSize(b: Uint8Array): { w: number; h: number } | null;
export function parse(said: string): unknown[] | null;
export type PhotoFood = { grams: number; sure: boolean } & ({ id: string } | { name: string; kcal: number; protein: number; carb: number; fat: number });
export function clean(foods: unknown[], lang?: 'tr' | 'en'): PhotoFood[];
export function createHandler(o: { ask: (input: object) => Promise<unknown>; now?: () => number }): (req: Request) => Promise<Response>;
