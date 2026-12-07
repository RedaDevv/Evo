import { LocalAudioTrack, RepeatMode, StudyPlaylist } from '../types';

const DB_NAME = 'evo_study_audio_db';
const DB_VERSION = 1;
const STORE_NAME = 'audio_blobs';
const META_STORAGE_KEY = 'evo_study_music_meta_v1';

export interface MusicLibraryMetadata {
  tracks: LocalAudioTrack[];
  playlists: StudyPlaylist[];
  volume: number;
  isMuted: boolean;
  shuffle: boolean;
  repeatMode: RepeatMode;
  pauseOnFocusEnd: boolean;
  lastTrackId: string | null;
}

const DEFAULT_META: MusicLibraryMetadata = {
  tracks: [],
  playlists: [],
  volume: 0.75,
  isMuted: false,
  shuffle: false,
  repeatMode: 'all',
  pauseOnFocusEnd: true,
  lastTrackId: null,
};

function openAudioDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !('indexedDB' in window)) {
      reject(new Error('IndexedDB non pris en charge par ce navigateur.'));
      return;
    }
    const request = window.indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Impossible d’ouvrir le stockage audio.'));
  });
}

export async function saveTrackBlob(trackId: string, blob: Blob): Promise<void> {
  const db = await openAudioDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(blob, trackId);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error || new Error('Erreur lors de l’enregistrement audio.'));
    };
  });
}

export async function getTrackBlob(trackId: string): Promise<Blob | null> {
  const db = await openAudioDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).get(trackId);
    req.onsuccess = () => {
      db.close();
      resolve(req.result instanceof Blob ? req.result : null);
    };
    req.onerror = () => {
      db.close();
      reject(req.error || new Error('Impossible de lire le fichier audio.'));
    };
  });
}

export async function deleteTrackBlob(trackId: string): Promise<void> {
  const db = await openAudioDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(trackId);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error || new Error('Impossible de supprimer le fichier audio.'));
    };
  });
}

export function loadMusicMetadata(): MusicLibraryMetadata {
  try {
    const raw = localStorage.getItem(META_STORAGE_KEY);
    if (!raw) return DEFAULT_META;
    const parsed = JSON.parse(raw) as Partial<MusicLibraryMetadata>;
    return {
      tracks: Array.isArray(parsed.tracks) ? parsed.tracks : [],
      playlists: Array.isArray(parsed.playlists) ? parsed.playlists : [],
      volume:
        typeof parsed.volume === 'number' && Number.isFinite(parsed.volume)
          ? Math.max(0, Math.min(1, parsed.volume))
          : 0.75,
      isMuted: Boolean(parsed.isMuted),
      shuffle: Boolean(parsed.shuffle),
      repeatMode:
        parsed.repeatMode === 'off' || parsed.repeatMode === 'all' || parsed.repeatMode === 'one'
          ? parsed.repeatMode
          : 'all',
      pauseOnFocusEnd: parsed.pauseOnFocusEnd !== undefined ? Boolean(parsed.pauseOnFocusEnd) : true,
      lastTrackId: typeof parsed.lastTrackId === 'string' ? parsed.lastTrackId : null,
    };
  } catch {
    return DEFAULT_META;
  }
}

export function saveMusicMetadata(meta: MusicLibraryMetadata): void {
  try {
    localStorage.setItem(META_STORAGE_KEY, JSON.stringify(meta));
  } catch {
    // non-blocking
  }
}

const SUPPORTED_EXT_RE = /\.(mp3|wav|ogg|m4a)$/i;
const MAX_AUDIO_SIZE_BYTES = 50 * 1024 * 1024;

export function isSupportedAudioFile(file: File): boolean {
  if (!file || file.size <= 0 || file.size > MAX_AUDIO_SIZE_BYTES) return false;
  if (SUPPORTED_EXT_RE.test(file.name)) return true;
  if (file.type && file.type.startsWith('audio/')) return true;
  return false;
}

export function parseTrackMetadataFromFilename(filename: string): {
  title: string;
  artist: string;
} {
  const withoutExt = filename.replace(/\.[^/.]+$/, '').replace(/_/g, ' ').trim();
  if (!withoutExt) {
    return { title: 'Piste audio', artist: 'Fichier local' };
  }
  const dashSplit = withoutExt.split(' - ');
  if (dashSplit.length >= 2 && dashSplit[0].trim() && dashSplit[1].trim()) {
    return {
      artist: dashSplit[0].trim(),
      title: dashSplit.slice(1).join(' - ').trim(),
    };
  }
  return {
    title: withoutExt,
    artist: 'Fichier local',
  };
}

export function readAudioDuration(file: File): Promise<number> {
  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    const probe = new Audio();
    let settled = false;

    const cleanup = (seconds: number) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      probe.removeAttribute('src');
      probe.load();
      URL.revokeObjectURL(objectUrl);
      resolve(Number.isFinite(seconds) && seconds > 0 ? Math.round(seconds) : 0);
    };

    const timer = window.setTimeout(() => cleanup(0), 4000);
    probe.preload = 'metadata';
    probe.onloadedmetadata = () => cleanup(probe.duration);
    probe.onerror = () => cleanup(0);
    probe.src = objectUrl;
  });
}

export function formatAudioTime(seconds: number): string {
  const s = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}
