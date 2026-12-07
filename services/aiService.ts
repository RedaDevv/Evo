import { auth } from '../firebase';

const USER_KEY_STORAGE = 'evo_user_ai_api_key';
const LEGACY_GEMINI_KEY_STORAGE = 'evo_user_gemini_api_key';
const USER_PROVIDER_STORAGE = 'evo_user_ai_provider';
const USER_MODEL_STORAGE = 'evo_user_ai_model';
const USER_ENDPOINT_STORAGE = 'evo_user_ai_endpoint';

export type AiProviderId =
  | 'auto'
  | 'gemini'
  | 'openai'
  | 'anthropic'
  | 'mistral'
  | 'groq'
  | 'openrouter'
  | 'custom';

export type ResolvedAiProviderId = Exclude<AiProviderId, 'auto'>;

export type AiKeySource = 'user' | 'server' | 'env' | 'none';

export interface AiProviderOption {
  id: AiProviderId;
  label: string;
  defaultModel: string;
  keyHint: string;
}

export const AI_PROVIDER_OPTIONS: AiProviderOption[] = [
  {
    id: 'auto',
    label: 'Détection automatique par préfixe de clé',
    defaultModel: 'Automatique',
    keyHint: 'AIza…, sk-…, sk-ant-…, gsk_…, sk-or-…',
  },
  {
    id: 'gemini',
    label: 'Google Gemini',
    defaultModel: 'gemini-4-hydrogen',
    keyHint: 'AIza...',
  },
  {
    id: 'openai',
    label: 'OpenAI',
    defaultModel: 'gpt-4o-mini',
    keyHint: 'sk-...',
  },
  {
    id: 'anthropic',
    label: 'Anthropic Claude',
    defaultModel: 'claude-3-5-haiku-latest',
    keyHint: 'sk-ant-...',
  },
  {
    id: 'mistral',
    label: 'Mistral AI',
    defaultModel: 'mistral-small-latest',
    keyHint: 'Clé Mistral',
  },
  {
    id: 'groq',
    label: 'Groq',
    defaultModel: 'llama-3.3-70b-versatile',
    keyHint: 'gsk_...',
  },
  {
    id: 'openrouter',
    label: 'OpenRouter',
    defaultModel: 'google/gemini-2.0-flash-001',
    keyHint: 'sk-or-...',
  },
  {
    id: 'custom',
    label: 'Endpoint compatible OpenAI personnalisé',
    defaultModel: 'gpt-4o-mini',
    keyHint: 'Clé API + URL HTTPS',
  },
];

export interface AiClientSettings {
  apiKey: string;
  provider: AiProviderId;
  model: string;
  customEndpoint: string;
}

export interface AiStatusInfo {
  serverConfigured: boolean;
  userKeyConfigured: boolean;
  envConfigured: boolean;
  activeSource: AiKeySource;
  provider: AiProviderId;
  detectedProvider: ResolvedAiProviderId;
  model: string;
  customEndpoint: string;
}

export function detectAiProviderFromKey(
  rawKey: string,
  selectedProvider: AiProviderId = 'auto',
  customEndpoint = ''
): ResolvedAiProviderId {
  if (selectedProvider !== 'auto') return selectedProvider;
  const k = rawKey.trim();
  if (customEndpoint.trim()) return 'custom';
  if (k.startsWith('AIza')) return 'gemini';
  if (k.startsWith('sk-ant-')) return 'anthropic';
  if (k.startsWith('sk-or-')) return 'openrouter';
  if (k.startsWith('gsk_')) return 'groq';
  if (k.startsWith('sk-')) return 'openai';
  return k ? 'openai' : 'gemini';
}

export function getProviderLabel(provider: AiProviderId | ResolvedAiProviderId): string {
  return AI_PROVIDER_OPTIONS.find((p) => p.id === provider)?.label || 'Fournisseur IA';
}

export function getDefaultModelForProvider(provider: ResolvedAiProviderId): string {
  return AI_PROVIDER_OPTIONS.find((p) => p.id === provider)?.defaultModel || 'gemini-4-hydrogen';
}

export function getUserApiKey(): string {
  try {
    const primary = (localStorage.getItem(USER_KEY_STORAGE) || '').trim();
    if (primary) return primary;
    const legacy = (localStorage.getItem(LEGACY_GEMINI_KEY_STORAGE) || '').trim();
    if (legacy) {
      localStorage.setItem(USER_KEY_STORAGE, legacy);
      return legacy;
    }
    return '';
  } catch {
    return '';
  }
}

export function getUserAiSettings(): AiClientSettings {
  const apiKey = getUserApiKey();
  try {
    const rawProvider = (localStorage.getItem(USER_PROVIDER_STORAGE) || 'auto') as AiProviderId;
    const valid = AI_PROVIDER_OPTIONS.some((p) => p.id === rawProvider);
    return {
      apiKey,
      provider: valid ? rawProvider : 'auto',
      model: (localStorage.getItem(USER_MODEL_STORAGE) || '').trim(),
      customEndpoint: (localStorage.getItem(USER_ENDPOINT_STORAGE) || '').trim(),
    };
  } catch {
    return { apiKey, provider: 'auto', model: '', customEndpoint: '' };
  }
}

export function saveUserAiSettings(settings: Partial<AiClientSettings>): AiClientSettings {
  const current = getUserAiSettings();
  const next: AiClientSettings = {
    apiKey: settings.apiKey !== undefined ? settings.apiKey.trim() : current.apiKey,
    provider: settings.provider !== undefined ? settings.provider : current.provider,
    model: settings.model !== undefined ? settings.model.trim() : current.model,
    customEndpoint:
      settings.customEndpoint !== undefined ? settings.customEndpoint.trim() : current.customEndpoint,
  };
  try {
    if (!next.apiKey) {
      localStorage.removeItem(USER_KEY_STORAGE);
      localStorage.removeItem(LEGACY_GEMINI_KEY_STORAGE);
    } else {
      localStorage.setItem(USER_KEY_STORAGE, next.apiKey);
      localStorage.removeItem(LEGACY_GEMINI_KEY_STORAGE);
    }
    localStorage.setItem(USER_PROVIDER_STORAGE, next.provider);
    if (next.model) localStorage.setItem(USER_MODEL_STORAGE, next.model);
    else localStorage.removeItem(USER_MODEL_STORAGE);
    if (next.customEndpoint) localStorage.setItem(USER_ENDPOINT_STORAGE, next.customEndpoint);
    else localStorage.removeItem(USER_ENDPOINT_STORAGE);
  } catch {
    // Ignore storage quota errors
  }
  return next;
}

export function setUserApiKey(rawKey: string): string {
  return saveUserAiSettings({ apiKey: rawKey }).apiKey;
}

export function clearUserApiKey(): void {
  try {
    localStorage.removeItem(USER_KEY_STORAGE);
    localStorage.removeItem(LEGACY_GEMINI_KEY_STORAGE);
    localStorage.removeItem(USER_PROVIDER_STORAGE);
    localStorage.removeItem(USER_MODEL_STORAGE);
    localStorage.removeItem(USER_ENDPOINT_STORAGE);
  } catch {
    // Ignore
  }
}

export function hasViteEnvApiKey(): boolean {
  const envKey = (import.meta as any)?.env?.VITE_GEMINI_API_KEY;
  return typeof envKey === 'string' && envKey.trim().length >= 8;
}

export function resolveClientApiKeyOverride(): string {
  const stored = getUserApiKey();
  if (stored.length >= 8) return stored;
  const envKey = (import.meta as any)?.env?.VITE_GEMINI_API_KEY;
  if (typeof envKey === 'string' && envKey.trim().length >= 8) {
    return envKey.trim();
  }
  return '';
}

export function maskApiKey(key: string): string {
  const clean = key.trim();
  if (!clean) return '';
  if (clean.length <= 10) return '••••••••';
  return `${clean.slice(0, 6)}••••••••${clean.slice(-4)}`;
}

async function buildAuthHeaders(explicitSettings?: Partial<AiClientSettings>): Promise<Record<string, string>> {
  const token = await auth.currentUser?.getIdToken();
  if (!token) {
    throw new Error('Session expirée : veuillez vous reconnecter.');
  }

  const saved = getUserAiSettings();
  const keyOverride =
    explicitSettings?.apiKey !== undefined
      ? explicitSettings.apiKey.trim()
      : resolveClientApiKeyOverride();
  const provider = explicitSettings?.provider ?? saved.provider;
  const model = (explicitSettings?.model !== undefined ? explicitSettings.model : saved.model).trim();
  const endpoint = (
    explicitSettings?.customEndpoint !== undefined ? explicitSettings.customEndpoint : saved.customEndpoint
  ).trim();

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
    'x-ai-provider': provider,
  };
  if (keyOverride) {
    headers['x-ai-api-key'] = keyOverride;
    headers['x-gemini-api-key'] = keyOverride;
  }
  if (model) {
    headers['x-ai-model'] = model;
  }
  if (endpoint) {
    headers['x-ai-endpoint'] = endpoint;
  }
  return headers;
}

export async function fetchAiStatus(): Promise<AiStatusInfo> {
  const saved = getUserAiSettings();
  const userKeyConfigured = saved.apiKey.length >= 8;
  const envConfigured = hasViteEnvApiKey();
  let serverConfigured = false;

  try {
    const res = await fetch('/api/health');
    if (res.ok) {
      const data = await res.json();
      serverConfigured = Boolean(data?.geminiConfigured);
    }
  } catch {
    serverConfigured = false;
  }

  let activeSource: AiKeySource = 'none';
  if (userKeyConfigured) activeSource = 'user';
  else if (serverConfigured) activeSource = 'server';
  else if (envConfigured) activeSource = 'env';

  const detectedProvider = detectAiProviderFromKey(
    saved.apiKey || '',
    saved.provider,
    saved.customEndpoint
  );

  return {
    serverConfigured,
    userKeyConfigured,
    envConfigured,
    activeSource,
    provider: saved.provider,
    detectedProvider,
    model: saved.model || getDefaultModelForProvider(detectedProvider),
    customEndpoint: saved.customEndpoint,
  };
}

export async function testAiConnection(
  explicitSettings?: Partial<AiClientSettings> | string
): Promise<{
  ok: boolean;
  source: 'user' | 'server' | 'none';
  provider: string;
  model: string;
  message: string;
}> {
  const settingsObj =
    typeof explicitSettings === 'string'
      ? { apiKey: explicitSettings }
      : explicitSettings;

  const headers = await buildAuthHeaders(settingsObj);
  const res = await fetch('/api/ai/test', {
    method: 'POST',
    headers,
    body: JSON.stringify({}),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || 'Impossible de tester la connexion IA.');
  }
  return {
    ok: Boolean(data?.ok),
    source: data?.source === 'user' ? 'user' : data?.source === 'server' ? 'server' : 'none',
    provider: String(data?.provider || 'gemini'),
    model: String(data?.model || ''),
    message: String(data?.message || 'Connexion IA opérationnelle.'),
  };
}

export const testGeminiConnection = testAiConnection;

export async function postAiScheduleRequest(payload: Record<string, unknown>): Promise<any> {
  const headers = await buildAuthHeaders();
  const res = await fetch('/api/ai/generate-schedule', {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || 'Erreur lors de la génération du planning IA.');
  }
  return data;
}

export async function postNoteToFlashcardsRequest(payload: {
  title: string;
  content: string;
  subjectName: string;
  maxCards?: number;
}): Promise<any> {
  const headers = await buildAuthHeaders();
  const res = await fetch('/api/ai/note-to-flashcards', {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || 'Impossible de générer les flashcards IA.');
  }
  return data;
}

export type StudyAssistMode =
  | 'summary_short'
  | 'summary_detailed'
  | 'practice_questions'
  | 'chapter_plan'
  | 'simplify';

export async function requestStudyAssist(payload: {
  mode: StudyAssistMode;
  title: string;
  content: string;
  subjectName: string;
}): Promise<{ title: string; output: string }> {
  const headers = await buildAuthHeaders();
  const res = await fetch('/api/ai/study-assist', {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || "Impossible d'obtenir l'aide IA pour ce cours.");
  }
  return {
    title: String(data?.title || 'Synthèse IA'),
    output: String(data?.output || ''),
  };
}

export async function submitUserFeedback(payload: {
  category: string;
  subject: string;
  message: string;
}): Promise<{ sent: boolean; mailtoHref: string }> {
  const token = await auth.currentUser?.getIdToken();
  if (!token) {
    throw new Error('Session expirée : veuillez vous reconnecter.');
  }
  const res = await fetch('/api/feedback/submit', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || "Impossible d'envoyer votre retour.");
  }
  return {
    sent: Boolean(data?.sent),
    mailtoHref: String(data?.mailtoHref || ''),
  };
}
