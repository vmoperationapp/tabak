export const LIMITS: { bytes: number; perClient: number; grams: number; foods: number };
export function jpegSize(b: Uint8Array): { w: number; h: number } | null;
export function clean(foods: { id: string; g: number; sure: boolean }[]): { id: string; sure: boolean; grams?: number }[];
export function createHandler(o: {
  model: string;
  origin: string;
  dailyUsd: number;
  ask?: (model: string, price: unknown, base64: string) => Promise<{ text: string; usage?: { in: number; out: number } }>;
  now?: () => number;
}): (req: Request, client?: string) => Promise<Response>;
