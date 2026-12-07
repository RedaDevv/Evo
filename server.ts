import express from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import net from 'net';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ADMIN_NOTIFICATION_EMAIL = 'reda.elhajji.43@gmail.com';

const firebaseConfigPath = path.join(__dirname, 'firebase-applet-config.json');
const firebaseConfig = fs.existsSync(firebaseConfigPath)
  ? JSON.parse(fs.readFileSync(firebaseConfigPath, 'utf-8'))
  : null;

// Simple in-memory rate limiter for public demo admin notification endpoint
const demoNotifyBuckets = new Map<string, { count: number; resetAt: number }>();

function checkDemoNotifyRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = demoNotifyBuckets.get(ip);
  if (!entry || entry.resetAt <= now) {
    demoNotifyBuckets.set(ip, { count: 1, resetAt: now + 15 * 60 * 1000 });
    return true;
  }
  if (entry.count >= 6) return false;
  entry.count += 1;
  return true;
}

function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function isBlockedHostname(hostname: string): boolean {
  const lower = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    lower === 'localhost' ||
    lower === '127.0.0.1' ||
    lower === '::1' ||
    lower === '0.0.0.0' ||
    lower.endsWith('.local') ||
    lower === 'metadata.google.internal' ||
    lower.startsWith('fe80:') ||
    lower.startsWith('fc') ||
    lower.startsWith('fd')
  ) {
    return true;
  }
  const mappedIpv4 = lower.startsWith('::ffff:') ? lower.slice(7) : lower;
  if (net.isIPv4(mappedIpv4)) {
    const parts = mappedIpv4.split('.').map(Number);
    if (parts[0] === 10 || parts[0] === 127 || parts[0] === 0) return true;
    if (parts[0] === 169 && parts[1] === 254) return true;
    if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
    if (parts[0] === 192 && parts[1] === 168) return true;
  }
  return false;
}

function sanitizeAppOrigin(rawOrigin: unknown, req: express.Request): string {
  if (typeof rawOrigin === 'string') {
    try {
      const parsed = new URL(rawOrigin);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        return parsed.origin;
      }
    } catch {
      // fall through
    }
  }
  const host = req.get('x-forwarded-host') || req.get('host') || 'localhost:3000';
  const proto = req.get('x-forwarded-proto') || req.protocol || 'https';
  return `${proto}://${host}`;
}

function parseCookies(req: express.Request): Record<string, string> {
  const header = req.headers.cookie;
  if (!header) return {};
  const result: Record<string, string> = {};
  header.split(';').forEach((pair) => {
    const idx = pair.indexOf('=');
    if (idx <= 0) return;
    const key = pair.slice(0, idx).trim();
    const val = pair.slice(idx + 1).trim();
    try {
      result[key] = decodeURIComponent(val);
    } catch {
      result[key] = val;
    }
  });
  return result;
}

async function dispatchTransactionalEmail(payload: {
  to: string;
  subject: string;
  text: string;
  html: string;
  metadata?: Record<string, unknown>;
}): Promise<{ sent: boolean; provider?: string; error?: string; reason?: string }> {
  const resendApiKey = process.env.RESEND_API_KEY?.trim();
  const emailFrom = process.env.EMAIL_FROM?.trim() || 'EVO STUDY <onboarding@resend.dev>';
  const webhookUrl = process.env.EMAIL_WEBHOOK_URL?.trim();

  if (resendApiKey) {
    const resendRes = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: emailFrom,
        to: [payload.to],
        subject: payload.subject,
        text: payload.text,
        html: payload.html,
      }),
    });
    if (!resendRes.ok) {
      const errText = await resendRes.text();
      return {
        sent: false,
        error: `Échec de l'envoi Resend (${resendRes.status}) : ${errText.slice(0, 200)}`,
      };
    }
    return { sent: true, provider: 'resend' };
  }

  if (webhookUrl) {
    let parsed: URL;
    try {
      parsed = new URL(webhookUrl);
    } catch {
      return { sent: false, error: 'URL de webhook invalide.' };
    }
    if (parsed.protocol !== 'https:' || isBlockedHostname(parsed.hostname)) {
      return { sent: false, error: 'Hôte webhook non autorisé.' };
    }
    const hookRes = await fetch(parsed.toString(), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        to: payload.to,
        subject: payload.subject,
        text: payload.text,
        html: payload.html,
        ...payload.metadata,
      }),
    });
    if (!hookRes.ok) {
      return { sent: false, error: `Webhook HTTP ${hookRes.status}` };
    }
    return { sent: true, provider: 'webhook' };
  }

  return { sent: false, reason: 'EMAIL_SERVICE_NOT_CONFIGURED' };
}

type ServerAiProvider =
  | 'gemini'
  | 'openai'
  | 'anthropic'
  | 'mistral'
  | 'groq'
  | 'openrouter'
  | 'custom';

interface ResolvedAiConfig {
  provider: ServerAiProvider;
  apiKey: string;
  model: string;
  customEndpoint: string;
  source: 'user' | 'server';
}

const DEFAULT_PROVIDER_MODELS: Record<ServerAiProvider, string> = {
  gemini: 'gemini-4-hydrogen',
  openai: 'gpt-4o-mini',
  anthropic: 'claude-3-5-haiku-latest',
  mistral: 'mistral-small-latest',
  groq: 'llama-3.3-70b-versatile',
  openrouter: 'google/gemini-2.0-flash-001',
  custom: 'gpt-4o-mini',
};

const OPENAI_COMPAT_ENDPOINTS: Record<Exclude<ServerAiProvider, 'gemini' | 'anthropic' | 'custom'>, string> = {
  openai: 'https://api.openai.com/v1/chat/completions',
  mistral: 'https://api.mistral.ai/v1/chat/completions',
  groq: 'https://api.groq.com/openai/v1/chat/completions',
  openrouter: 'https://openrouter.ai/api/v1/chat/completions',
};

function sanitizeCustomEndpoint(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 300) return null;
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'https:' || isBlockedHostname(parsed.hostname)) {
    return null;
  }
  const cleanPath = parsed.pathname.replace(/\/+$/, '');
  if (!cleanPath || cleanPath === '') {
    parsed.pathname = '/v1/chat/completions';
  } else if (cleanPath.endsWith('/v1')) {
    parsed.pathname = `${cleanPath}/chat/completions`;
  } else if (!cleanPath.endsWith('/chat/completions')) {
    parsed.pathname = `${cleanPath}/chat/completions`;
  }
  return parsed.toString();
}

function resolveAiConfig(req: express.Request): { config: ResolvedAiConfig | null; error?: string } {
  const rawKey =
    (typeof req.headers['x-ai-api-key'] === 'string' ? req.headers['x-ai-api-key'] : '') ||
    (typeof req.headers['x-gemini-api-key'] === 'string' ? req.headers['x-gemini-api-key'] : '');
  const cleanUserKey = rawUserKeySanitize(rawKey);
  const serverKey = process.env.GEMINI_API_KEY?.trim() || '';
  const rawProvider =
    typeof req.headers['x-ai-provider'] === 'string' ? req.headers['x-ai-provider'].trim().toLowerCase() : 'auto';
  const rawModel = typeof req.headers['x-ai-model'] === 'string' ? req.headers['x-ai-model'].trim().slice(0, 120) : '';
  const rawEndpoint =
    typeof req.headers['x-ai-endpoint'] === 'string' ? req.headers['x-ai-endpoint'].trim() : '';

  if (!cleanUserKey && !serverKey) {
    return { config: null };
  }

  const apiKey = cleanUserKey || serverKey;
  const source: 'user' | 'server' = cleanUserKey ? 'user' : 'server';

  let provider: ServerAiProvider = 'gemini';
  if (source === 'server') {
    provider = 'gemini';
  } else if (
    rawProvider === 'gemini' ||
    rawProvider === 'openai' ||
    rawProvider === 'anthropic' ||
    rawProvider === 'mistral' ||
    rawProvider === 'groq' ||
    rawProvider === 'openrouter' ||
    rawProvider === 'custom'
  ) {
    provider = rawProvider;
  } else if (rawEndpoint) {
    provider = 'custom';
  } else if (apiKey.startsWith('AIza')) {
    provider = 'gemini';
  } else if (apiKey.startsWith('sk-ant-')) {
    provider = 'anthropic';
  } else if (apiKey.startsWith('sk-or-')) {
    provider = 'openrouter';
  } else if (apiKey.startsWith('gsk_')) {
    provider = 'groq';
  } else if (apiKey.startsWith('sk-')) {
    provider = 'openai';
  } else {
    provider = 'openai';
  }

  let customEndpoint = '';
  if (provider === 'custom') {
    const validated = sanitizeCustomEndpoint(rawEndpoint);
    if (!validated) {
      return {
        config: null,
        error: 'Endpoint personnalisé invalide : utilisez une URL HTTPS publique valide.',
      };
    }
    customEndpoint = validated;
  }

  return {
    config: {
      provider,
      apiKey,
      model: rawModel || DEFAULT_PROVIDER_MODELS[provider],
      customEndpoint,
      source,
    },
  };
}

function rawUserKeySanitize(raw: string): string {
  const cleaned = raw.trim();
  return cleaned.length >= 8 && cleaned.length <= 512 ? cleaned : '';
}

function extractJsonText(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced && fenced[1]) {
    return fenced[1].trim();
  }
  const firstBrace = trimmed.indexOf('{');
  const lastBrace = trimmed.lastIndexOf('}');
  if (firstBrace >= 0 && lastBrace > firstBrace) {
    return trimmed.slice(firstBrace, lastBrace + 1);
  }
  return trimmed;
}

async function callMultiProviderText(params: {
  config: ResolvedAiConfig;
  systemInstruction: string;
  userPrompt: string;
  geminiSchema?: Record<string, unknown>;
  expectJson?: boolean;
}): Promise<string> {
  const { config, systemInstruction, userPrompt, geminiSchema, expectJson = false } = params;

  if (config.provider === 'gemini') {
    const ai = new GoogleGenAI({
      apiKey: config.apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
    const response = await ai.models.generateContent({
      model: config.model || 'gemini-4-hydrogen',
      contents: userPrompt,
      config: expectJson
        ? {
            systemInstruction,
            responseMimeType: 'application/json',
            ...(geminiSchema ? { responseSchema: geminiSchema as any } : {}),
          }
        : { systemInstruction },
    });
    return (response.text ?? '').trim();
  }

  if (config.provider === 'anthropic') {
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'x-api-key': config.apiKey,
        'anthropic-version': '2023-06-01',
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        model: config.model || DEFAULT_PROVIDER_MODELS.anthropic,
        max_tokens: expectJson ? 3000 : 128,
        system: expectJson
          ? `${systemInstruction}\nRéponds uniquement par un objet JSON valide, sans texte ni balise markdown.`
          : systemInstruction,
        messages: [{ role: 'user', content: userPrompt }],
      }),
    });
    const data = (await res.json().catch(() => ({}))) as any;
    if (!res.ok) {
      throw new Error(data?.error?.message || `Anthropic HTTP ${res.status}`);
    }
    const textBlock = Array.isArray(data?.content)
      ? data.content.find((b: any) => b?.type === 'text')?.text
      : '';
    return String(textBlock || '').trim();
  }

  const endpoint =
    config.provider === 'custom'
      ? config.customEndpoint
      : OPENAI_COMPAT_ENDPOINTS[config.provider];

  const requestOpenAiCompatible = async (useJsonFormat: boolean) => {
    const payload: Record<string, unknown> = {
      model: config.model || DEFAULT_PROVIDER_MODELS[config.provider],
      messages: [
        {
          role: 'system',
          content: expectJson
            ? `${systemInstruction}\nRéponds uniquement par un objet JSON valide.`
            : systemInstruction,
        },
        { role: 'user', content: userPrompt },
      ],
    };
    if (useJsonFormat) {
      payload.response_format = { type: 'json_object' };
    }
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${config.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });
    const data = (await res.json().catch(() => ({}))) as any;
    return { res, data };
  };

  let attempt = await requestOpenAiCompatible(
    expectJson && (config.provider === 'openai' || config.provider === 'mistral' || config.provider === 'groq')
  );
  if (!attempt.res.ok && attempt.res.status === 400 && expectJson) {
    attempt = await requestOpenAiCompatible(false);
  }
  if (!attempt.res.ok) {
    throw new Error(
      attempt.data?.error?.message ||
        attempt.data?.message ||
        `HTTP ${attempt.res.status}`
    );
  }
  return String(attempt.data?.choices?.[0]?.message?.content || '').trim();
}

async function lookupFirebaseUser(
  idToken: string
): Promise<{ uid: string; email: string; emailVerified: boolean } | null> {
  if (!firebaseConfig?.apiKey || !firebaseConfig?.projectId) return null;
  const lookupRes = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseConfig.apiKey)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken }),
    }
  );
  if (!lookupRes.ok) return null;
  const lookupData = (await lookupRes.json()) as {
    users?: Array<{ localId?: string; email?: string; emailVerified?: boolean }>;
  };
  const authUser = lookupData.users?.[0];
  if (!authUser?.localId || !authUser.email) return null;
  return {
    uid: authUser.localId,
    email: authUser.email,
    emailVerified: Boolean(authUser.emailVerified),
  };
}

async function verifyAdminCaller(idToken: string): Promise<{ uid: string; email: string } | null> {
  const authUser = await lookupFirebaseUser(idToken);
  if (!authUser || !authUser.emailVerified) return null;

  if (authUser.email.toLowerCase() === ADMIN_NOTIFICATION_EMAIL) {
    return { uid: authUser.uid, email: authUser.email };
  }

  const dbId = firebaseConfig.firestoreDatabaseId || '(default)';
  const profileUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    firebaseConfig.projectId
  )}/databases/${encodeURIComponent(dbId)}/documents/profiles/${encodeURIComponent(authUser.uid)}`;
  const profileRes = await fetch(profileUrl, {
    headers: { Authorization: `Bearer ${idToken}` },
  });
  if (!profileRes.ok) return null;
  const profileDoc = (await profileRes.json()) as {
    fields?: { role?: { stringValue?: string } };
  };
  if (profileDoc.fields?.role?.stringValue === 'ADMIN') {
    return { uid: authUser.uid, email: authUser.email };
  }
  return null;
}

async function verifyVerifiedUser(
  idToken: string
): Promise<{ ok: true; uid: string; email: string } | { ok: false; status: number; error: string }> {
  const authUser = await lookupFirebaseUser(idToken);
  if (!authUser) {
    return { ok: false, status: 401, error: 'Session invalide ou expirée.' };
  }
  if (!authUser.emailVerified) {
    return { ok: false, status: 403, error: 'Veuillez vérifier votre adresse e-mail.' };
  }
  return { ok: true, uid: authUser.uid, email: authUser.email };
}

function formatAiErrorMessage(err: any, fallback: string): string {
  const raw = String(err?.message || '');
  const lower = raw.toLowerCase();
  if (
    lower.includes('api_key_invalid') ||
    lower.includes('api key not valid') ||
    lower.includes('permission_denied') ||
    lower.includes('invalid x-api-key') ||
    lower.includes('incorrect api key') ||
    lower.includes('invalid_api_key') ||
    lower.includes('unauthorized') ||
    lower.includes('http 401') ||
    lower.includes('http 403')
  ) {
    return 'Clé API invalide ou refusée par le fournisseur. Vérifiez la clé et le fournisseur dans Paramètres > Intelligence Artificielle.';
  }
  if (lower.includes('resource_exhausted') || lower.includes('429') || lower.includes('quota') || lower.includes('rate limit')) {
    return 'Quota ou limite de requêtes temporairement atteint sur ce fournisseur IA. Réessayez dans un instant.';
  }
  if (lower.includes('model') && (lower.includes('not found') || lower.includes('does not exist') || lower.includes('404'))) {
    return 'Modèle IA introuvable pour cette clé. Vérifiez ou modifiez le nom du modèle dans Paramètres > Intelligence Artificielle.';
  }
  return raw || fallback;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '512kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      emailConfigured: Boolean(process.env.RESEND_API_KEY || process.env.EMAIL_WEBHOOK_URL),
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
    });
  });

  // Morocco Legal Payment configuration (no secrets exposed)
  app.get('/api/payments/config', (_req, res) => {
    const bankRib = process.env.MA_BANK_RIB?.trim() || '';
    const cmiCheckoutUrl = process.env.CMI_CHECKOUT_URL?.trim() || '';
    res.json({
      currency: 'MAD',
      monthlyMad: 49,
      annualMad: 390,
      bankName: process.env.MA_BANK_NAME?.trim() || 'Banque Marocaine (RIB à configurer par l’administration)',
      bankBeneficiary: process.env.MA_BANK_BENEFICIARY?.trim() || 'EVO STUDY Éducation Maroc',
      bankRib,
      bankConfigured: Boolean(bankRib),
      cmiCheckoutUrl,
      cmiConfigured: Boolean(cmiCheckoutUrl),
    });
  });

  // Optional Spotify OAuth (graceful & non-blocking when credentials are absent)
  app.get('/api/spotify/config', (_req, res) => {
    const oauthConfigured = Boolean(
      process.env.SPOTIFY_CLIENT_ID?.trim() && process.env.SPOTIFY_CLIENT_SECRET?.trim()
    );
    res.json({ oauthConfigured });
  });

  app.get('/api/spotify/auth-url', (req, res) => {
    const clientId = process.env.SPOTIFY_CLIENT_ID?.trim();
    const clientSecret = process.env.SPOTIFY_CLIENT_SECRET?.trim();
    if (!clientId || !clientSecret) {
      return res.status(400).json({
        error: 'OAuth Spotify non configuré côté serveur (vous pouvez coller directement un lien Spotify ci-dessous).',
      });
    }
    const baseOrigin = sanitizeAppOrigin(req.query.origin, req);
    const redirectUri = `${baseOrigin}/auth/spotify/callback`;
    const state = crypto.randomBytes(16).toString('hex');

    res.cookie('evo_sp_state', `${state}|${redirectUri}`, {
      httpOnly: true,
      secure: true,
      sameSite: 'none',
      maxAge: 10 * 60 * 1000,
    });

    const params = new URLSearchParams({
      client_id: clientId,
      response_type: 'code',
      redirect_uri: redirectUri,
      scope: 'user-read-private',
      state,
      show_dialog: 'false',
    });
    return res.json({ url: `https://accounts.spotify.com/authorize?${params.toString()}` });
  });

  app.get(['/auth/spotify/callback', '/auth/spotify/callback/'], async (req, res) => {
    const code = typeof req.query.code === 'string' ? req.query.code : '';
    const state = typeof req.query.state === 'string' ? req.query.state : '';
    const clientId = process.env.SPOTIFY_CLIENT_ID?.trim();
    const clientSecret = process.env.SPOTIFY_CLIENT_SECRET?.trim();

    const cookies = parseCookies(req);
    const stored = cookies.evo_sp_state || '';
    const [expectedState, storedRedirect] = stored.split('|');

    const renderPopupPage = (ok: boolean, message: string) => `<!DOCTYPE html>
<html lang="fr">
  <head><meta charset="utf-8" /><title>Connexion Spotify — EVO STUDY</title></head>
  <body style="font-family:system-ui,sans-serif;background:#FAF9F6;color:#1A1918;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;padding:24px;">
    <div style="max-width:420px;background:#FFFFFF;border:1px solid #E6E3DC;border-radius:8px;padding:24px;text-align:center;">
      <p style="font-size:15px;font-weight:600;margin:0 0 8px 0;">${escapeHtml(message)}</p>
      <p style="font-size:12px;color:#5C5852;margin:0;">Cette fenêtre va se fermer automatiquement.</p>
    </div>
    <script>
      if (window.opener) {
        window.opener.postMessage({ type: '${ok ? 'SPOTIFY_OAUTH_SUCCESS' : 'SPOTIFY_OAUTH_ERROR'}', message: ${JSON.stringify(message)} }, '*');
      }
      setTimeout(function() { window.close(); }, 900);
    </script>
  </body>
</html>`;

    res.clearCookie('evo_sp_state', { httpOnly: true, secure: true, sameSite: 'none' });

    if (!code || !clientId || !clientSecret || !expectedState || state !== expectedState) {
      return res.status(400).send(renderPopupPage(false, 'Autorisation Spotify annulée ou invalide.'));
    }

    const redirectUri = storedRedirect || `${sanitizeAppOrigin(undefined, req)}/auth/spotify/callback`;
    try {
      const authHeader = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');
      const tokenRes = await fetch('https://accounts.spotify.com/api/token', {
        method: 'POST',
        headers: {
          Authorization: `Basic ${authHeader}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: new URLSearchParams({
          grant_type: 'authorization_code',
          code,
          redirect_uri: redirectUri,
        }),
      });

      if (!tokenRes.ok) {
        return res.status(400).send(renderPopupPage(false, 'Échec de validation du jeton Spotify.'));
      }
      const tokenData = (await tokenRes.json()) as { access_token?: string; expires_in?: number };
      if (!tokenData.access_token) {
        return res.status(400).send(renderPopupPage(false, 'Jeton Spotify absent dans la réponse.'));
      }

      res.cookie('evo_sp_token', tokenData.access_token, {
        httpOnly: true,
        secure: true,
        sameSite: 'none',
        maxAge: Math.min(3600, Number(tokenData.expires_in) || 3600) * 1000,
      });

      return res.send(renderPopupPage(true, 'Compte Spotify connecté à EVO STUDY.'));
    } catch {
      return res.status(500).send(renderPopupPage(false, 'Erreur lors de la connexion Spotify.'));
    }
  });

  app.get('/api/spotify/me', async (req, res) => {
    const cookies = parseCookies(req);
    const token = cookies.evo_sp_token;
    if (!token) {
      return res.json({ connected: false });
    }
    try {
      const meRes = await fetch('https://api.spotify.com/v1/me', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!meRes.ok) {
        res.clearCookie('evo_sp_token', { httpOnly: true, secure: true, sameSite: 'none' });
        return res.json({ connected: false });
      }
      const me = (await meRes.json()) as { display_name?: string; id?: string; product?: string };
      return res.json({
        connected: true,
        displayName: me.display_name || me.id || 'Compte Spotify',
        product: me.product || null,
      });
    } catch {
      return res.json({ connected: false });
    }
  });

  app.post('/api/spotify/logout', (_req, res) => {
    res.clearCookie('evo_sp_token', { httpOnly: true, secure: true, sameSite: 'none' });
    return res.json({ ok: true });
  });

  // Notify hardcoded admin (reda.elhajji.43@gmail.com) when a student submits a demo request
  app.post('/api/email/notify-admin-demo', async (req, res) => {
    try {
      const clientIp = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'unknown').split(',')[0].trim();
      if (!checkDemoNotifyRateLimit(clientIp)) {
        return res.status(429).json({ sent: false, fallback: 'mailto', error: 'Trop de requêtes récentes.' });
      }

      const { requestId, fullName, email, schoolOrLevel, objective, appOrigin } = req.body ?? {};
      if (typeof fullName !== 'string' || fullName.trim().length < 2 || fullName.length > 120) {
        return res.status(400).json({ error: 'Nom complet invalide.' });
      }
      if (typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) || email.length > 200) {
        return res.status(400).json({ error: 'Adresse e-mail invalide.' });
      }
      if (typeof schoolOrLevel !== 'string' || schoolOrLevel.trim().length < 2 || schoolOrLevel.length > 120) {
        return res.status(400).json({ error: 'Établissement / niveau invalide.' });
      }

      const cleanId = typeof requestId === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(requestId) ? requestId : 'N/A';
      const cleanName = fullName.trim();
      const cleanEmail = email.trim().toLowerCase();
      const cleanSchool = schoolOrLevel.trim();
      const cleanObjective = typeof objective === 'string' ? objective.trim().slice(0, 500) : '';
      const dateLabel = new Date().toLocaleString('fr-FR', { dateStyle: 'long', timeStyle: 'short' });
      const baseOrigin = sanitizeAppOrigin(appOrigin, req);
      const adminReviewUrl = `${baseOrigin}/?admin=demo-requests`;

      const subject = `EVO STUDY — Nouvelle demande de démo Premium (${cleanName})`;
      const textBody = [
        'Nouvelle demande d’accès démo Premium EVO STUDY',
        '',
        `Référence : ${cleanId}`,
        `Nom complet : ${cleanName}`,
        `E-mail du demandeur : ${cleanEmail}`,
        `Établissement / Niveau : ${cleanSchool}`,
        `Objectif : ${cleanObjective || 'Non précisé'}`,
        `Date : ${dateLabel}`,
        '',
        `Examiner la demande (Accepter / Refuser) : ${adminReviewUrl}`,
      ].join('\n');

      const htmlBody = `<div style="font-family:sans-serif;color:#1A1918;max-width:600px;line-height:1.6;">
        <h2 style="margin-bottom:12px;">EVO STUDY — Nouvelle demande de démo Premium</h2>
        <p>Un étudiant vient de soumettre une demande d'essai Premium de 14 jours :</p>
        <table style="width:100%;border-collapse:collapse;margin:16px 0;font-size:14px;">
          <tr><td style="padding:8px;border:1px solid #E6E3DC;font-weight:600;">Nom</td><td style="padding:8px;border:1px solid #E6E3DC;">${escapeHtml(cleanName)}</td></tr>
          <tr><td style="padding:8px;border:1px solid #E6E3DC;font-weight:600;">E-mail</td><td style="padding:8px;border:1px solid #E6E3DC;">${escapeHtml(cleanEmail)}</td></tr>
          <tr><td style="padding:8px;border:1px solid #E6E3DC;font-weight:600;">Établissement / Niveau</td><td style="padding:8px;border:1px solid #E6E3DC;">${escapeHtml(cleanSchool)}</td></tr>
          <tr><td style="padding:8px;border:1px solid #E6E3DC;font-weight:600;">Objectif</td><td style="padding:8px;border:1px solid #E6E3DC;">${escapeHtml(cleanObjective || 'Non précisé')}</td></tr>
          <tr><td style="padding:8px;border:1px solid #E6E3DC;font-weight:600;">Date</td><td style="padding:8px;border:1px solid #E6E3DC;">${escapeHtml(dateLabel)}</td></tr>
        </table>
        <p style="margin-top:20px;">
          <a href="${escapeHtml(adminReviewUrl)}" style="display:inline-block;background:#C96442;color:#FFFFFF;text-decoration:none;padding:10px 18px;border-radius:6px;font-weight:600;">
            Accepter ou refuser dans la Console Admin
          </a>
        </p>
      </div>`;

      const result = await dispatchTransactionalEmail({
        to: ADMIN_NOTIFICATION_EMAIL,
        subject,
        text: textBody,
        html: htmlBody,
        metadata: {
          event: 'DEMO_REQUEST_ADMIN_ALERT',
          requestId: cleanId,
          applicantEmail: cleanEmail,
          adminReviewUrl,
        },
      });

      return res.json({
        ...result,
        fallback: result.sent ? undefined : 'mailto',
        adminEmail: ADMIN_NOTIFICATION_EMAIL,
        adminReviewUrl,
      });
    } catch (err) {
      console.error('Error in /api/email/notify-admin-demo:', err);
      return res.status(500).json({ sent: false, fallback: 'mailto', error: "Erreur lors de l'alerte administrateur." });
    }
  });

  // Admin dispatch to applicant when approving/rejecting a demo request
  app.post('/api/email/send-demo', async (req, res) => {
    try {
      const authHeader = req.headers.authorization || '';
      const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
      if (!token) {
        return res.status(401).json({ error: 'Authentification requise.' });
      }
      const admin = await verifyAdminCaller(token);
      if (!admin) {
        return res.status(403).json({ error: 'Accès réservé aux administrateurs.' });
      }

      const { to, fullName, type, activationCode, expiresAtIso, rejectionReason } = req.body ?? {};
      if (typeof to !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to) || to.length > 200) {
        return res.status(400).json({ error: 'Adresse e-mail destinataire invalide.' });
      }
      if (typeof fullName !== 'string' || fullName.trim().length < 1 || fullName.length > 120) {
        return res.status(400).json({ error: 'Nom complet invalide.' });
      }
      if (type !== 'APPROVED' && type !== 'REJECTED') {
        return res.status(400).json({ error: "Type d'e-mail invalide." });
      }

      const cleanName = fullName.trim();
      const safeNameHtml = escapeHtml(cleanName);
      const cleanCode = typeof activationCode === 'string' ? activationCode.trim() : '';
      const safeCodeHtml = escapeHtml(cleanCode);
      const cleanExpiry = typeof expiresAtIso === 'string' ? expiresAtIso : '';
      const safeReasonHtml =
        typeof rejectionReason === 'string' && rejectionReason.trim()
          ? escapeHtml(rejectionReason.trim())
          : '';

      const subject =
        type === 'APPROVED'
          ? 'EVO STUDY — Votre code d’accès démo Premium'
          : 'EVO STUDY — Réponse à votre demande de démo Premium';

      const textBody =
        type === 'APPROVED'
          ? `Bonjour ${cleanName},\n\nVotre demande de démo Premium EVO STUDY a été approuvée.\n\nCode d'activation : ${cleanCode}\nE-mail associé : ${to}\nValable jusqu'au : ${cleanExpiry}\n\nConnectez-vous ou créez votre compte avec cette adresse e-mail sur EVO STUDY, puis ouvrez l'onglet « Activer un code démo ».\n\nL'équipe EVO STUDY`
          : `Bonjour ${cleanName},\n\nVotre demande d'accès démo Premium EVO STUDY n'a pas été retenue pour le moment.${
              rejectionReason ? `\nMotif : ${rejectionReason}` : ''
            }\n\nVous pouvez néanmoins créer un compte gratuit sur EVO STUDY à tout moment.\n\nL'équipe EVO STUDY`;

      const htmlBody =
        type === 'APPROVED'
          ? `<div style="font-family:sans-serif;color:#1A1918;max-width:560px;line-height:1.6;">
              <h2 style="margin-bottom:12px;">EVO STUDY — Accès Démo Premium approuvé</h2>
              <p>Bonjour ${safeNameHtml},</p>
              <p>Votre demande d'accès démo Premium a été validée.</p>
              <div style="background:#FAF9F6;border:1px solid #E6E3DC;padding:16px;border-radius:8px;margin:16px 0;">
                <p style="margin:0 0 6px 0;font-size:12px;color:#5C5852;">Code d'activation (valable 7 jours)</p>
                <p style="margin:0;font-family:monospace;font-size:20px;font-weight:700;letter-spacing:0.05em;">${safeCodeHtml}</p>
              </div>
              <p>Ce code débloque l'accès <strong>Premium Démo</strong> pendant 14 jours lorsqu'il est activé avec l'adresse <strong>${escapeHtml(
                to
              )}</strong>.</p>
            </div>`
          : `<div style="font-family:sans-serif;color:#1A1918;max-width:560px;line-height:1.6;">
              <h2 style="margin-bottom:12px;">EVO STUDY — Suivi de votre demande</h2>
              <p>Bonjour ${safeNameHtml},</p>
              <p>Votre demande d'accès démo Premium n'a pas été retenue pour le moment.</p>
              ${safeReasonHtml ? `<p><strong>Motif :</strong> ${safeReasonHtml}</p>` : ''}
              <p>Vous pouvez utiliser l'accès gratuit standard dès maintenant sur EVO STUDY.</p>
            </div>`;

      const result = await dispatchTransactionalEmail({
        to,
        subject,
        text: textBody,
        html: htmlBody,
        metadata: { fullName: cleanName, type, activationCode: cleanCode },
      });

      if (!result.sent && result.error) {
        return res.status(502).json({ sent: false, fallback: 'mailto', error: result.error });
      }
      return res.json({ ...result, fallback: result.sent ? undefined : 'mailto' });
    } catch (err) {
      console.error('Error in /api/email/send-demo:', err);
      return res.status(500).json({ error: "Erreur interne lors de l'envoi de l'e-mail." });
    }
  });

  // Notify admin (reda.elhajji.43@gmail.com) when a student submits a Morocco MAD payment order
  app.post('/api/email/notify-admin-payment', async (req, res) => {
    try {
      const authHeader = req.headers.authorization || '';
      const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
      if (!token) {
        return res.status(401).json({ error: 'Authentification requise.' });
      }
      const caller = await lookupFirebaseUser(token);
      if (!caller || !caller.emailVerified) {
        return res.status(403).json({ error: 'Compte vérifié requis.' });
      }

      const { orderReference, billingCycle, amountMad, paymentMethod, proofReference, fullName, appOrigin } =
        req.body ?? {};
      const cleanOrder = typeof orderReference === 'string' ? orderReference.trim().slice(0, 64) : 'N/A';
      const cleanName = typeof fullName === 'string' ? fullName.trim().slice(0, 120) : caller.email;
      const cleanProof = typeof proofReference === 'string' ? proofReference.trim().slice(0, 300) : 'En attente';
      const baseOrigin = sanitizeAppOrigin(appOrigin, req);
      const adminReviewUrl = `${baseOrigin}/?admin=payments`;

      const subject = `EVO STUDY — Nouveau paiement MAD à valider (${cleanOrder})`;
      const textBody = [
        'Nouvelle commande Premium Maroc (MAD) soumise sur EVO STUDY',
        '',
        `Référence : ${cleanOrder}`,
        `Étudiant : ${cleanName} (${caller.email})`,
        `Formule : ${billingCycle === 'ANNUAL' ? 'Annuel (390 MAD)' : 'Mensuel (49 MAD)'}`,
        `Montant : ${Number(amountMad) || 0} MAD`,
        `Méthode : ${String(paymentMethod || '')}`,
        `Preuve / Référence client : ${cleanProof}`,
        '',
        `Valider ou refuser dans l'Administration : ${adminReviewUrl}`,
      ].join('\n');

      const htmlBody = `<div style="font-family:sans-serif;color:#1A1918;max-width:600px;line-height:1.6;">
        <h2 style="margin-bottom:12px;">EVO STUDY — Paiement Maroc (MAD) à vérifier</h2>
        <p>Un étudiant vient d'enregistrer une commande d'abonnement Premium :</p>
        <table style="width:100%;border-collapse:collapse;margin:16px 0;font-size:14px;">
          <tr><td style="padding:8px;border:1px solid #E6E3DC;font-weight:600;">Référence</td><td style="padding:8px;border:1px solid #E6E3DC;">${escapeHtml(cleanOrder)}</td></tr>
          <tr><td style="padding:8px;border:1px solid #E6E3DC;font-weight:600;">Étudiant</td><td style="padding:8px;border:1px solid #E6E3DC;">${escapeHtml(cleanName)} (${escapeHtml(caller.email)})</td></tr>
          <tr><td style="padding:8px;border:1px solid #E6E3DC;font-weight:600;">Formule</td><td style="padding:8px;border:1px solid #E6E3DC;">${billingCycle === 'ANNUAL' ? 'Premium Annuel — 390 MAD' : 'Premium Mensuel — 49 MAD'}</td></tr>
          <tr><td style="padding:8px;border:1px solid #E6E3DC;font-weight:600;">Méthode</td><td style="padding:8px;border:1px solid #E6E3DC;">${escapeHtml(String(paymentMethod || ''))}</td></tr>
          <tr><td style="padding:8px;border:1px solid #E6E3DC;font-weight:600;">Justificatif</td><td style="padding:8px;border:1px solid #E6E3DC;">${escapeHtml(cleanProof)}</td></tr>
        </table>
        <p><a href="${escapeHtml(adminReviewUrl)}" style="display:inline-block;background:#C96442;color:#FFFFFF;text-decoration:none;padding:10px 18px;border-radius:6px;font-weight:600;">Ouvrir la validation des paiements</a></p>
      </div>`;

      const result = await dispatchTransactionalEmail({
        to: ADMIN_NOTIFICATION_EMAIL,
        subject,
        text: textBody,
        html: htmlBody,
        metadata: { event: 'PAYMENT_ADMIN_ALERT', orderReference: cleanOrder, userEmail: caller.email },
      });

      return res.json({
        ...result,
        fallback: result.sent ? undefined : 'mailto',
        adminEmail: ADMIN_NOTIFICATION_EMAIL,
        adminReviewUrl,
      });
    } catch (err) {
      console.error('Error in /api/email/notify-admin-payment:', err);
      return res.status(500).json({ sent: false, fallback: 'mailto', error: "Erreur lors de l'alerte paiement." });
    }
  });

  // AI Diagnostic Route: Test any configured AI API key (user override or server env)
  app.post('/api/ai/test', async (req, res) => {
    try {
      const authHeader = req.headers.authorization || '';
      const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
      if (!token) {
        return res.status(401).json({ error: 'Authentification requise.' });
      }
      const access = await verifyVerifiedUser(token);
      if ('error' in access) {
        return res.status(access.status).json({ error: access.error });
      }

      const resolved = resolveAiConfig(req);
      if (resolved.error) {
        return res.status(400).json({ error: resolved.error });
      }
      if (!resolved.config) {
        return res.status(400).json({
          error:
            'Aucune clé API détectée. Saisissez votre clé (Gemini, OpenAI, Claude, Mistral, Groq, OpenRouter…) ci-dessous.',
        });
      }

      const reply = await callMultiProviderText({
        config: resolved.config,
        systemInstruction: 'Réponds brièvement en un seul mot.',
        userPrompt: 'Réponds uniquement par "OK".',
        expectJson: false,
      });

      return res.json({
        ok: true,
        source: resolved.config.source,
        provider: resolved.config.provider,
        model: resolved.config.model,
        message:
          resolved.config.source === 'user'
            ? `Clé personnelle valide (${resolved.config.provider.toUpperCase()} · ${resolved.config.model}) : ${reply || 'OK'}`
            : `Clé serveur opérationnelle (${reply || 'OK'}).`,
      });
    } catch (err: any) {
      return res.status(400).json({
        error: formatAiErrorMessage(err, 'Échec du test de connexion IA.'),
      });
    }
  });

  // Free AI Route 1: Generate optimized study schedule across any configured provider
  app.post('/api/ai/generate-schedule', async (req, res) => {
    try {
      const authHeader = req.headers.authorization || '';
      const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
      if (!token) {
        return res.status(401).json({ error: 'Authentification requise.' });
      }
      const access = await verifyVerifiedUser(token);
      if ('error' in access) {
        return res.status(access.status).json({ error: access.error });
      }

      const resolved = resolveAiConfig(req);
      if (resolved.error) {
        return res.status(400).json({ error: resolved.error });
      }
      if (!resolved.config) {
        return res.status(503).json({
          error:
            'Aucune clé API configurée. Ajoutez une clé dans Paramètres > Intelligence Artificielle ou utilisez le moteur algorithmique intégré.',
        });
      }

      const { startDate, daysCount, dailyTargetsByWeekday, blockedWindows, subjects, tasks, dueFlashcardsCount, objectiveNote } =
        req.body ?? {};
      const cleanDays = Math.max(1, Math.min(14, Number(daysCount) || 7));
      const cleanStart = typeof startDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(startDate)
        ? startDate
        : new Date().toISOString().slice(0, 10);

      const promptPayload = {
        startDate: cleanStart,
        daysCount: cleanDays,
        dailyTargetsByWeekday: Array.isArray(dailyTargetsByWeekday) ? dailyTargetsByWeekday.slice(0, 7) : [2, 2, 2, 2, 2, 3, 2],
        blockedWindows: Array.isArray(blockedWindows) ? blockedWindows.slice(0, 10) : [],
        subjects: Array.isArray(subjects) ? subjects.slice(0, 20) : [],
        pendingTasks: Array.isArray(tasks) ? tasks.slice(0, 35) : [],
        dueFlashcardsCount: Number(dueFlashcardsCount) || 0,
        objectiveNote: typeof objectiveNote === 'string' ? objectiveNote.slice(0, 400) : '',
      };

      const userPrompt = `Génère un planning d'étude réaliste, équilibré et sans surcharge pour un étudiant sur ${cleanDays} jours à partir du ${cleanStart}.
Données étudiant : ${JSON.stringify(promptPayload)}
Règles strictes :
- Respecte les créneaux bloqués (blockedWindows) et la charge journalière cible par jour de la semaine (Lundi=index 0 .. Dimanche=index 6).
- Priorise les examens imminents, les devoirs urgents et les matières avec une moyenne inférieure à la cible.
- Si dueFlashcardsCount > 0, insère au moins 1 ou 2 blocs courts de révision Flashcards SRS (20-30 min).
- Chaque créneau dure entre 25 et 90 minutes avec startTime au format HH:mm et date au format YYYY-MM-DD.
- Rédige tous les titres, résumés et justifications en français clair et sobre.
Format JSON attendu :
{
  "summary": "Synthèse en 2 phrases max",
  "blocks": [
    {
      "date": "YYYY-MM-DD",
      "startTime": "HH:mm",
      "durationMinutes": 45,
      "title": "Intitulé",
      "subjectName": "Matière",
      "taskType": "HOMEWORK | EXAM | REVISION | PROJECT",
      "priority": "LOW | MEDIUM | HIGH",
      "rationale": "Justification"
    }
  ]
}`;

      const rawText = await callMultiProviderText({
        config: resolved.config,
        systemInstruction:
          'Tu es un conseiller pédagogique rigoureux pour EVO STUDY. Produis uniquement du JSON conforme au schéma demandé, sans exagération ni promesse irréaliste.',
        userPrompt,
        expectJson: true,
        geminiSchema: {
          type: Type.OBJECT,
          properties: {
            summary: {
              type: Type.STRING,
              description: 'Synthèse méthodologique en 2 phrases maximum en français.',
            },
            blocks: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  date: { type: Type.STRING, description: 'Date YYYY-MM-DD' },
                  startTime: { type: Type.STRING, description: 'Heure début HH:mm' },
                  durationMinutes: { type: Type.INTEGER, description: 'Durée en minutes (25 à 90)' },
                  title: { type: Type.STRING, description: 'Intitulé précis du bloc de travail' },
                  subjectName: { type: Type.STRING, description: 'Nom exact de la matière concernée' },
                  taskType: { type: Type.STRING, description: 'HOMEWORK, EXAM, REVISION ou PROJECT' },
                  priority: { type: Type.STRING, description: 'LOW, MEDIUM ou HIGH' },
                  rationale: { type: Type.STRING, description: 'Courte justification pédagogique' },
                },
              },
            },
          },
        },
      });

      const parsed = JSON.parse(extractJsonText(rawText || '{}'));
      return res.json({
        summary: typeof parsed.summary === 'string' ? parsed.summary : 'Planning généré par IA.',
        blocks: Array.isArray(parsed.blocks) ? parsed.blocks : [],
      });
    } catch (err: any) {
      console.error('Error in /api/ai/generate-schedule:', err);
      return res.status(502).json({
        error: formatAiErrorMessage(err, 'Erreur lors de la génération du planning IA.'),
      });
    }
  });

  // Free AI Route 2: Course / StudyNote -> Structured Summary & Flashcards across any configured provider
  app.post('/api/ai/note-to-flashcards', async (req, res) => {
    try {
      const authHeader = req.headers.authorization || '';
      const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
      if (!token) {
        return res.status(401).json({ error: 'Authentification requise.' });
      }
      const access = await verifyVerifiedUser(token);
      if ('error' in access) {
        return res.status(access.status).json({ error: access.error });
      }

      const resolved = resolveAiConfig(req);
      if (resolved.error) {
        return res.status(400).json({ error: resolved.error });
      }
      if (!resolved.config) {
        return res.status(503).json({
          error:
            'Aucune clé API configurée. Ajoutez une clé dans Paramètres > Intelligence Artificielle ou créez vos flashcards manuellement.',
        });
      }

      const { title, content, subjectName, maxCards } = req.body ?? {};
      if (typeof content !== 'string' || content.trim().length < 20) {
        return res.status(400).json({ error: 'Le contenu du cours est trop court (minimum 20 caractères).' });
      }
      const countTarget = Math.max(3, Math.min(20, Number(maxCards) || 8));

      const userPrompt = `Analyse ce cours / cette fiche étudiante et produis :
1) Une synthèse en 4 à 6 points clés structurés (summaryPoints).
2) Une idée directrice à retenir (keyTakeaway).
3) Exactement ${countTarget} flashcards questions/réponses précises et mémorisables pour révision espacée.

Matière : ${typeof subjectName === 'string' ? subjectName.slice(0, 80) : 'Général'}
Titre : ${typeof title === 'string' ? title.slice(0, 160) : 'Cours'}
Contenu :
${content.slice(0, 24000)}

Format JSON attendu :
{
  "keyTakeaway": "Idée essentielle en 1 phrase",
  "summaryPoints": ["Point 1", "Point 2"],
  "cards": [
    { "front": "Question au recto", "back": "Réponse exacte au verso", "tag": "Notion clé" }
  ]
}`;

      const rawText = await callMultiProviderText({
        config: resolved.config,
        systemInstruction:
          'Tu es un assistant pédagogique universitaire français. Formule des questions directes et des réponses exactes, concises et fidèles au cours fourni.',
        userPrompt,
        expectJson: true,
        geminiSchema: {
          type: Type.OBJECT,
          properties: {
            keyTakeaway: { type: Type.STRING, description: 'Idée essentielle à retenir en 1 phrase.' },
            summaryPoints: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: 'Liste de 4 à 6 points de synthèse clairs.',
            },
            cards: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  front: { type: Type.STRING, description: 'Question ou notion au recto' },
                  back: { type: Type.STRING, description: 'Réponse claire et exacte au verso' },
                  tag: { type: Type.STRING, description: 'Mot-clé court (optionnel)' },
                },
              },
            },
          },
        },
      });

      const parsed = JSON.parse(extractJsonText(rawText || '{}'));
      return res.json({
        keyTakeaway: typeof parsed.keyTakeaway === 'string' ? parsed.keyTakeaway : '',
        summaryPoints: Array.isArray(parsed.summaryPoints) ? parsed.summaryPoints : [],
        cards: Array.isArray(parsed.cards) ? parsed.cards : [],
      });
    } catch (err: any) {
      console.error('Error in /api/ai/note-to-flashcards:', err);
      return res.status(502).json({
        error: formatAiErrorMessage(err, 'Erreur lors de la synthèse IA.'),
      });
    }
  });

  // Free AI Route 3: Study Assist (short/detailed summary, practice questions, chapter plan, simplify)
  app.post('/api/ai/study-assist', async (req, res) => {
    try {
      const authHeader = req.headers.authorization || '';
      const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
      if (!token) {
        return res.status(401).json({ error: 'Authentification requise.' });
      }
      const access = await verifyVerifiedUser(token);
      if ('error' in access) {
        return res.status(access.status).json({ error: access.error });
      }

      const resolved = resolveAiConfig(req);
      if (resolved.error) {
        return res.status(400).json({ error: resolved.error });
      }
      if (!resolved.config) {
        return res.status(503).json({
          error:
            'Aucune clé API configurée. Ajoutez une clé dans Paramètres > Intelligence Artificielle.',
        });
      }

      const { mode, title, content, subjectName } = req.body ?? {};
      if (typeof content !== 'string' || content.trim().length < 15) {
        return res.status(400).json({ error: 'Le texte du cours est trop court (minimum 15 caractères).' });
      }

      const modeInstructions: Record<string, { label: string; prompt: string }> = {
        summary_short: {
          label: 'Résumé court',
          prompt:
            'Produis un résumé synthétique et structuré en 5 à 7 puces directes (sans blabla) mettant en évidence les définitions et idées clés.',
        },
        summary_detailed: {
          label: 'Synthèse détaillée',
          prompt:
            'Produis une fiche de révision complète structurée avec : 1) Idée générale, 2) Notions & définitions précises, 3) Formules/Méthodes, 4) Pièges fréquents.',
        },
        practice_questions: {
          label: "Questions d'entraînement",
          prompt:
            'Génère 5 questions d’entraînement progressives (avec leurs réponses brèves en dessous) pour tester la compréhension réelle de ce chapitre.',
        },
        chapter_plan: {
          label: "Plan d'attaque du chapitre",
          prompt:
            'Propose un plan d’apprentissage en 4 étapes chronométrées (compréhension, fiche, exercices types, mémorisation active) adapté à ce contenu.',
        },
        simplify: {
          label: 'Explication simple et claire',
          prompt:
            'Réexplique ce concept ou ce cours dans un langage très simple, clair, progressif et concret, avec une analogie ou un exemple simple.',
        },
      };

      const selected = modeInstructions[String(mode || 'summary_short')] || modeInstructions.summary_short;
      const userPrompt = `${selected.prompt}

Matière : ${typeof subjectName === 'string' ? subjectName.slice(0, 80) : 'Général'}
Titre : ${typeof title === 'string' ? title.slice(0, 160) : 'Fiche de cours'}

Contenu :
${content.slice(0, 24000)}`;

      const rawText = await callMultiProviderText({
        config: resolved.config,
        systemInstruction:
          'Tu es un tuteur universitaire français rigoureux, sobre et pédagogue. Réponds uniquement en texte clair structuré, sans markdown superflu excessif.',
        userPrompt,
        expectJson: false,
      });

      return res.json({
        title: selected.label,
        output: rawText.trim(),
      });
    } catch (err: any) {
      console.error('Error in /api/ai/study-assist:', err);
      return res.status(502).json({
        error: formatAiErrorMessage(err, "Erreur lors de l'assistance IA."),
      });
    }
  });

  // Feedback / Contact / Feature Request route -> optional notification to admin email + mailto fallback
  app.post('/api/feedback/submit', async (req, res) => {
    try {
      const authHeader = req.headers.authorization || '';
      const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
      if (!token) {
        return res.status(401).json({ error: 'Authentification requise.' });
      }
      const access = await verifyVerifiedUser(token);
      if ('error' in access) {
        return res.status(access.status).json({ error: access.error });
      }

      const category = typeof req.body?.category === 'string' ? req.body.category.trim().slice(0, 60) : 'Retour';
      const subjectLine = typeof req.body?.subject === 'string' ? req.body.subject.trim().slice(0, 120) : '';
      const message = typeof req.body?.message === 'string' ? req.body.message.trim().slice(0, 3000) : '';

      if (message.length < 10) {
        return res.status(400).json({ error: 'Veuillez détailler votre message (au moins 10 caractères).' });
      }

      const emailSubject = `EVO STUDY [${category}] — ${subjectLine || 'Message utilisateur'}`;
      const bodyText = `Expéditeur : ${access.email}\nCatégorie : ${category}\nObjet : ${subjectLine || 'Sans objet'}\n\nMessage :\n${message}`;
      const html = `<p><strong>Expéditeur :</strong> ${escapeHtml(access.email)}</p><p><strong>Catégorie :</strong> ${escapeHtml(category)}</p><p><strong>Objet :</strong> ${escapeHtml(subjectLine || 'Sans objet')}</p><pre style="font-family:sans-serif;white-space:pre-wrap;">${escapeHtml(message)}</pre>`;

      const mailtoHref = `mailto:${encodeURIComponent(ADMIN_NOTIFICATION_EMAIL)}?subject=${encodeURIComponent(
        emailSubject
      )}&body=${encodeURIComponent(bodyText)}`;

      const dispatch = await dispatchTransactionalEmail({
        to: ADMIN_NOTIFICATION_EMAIL,
        subject: emailSubject,
        text: bodyText,
        html,
        metadata: { type: 'user_feedback', userEmail: access.email, category },
      });

      return res.json({
        sent: dispatch.sent,
        mailtoHref,
      });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || "Erreur lors de l'envoi du retour." });
    }
  });


  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`EVO STUDY server listening on http://0.0.0.0:${port}`);
  });
}

startServer();
