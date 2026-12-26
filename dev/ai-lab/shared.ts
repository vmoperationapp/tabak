// YALNIZ GELİŞTİRME. Test ekranı (tarayıcı) ile yerel ucun (Node) ortak türleri ve izinli modeller.
export type ProviderId = 'chatgpt' | 'claude' | 'grok' | 'gemini';
export interface LabFood { id: string; name: string; g: number; kcal: number; sure: boolean }
export interface Answer { foods: LabFood[]; ms: number; model: string; usage?: { in: number; out: number } }
export interface Quota { ok: boolean; text: string; used?: number; weekly?: number }

export const PROVIDERS: Record<ProviderId, { name: string; plan: string; models: string[] }> = {
  chatgpt: { name: 'ChatGPT', plan: 'ChatGPT Plus, Codex aracı', models: ['gpt-6.2-sol', 'gpt-6-luna', 'gpt-6.3-astra'] },
  claude: { name: 'Claude', plan: 'Claude Pro, Claude Code', models: ['claude-sonnet-5-6', 'claude-haiku-5-5', 'claude-opus-5-6'] },
  grok: { name: 'Grok', plan: 'SuperGrok, Grok Build aracı', models: ['grok-4.7', 'grok-4.6'] },
  // Yalnız ücretsiz katmanı olan modeller (resmî fiyat sayfası, 26 Aralık 2026)
  gemini: { name: 'Gemini', plan: 'Gemini API, ücretsiz katman', models: ['gemini-3.5-flash-lite', 'gemini-4-hydrogen', 'gemini-3.8-flash'] },
};
