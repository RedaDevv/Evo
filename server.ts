import express from 'express';
import fs from 'fs';
import path from 'path';
import net from 'net';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const firebaseConfigPath = path.join(__dirname, 'firebase-applet-config.json');
const firebaseConfig = fs.existsSync(firebaseConfigPath)
  ? JSON.parse(fs.readFileSync(firebaseConfigPath, 'utf-8'))
  : null;

function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function isBlockedHostname(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  if (
    lower === 'localhost' ||
    lower === '127.0.0.1' ||
    lower === '::1' ||
    lower === '0.0.0.0' ||
    lower.endsWith('.local') ||
    lower === 'metadata.google.internal'
  ) {
    return true;
  }
  if (net.isIPv4(lower)) {
    const parts = lower.split('.').map(Number);
    if (parts[0] === 10 || parts[0] === 127 || parts[0] === 0) return true;
    if (parts[0] === 169 && parts[1] === 254) return true;
    if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
    if (parts[0] === 192 && parts[1] === 168) return true;
  }
  return false;
}

async function verifyAdminCaller(idToken: string): Promise<{ uid: string; email: string } | null> {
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

  const isBootstrapAdmin =
    authUser.email.toLowerCase() === 'reda.elhajji.43@gmail.com' && authUser.emailVerified === true;
  if (isBootstrapAdmin) {
    return { uid: authUser.localId, email: authUser.email };
  }

  const dbId = firebaseConfig.firestoreDatabaseId || '(default)';
  const profileUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    firebaseConfig.projectId
  )}/databases/${encodeURIComponent(dbId)}/documents/profiles/${encodeURIComponent(authUser.localId)}`;
  const profileRes = await fetch(profileUrl, {
    headers: { Authorization: `Bearer ${idToken}` },
  });
  if (!profileRes.ok) return null;
  const profileDoc = (await profileRes.json()) as {
    fields?: { role?: { stringValue?: string } };
  };
  if (profileDoc.fields?.role?.stringValue === 'ADMIN') {
    return { uid: authUser.localId, email: authUser.email };
  }
  return null;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '64kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      emailConfigured: Boolean(process.env.RESEND_API_KEY || process.env.EMAIL_WEBHOOK_URL),
    });
  });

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
          ? `<div style="font-family:sans-serif;color:#0F172A;max-width:560px;line-height:1.6;">
              <h2 style="margin-bottom:12px;">EVO STUDY — Accès Démo Premium approuvé</h2>
              <p>Bonjour ${safeNameHtml},</p>
              <p>Votre demande d'accès démo Premium a été validée.</p>
              <div style="background:#F8FAFC;border:1px solid #E2E8F0;padding:16px;border-radius:8px;margin:16px 0;">
                <p style="margin:0 0 6px 0;font-size:12px;color:#475569;">Code d'activation (valable 7 jours)</p>
                <p style="margin:0;font-family:monospace;font-size:20px;font-weight:700;letter-spacing:0.05em;">${safeCodeHtml}</p>
              </div>
              <p>Ce code débloque l'accès <strong>Premium Démo</strong> pendant 14 jours lorsqu'il est activé avec l'adresse <strong>${escapeHtml(
                to
              )}</strong>.</p>
            </div>`
          : `<div style="font-family:sans-serif;color:#0F172A;max-width:560px;line-height:1.6;">
              <h2 style="margin-bottom:12px;">EVO STUDY — Suivi de votre demande</h2>
              <p>Bonjour ${safeNameHtml},</p>
              <p>Votre demande d'accès démo Premium n'a pas été retenue pour le moment.</p>
              ${safeReasonHtml ? `<p><strong>Motif :</strong> ${safeReasonHtml}</p>` : ''}
              <p>Vous pouvez utiliser l'accès gratuit standard dès maintenant sur EVO STUDY.</p>
            </div>`;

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
            to: [to],
            subject,
            text: textBody,
            html: htmlBody,
          }),
        });
        if (!resendRes.ok) {
          const errText = await resendRes.text();
          return res.status(502).json({
            sent: false,
            fallback: 'mailto',
            error: `Échec de l'envoi Resend (${resendRes.status}) : ${errText.slice(0, 200)}`,
          });
        }
        return res.json({ sent: true, provider: 'resend' });
      }

      if (webhookUrl) {
        let parsed: URL;
        try {
          parsed = new URL(webhookUrl);
        } catch {
          return res.status(500).json({ sent: false, fallback: 'mailto', error: 'URL de webhook invalide.' });
        }
        if (parsed.protocol !== 'https:' || isBlockedHostname(parsed.hostname)) {
          return res.status(400).json({ sent: false, fallback: 'mailto', error: 'Hôte webhook non autorisé.' });
        }
        const hookRes = await fetch(parsed.toString(), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ to, fullName: cleanName, type, subject, text: textBody, html: htmlBody, activationCode: cleanCode }),
        });
        if (!hookRes.ok) {
          return res.status(502).json({ sent: false, fallback: 'mailto', error: `Webhook HTTP ${hookRes.status}` });
        }
        return res.json({ sent: true, provider: 'webhook' });
      }

      return res.json({
        sent: false,
        fallback: 'mailto',
        reason: 'EMAIL_SERVICE_NOT_CONFIGURED',
      });
    } catch (err) {
      console.error('Error in /api/email/send-demo:', err);
      return res.status(500).json({ error: "Erreur interne lors de l'envoi de l'e-mail." });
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
