import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Music2, Link2, ExternalLink, LogOut, Trash2, ChevronDown, ChevronUp } from 'lucide-react';

interface SpotifyFocusBlockProps {
  isDark?: boolean;
}

interface ParsedSpotifyResource {
  type: 'playlist' | 'album' | 'track' | 'episode' | 'show';
  id: string;
}

function parseSpotifyInput(raw: string): ParsedSpotifyResource | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const uriMatch = trimmed.match(/^spotify:(playlist|album|track|episode|show):([a-zA-Z0-9]+)$/);
  if (uriMatch) {
    return {
      type: uriMatch[1] as ParsedSpotifyResource['type'],
      id: uriMatch[2],
    };
  }

  const urlMatch = trimmed.match(
    /^https?:\/\/open\.spotify\.com(?:\/intl-[a-z0-9-]+)?\/(playlist|album|track|episode|show)\/([a-zA-Z0-9]+)(?:[/?#].*)?$/i
  );
  if (urlMatch) {
    return {
      type: urlMatch[1].toLowerCase() as ParsedSpotifyResource['type'],
      id: urlMatch[2],
    };
  }

  return null;
}

const STORAGE_KEY = 'evo_spotify_url';

export const SpotifyFocusBlock: React.FC<SpotifyFocusBlockProps> = ({ isDark = false }) => {
  const [rawUrl, setRawUrl] = useState<string>(() => {
    try {
      return localStorage.getItem(STORAGE_KEY) || '';
    } catch {
      return '';
    }
  });
  const [inputValue, setInputValue] = useState<string>(() => {
    try {
      return localStorage.getItem(STORAGE_KEY) || '';
    } catch {
      return '';
    }
  });
  const [isExpanded, setIsExpanded] = useState<boolean>(() => {
    try {
      return Boolean(localStorage.getItem(STORAGE_KEY));
    } catch {
      return false;
    }
  });
  const [urlError, setUrlError] = useState<string | null>(null);

  const [oauthConfigured, setOauthConfigured] = useState(false);
  const [connectedUser, setConnectedUser] = useState<string | null>(null);
  const [oauthBusy, setOauthBusy] = useState(false);

  const parsed = useMemo(() => parseSpotifyInput(rawUrl), [rawUrl]);

  const refreshSpotifyStatus = useCallback(async () => {
    try {
      const [cfgRes, meRes] = await Promise.all([
        fetch('/api/spotify/config'),
        fetch('/api/spotify/me'),
      ]);
      if (cfgRes.ok) {
        const cfg = await cfgRes.json();
        setOauthConfigured(Boolean(cfg.oauthConfigured));
      }
      if (meRes.ok) {
        const me = await meRes.json();
        setConnectedUser(me.connected ? String(me.displayName || 'Spotify') : null);
      }
    } catch {
      // Non-blocking by design
    }
  }, []);

  useEffect(() => {
    refreshSpotifyStatus();
  }, [refreshSpotifyStatus]);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.data?.type === 'SPOTIFY_OAUTH_SUCCESS') {
        setOauthBusy(false);
        refreshSpotifyStatus();
      } else if (event.data?.type === 'SPOTIFY_OAUTH_ERROR') {
        setOauthBusy(false);
        setUrlError(event.data?.message || 'Connexion Spotify annulée.');
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [refreshSpotifyStatus]);

  const handleApplyUrl = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = inputValue.trim();
    if (!cleaned) {
      setRawUrl('');
      setUrlError(null);
      try {
        localStorage.removeItem(STORAGE_KEY);
      } catch {
        // ignore
      }
      return;
    }
    const next = parseSpotifyInput(cleaned);
    if (!next) {
      setUrlError('Lien ou URI Spotify non reconnu (playlist, album, morceau ou podcast).');
      return;
    }
    setUrlError(null);
    setRawUrl(cleaned);
    try {
      localStorage.setItem(STORAGE_KEY, cleaned);
    } catch {
      // ignore
    }
  };

  const handleClear = () => {
    setInputValue('');
    setRawUrl('');
    setUrlError(null);
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }
  };

  const handleConnectOAuth = async () => {
    setOauthBusy(true);
    setUrlError(null);
    try {
      const res = await fetch(`/api/spotify/auth-url?origin=${encodeURIComponent(window.location.origin)}`);
      const data = await res.json();
      if (!res.ok || !data.url) {
        setOauthBusy(false);
        setUrlError(data.error || 'Connexion OAuth Spotify indisponible.');
        return;
      }
      const popup = window.open(
        data.url,
        'evo_spotify_oauth',
        'width=520,height=680,menubar=no,toolbar=no,status=no'
      );
      if (!popup) {
        setOauthBusy(false);
        setUrlError('Autorisez la fenêtre popup dans votre navigateur pour connecter Spotify.');
      }
    } catch {
      setOauthBusy(false);
      setUrlError('Impossible de lancer la connexion Spotify.');
    }
  };

  const handleDisconnectOAuth = async () => {
    try {
      await fetch('/api/spotify/logout', { method: 'POST' });
      setConnectedUser(null);
    } catch {
      // ignore
    }
  };

  const embedSrc = parsed
    ? `https://open.spotify.com/embed/${parsed.type}/${parsed.id}?utm_source=generator${isDark ? '&theme=0' : ''}`
    : null;

  return (
    <div className="pt-3 border-t border-[var(--border)]">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setIsExpanded((prev) => !prev)}
          aria-expanded={isExpanded}
          className="inline-flex items-center gap-1.5 text-xs text-[var(--text-secondary)] hover:text-[var(--text)] transition-colors cursor-pointer"
        >
          <Music2 size={13} className="text-[var(--text-muted)]" />
          <span className="font-medium">Spotify Focus</span>
          <span className="text-[11px] text-[var(--text-muted)]">
            {embedSrc ? '· actif' : '· optionnel'}
          </span>
        </button>

        <div className="flex items-center gap-2.5">
          {isExpanded && oauthConfigured && (
            connectedUser ? (
              <div className="inline-flex items-center gap-2 text-[11px]">
                <span className="font-medium text-emerald-700 dark:text-emerald-300">
                  {connectedUser}
                </span>
                <button
                  type="button"
                  onClick={handleDisconnectOAuth}
                  className="inline-flex items-center gap-1 text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
                  title="Déconnecter le compte Spotify"
                >
                  <LogOut size={11} /> Quitter
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={handleConnectOAuth}
                disabled={oauthBusy}
                className="text-[11px] font-medium text-[var(--accent)] hover:underline inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
              >
                <ExternalLink size={11} />
                {oauthBusy ? 'Connexion…' : 'Connecter'}
              </button>
            )
          )}

          <button
            type="button"
            onClick={() => setIsExpanded((prev) => !prev)}
            className="inline-flex items-center gap-1 text-[11px] text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
          >
            {isExpanded ? (
              <>
                Réduire <ChevronUp size={12} />
              </>
            ) : (
              <>
                Ouvrir <ChevronDown size={12} />
              </>
            )}
          </button>
        </div>
      </div>

      {isExpanded && (
        <div className="mt-3 space-y-2.5">
          <form onSubmit={handleApplyUrl} className="flex items-center gap-1.5">
            <div className="relative flex-1 min-w-0">
              <Link2 size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
              <input
                type="text"
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                placeholder="Coller un lien ou URI Spotify…"
                className="w-full pl-7 pr-2.5 py-1.5 rounded-md border border-[var(--border)] bg-[var(--surface-muted)] text-xs text-[var(--text)] placeholder:text-[var(--text-muted)] focus:outline-none focus:ring-1 focus:ring-[var(--accent)]"
              />
            </div>
            <button
              type="submit"
              className="px-2.5 py-1.5 rounded-md text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text)] hover:bg-[var(--surface-muted)] cursor-pointer whitespace-nowrap"
            >
              Charger
            </button>
            {rawUrl && (
              <button
                type="button"
                onClick={handleClear}
                aria-label="Retirer le lecteur Spotify"
                title="Retirer le lecteur"
                className="p-1.5 rounded-md text-[var(--text-muted)] hover:text-red-600 cursor-pointer"
              >
                <Trash2 size={13} />
              </button>
            )}
          </form>

          {urlError && <p className="text-[11px] text-red-600 dark:text-red-400">{urlError}</p>}

          {embedSrc ? (
            <div className="rounded-md overflow-hidden border border-[var(--border)] bg-[var(--surface-muted)]">
              <iframe
                title="Lecteur Spotify Focus"
                src={embedSrc}
                width="100%"
                height="152"
                allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
                loading="lazy"
                className="block border-0"
              />
            </div>
          ) : (
            <p className="text-[11px] text-[var(--text-muted)] leading-relaxed">
              Collez une playlist lo-fi ou instrumentale Spotify pour l’écouter ici sans quitter votre session.
            </p>
          )}
        </div>
      )}
    </div>
  );
};
