import type { Page } from 'playwright';
export const NOW: Date;
export function sampleData(photo?: boolean): Record<string, unknown[]>;
export const fill: (page: Page, data: Record<string, unknown[]>, photo?: string) => Promise<void>;
