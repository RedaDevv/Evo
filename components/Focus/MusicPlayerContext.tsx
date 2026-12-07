import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { LocalAudioTrack, RepeatMode, StudyPlaylist } from '../../types';
import {
  deleteTrackBlob,
  getTrackBlob,
  isSupportedAudioFile,
  loadMusicMetadata,
  parseTrackMetadataFromFilename,
  readAudioDuration,
  saveMusicMetadata,
  saveTrackBlob,
} from '../../services/audioLibrary';

export type PlaylistFilter = 'ALL' | 'FAVORITES' | string;

interface MusicPlayerContextValue {
  tracks: LocalAudioTrack[];
  playlists: StudyPlaylist[];
  filteredTracks: LocalAudioTrack[];
  activePlaylistFilter: PlaylistFilter;
  setActivePlaylistFilter: (filter: PlaylistFilter) => void;
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  currentTrackId: string | null;
  currentTrack: LocalAudioTrack | null;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  isMuted: boolean;
  shuffle: boolean;
  repeatMode: RepeatMode;
  pauseOnFocusEnd: boolean;
  miniPlayerCollapsed: boolean;
  setMiniPlayerCollapsed: (collapsed: boolean) => void;
  isImporting: boolean;
  audioError: string | null;
  clearAudioError: () => void;
  importFiles: (files: FileList | File[]) => Promise<{ addedCount: number; skippedCount: number }>;
  playTrack: (id: string) => Promise<void>;
  togglePlay: () => Promise<void>;
  pause: () => void;
  nextTrack: () => Promise<void>;
  prevTrack: () => Promise<void>;
  seekTo: (seconds: number) => void;
  setVolume: (v: number) => void;
  toggleMute: () => void;
  toggleShuffle: () => void;
  cycleRepeatMode: () => void;
  toggleFavorite: (id: string) => void;
  deleteTrack: (id: string) => Promise<void>;
  moveTrack: (id: string, dir: -1 | 1) => void;
  clearQueue: () => void;
  recentTrackIds: string[];
  createPlaylist: (name: string) => StudyPlaylist | null;
  deletePlaylist: (id: string) => void;
  assignTrackPlaylist: (trackId: string, playlistId: string) => void;
  setPauseOnFocusEnd: (enabled: boolean) => void;
  handleFocusWorkCompleted: () => void;
}

const MusicPlayerContext = createContext<MusicPlayerContextValue | null>(null);

export const MusicPlayerProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const initialMeta = useMemo(() => loadMusicMetadata(), []);

  const [tracks, setTracks] = useState<LocalAudioTrack[]>(initialMeta.tracks);
  const [playlists, setPlaylists] = useState<StudyPlaylist[]>(initialMeta.playlists);
  const [activePlaylistFilter, setActivePlaylistFilter] = useState<PlaylistFilter>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [currentTrackId, setCurrentTrackId] = useState<string | null>(() => {
    if (
      initialMeta.lastTrackId &&
      initialMeta.tracks.some((t) => t.id === initialMeta.lastTrackId)
    ) {
      return initialMeta.lastTrackId;
    }
    return initialMeta.tracks[0]?.id || null;
  });
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolumeState] = useState(initialMeta.volume);
  const [isMuted, setIsMuted] = useState(initialMeta.isMuted);
  const [shuffle, setShuffle] = useState(initialMeta.shuffle);
  const [repeatMode, setRepeatMode] = useState<RepeatMode>(initialMeta.repeatMode);
  const [pauseOnFocusEnd, setPauseOnFocusEndState] = useState(initialMeta.pauseOnFocusEnd);
  const [miniPlayerCollapsed, setMiniPlayerCollapsed] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [audioError, setAudioError] = useState<string | null>(null);
  const [recentTrackIds, setRecentTrackIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem('evo_music_recent_ids');
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.slice(0, 6) : [];
    } catch {
      return [];
    }
  });

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const loadedTrackIdRef = useRef<string | null>(null);
  const objectUrlRef = useRef<string | null>(null);

  // Latest state refs for event handlers
  const stateRef = useRef({
    tracks,
    currentTrackId,
    shuffle,
    repeatMode,
    activePlaylistFilter,
    searchQuery,
    pauseOnFocusEnd,
  });
  stateRef.current = {
    tracks,
    currentTrackId,
    shuffle,
    repeatMode,
    activePlaylistFilter,
    searchQuery,
    pauseOnFocusEnd,
  };

  // Persist metadata in localStorage whenever library/settings change
  useEffect(() => {
    saveMusicMetadata({
      tracks,
      playlists,
      volume,
      isMuted,
      shuffle,
      repeatMode,
      pauseOnFocusEnd,
      lastTrackId: currentTrackId,
    });
  }, [tracks, playlists, volume, isMuted, shuffle, repeatMode, pauseOnFocusEnd, currentTrackId]);

  const filteredTracks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tracks.filter((t) => {
      if (activePlaylistFilter === 'FAVORITES' && !t.favorite) return false;
      if (
        activePlaylistFilter !== 'ALL' &&
        activePlaylistFilter !== 'FAVORITES' &&
        t.playlistId !== activePlaylistFilter
      ) {
        return false;
      }
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        t.artist.toLowerCase().includes(q)
      );
    });
  }, [tracks, activePlaylistFilter, searchQuery]);

  const currentTrack = useMemo(
    () => tracks.find((t) => t.id === currentTrackId) || null,
    [tracks, currentTrackId]
  );

  const revokeCurrentObjectUrl = useCallback(() => {
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
  }, []);

  const loadAndPlayTrack = useCallback(
    async (trackId: string, autoplay: boolean) => {
      const audio = audioRef.current;
      if (!audio) return;
      setAudioError(null);

      try {
        if (loadedTrackIdRef.current !== trackId || !audio.src) {
          const blob = await getTrackBlob(trackId);
          if (!blob) {
            setAudioError('Fichier audio introuvable dans le stockage local du navigateur.');
            setIsPlaying(false);
            return;
          }
          revokeCurrentObjectUrl();
          const url = URL.createObjectURL(blob);
          objectUrlRef.current = url;
          loadedTrackIdRef.current = trackId;
          audio.src = url;
          audio.load();
          setCurrentTime(0);
        }

        setCurrentTrackId(trackId);
        if (autoplay) {
          await audio.play();
          setIsPlaying(true);
          setRecentTrackIds((prev) => {
            const next = [trackId, ...prev.filter((id) => id !== trackId)].slice(0, 6);
            try {
              localStorage.setItem('evo_music_recent_ids', JSON.stringify(next));
            } catch {
              // ignore
            }
            return next;
          });
        } else {
          setIsPlaying(false);
        }
      } catch {
        setIsPlaying(false);
        setAudioError('Impossible de lire ce fichier audio.');
      }
    },
    [revokeCurrentObjectUrl]
  );

  const pickNextTrackId = useCallback((direction: 1 | -1): string | null => {
    const { tracks: allTracks, currentTrackId: currId, shuffle: isShuffle, repeatMode: rep } =
      stateRef.current;
    const pool = filteredTracks.length > 0 ? filteredTracks : allTracks;
    if (pool.length === 0) return null;
    if (pool.length === 1) return pool[0].id;

    if (isShuffle) {
      const candidates = pool.filter((t) => t.id !== currId);
      const chosen = candidates[Math.floor(Math.random() * candidates.length)];
      return chosen ? chosen.id : pool[0].id;
    }

    const idx = pool.findIndex((t) => t.id === currId);
    if (idx === -1) return pool[0].id;
    const nextIdx = idx + direction;
    if (nextIdx >= pool.length) {
      return rep === 'all' ? pool[0].id : null;
    }
    if (nextIdx < 0) {
      return rep === 'all' ? pool[pool.length - 1].id : pool[0].id;
    }
    return pool[nextIdx].id;
  }, [filteredTracks]);

  // Mount single persistent HTML5 <audio> element at provider root
  useEffect(() => {
    const audio = new Audio();
    audio.preload = 'metadata';
    audio.volume = isMuted ? 0 : volume;
    audioRef.current = audio;

    const onTimeUpdate = () => {
      setCurrentTime(audio.currentTime || 0);
    };
    const onLoadedMetadata = () => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        setDuration(audio.duration);
      }
    };
    const onPlay = () => setIsPlaying(true);
    const onPause = () => setIsPlaying(false);
    const onError = () => {
      setIsPlaying(false);
      setAudioError('Erreur de décodage audio sur cette piste.');
    };

    audio.addEventListener('timeupdate', onTimeUpdate);
    audio.addEventListener('loadedmetadata', onLoadedMetadata);
    audio.addEventListener('play', onPlay);
    audio.addEventListener('pause', onPause);
    audio.addEventListener('error', onError);

    return () => {
      audio.pause();
      audio.removeEventListener('timeupdate', onTimeUpdate);
      audio.removeEventListener('loadedmetadata', onLoadedMetadata);
      audio.removeEventListener('play', onPlay);
      audio.removeEventListener('pause', onPause);
      audio.removeEventListener('error', onError);
      revokeCurrentObjectUrl();
      audioRef.current = null;
    };
  }, [revokeCurrentObjectUrl]);

  // Bind 'ended' listener with access to latest pickNextTrackId & repeatMode
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const onEnded = () => {
      const { repeatMode: rep, currentTrackId: currId } = stateRef.current;
      if (rep === 'one' && currId) {
        audio.currentTime = 0;
        audio.play().catch(() => setIsPlaying(false));
        return;
      }
      const nextId = pickNextTrackId(1);
      if (nextId) {
        loadAndPlayTrack(nextId, true);
      } else {
        setIsPlaying(false);
        setCurrentTime(0);
      }
    };

    audio.addEventListener('ended', onEnded);
    return () => audio.removeEventListener('ended', onEnded);
  }, [pickNextTrackId, loadAndPlayTrack]);

  // Keep volume & mute synchronized
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = isMuted ? 0 : Math.max(0, Math.min(1, volume));
    }
  }, [volume, isMuted]);

  const importFiles = useCallback(
    async (filesInput: FileList | File[]) => {
      const files = Array.from(filesInput || []);
      if (files.length === 0) return { addedCount: 0, skippedCount: 0 };
      setIsImporting(true);
      setAudioError(null);

      let addedCount = 0;
      let skippedCount = 0;
      const addedTracks: LocalAudioTrack[] = [];

      const targetPlaylist =
        activePlaylistFilter !== 'ALL' && activePlaylistFilter !== 'FAVORITES'
          ? activePlaylistFilter
          : '';

      for (const file of files) {
        if (!isSupportedAudioFile(file)) {
          skippedCount += 1;
          continue;
        }
        try {
          const id =
            typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
              ? crypto.randomUUID()
              : `trk_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
          const durationSec = await readAudioDuration(file);
          await saveTrackBlob(id, file);
          const meta = parseTrackMetadataFromFilename(file.name);
          addedTracks.push({
            id,
            title: meta.title,
            artist: meta.artist,
            durationSec,
            playlistId: targetPlaylist,
            favorite: false,
            addedAt: Date.now(),
            mimeType: file.type || 'audio/mpeg',
            sizeBytes: file.size,
          });
          addedCount += 1;
        } catch {
          skippedCount += 1;
        }
      }

      if (addedTracks.length > 0) {
        setTracks((prev) => [...prev, ...addedTracks]);
        if (!stateRef.current.currentTrackId) {
          setCurrentTrackId(addedTracks[0].id);
        }
      }

      if (skippedCount > 0) {
        setAudioError(
          `${skippedCount} fichier${skippedCount > 1 ? 's' : ''} ignoré${skippedCount > 1 ? 's' : ''} (formats acceptés : .mp3, .wav, .ogg, .m4a, max 50 Mo).`
        );
      }

      setIsImporting(false);
      return { addedCount, skippedCount };
    },
    [activePlaylistFilter]
  );

  const playTrack = useCallback(
    async (id: string) => {
      await loadAndPlayTrack(id, true);
    },
    [loadAndPlayTrack]
  );

  const pause = useCallback(() => {
    audioRef.current?.pause();
    setIsPlaying(false);
  }, []);

  const togglePlay = useCallback(async () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (isPlaying) {
      audio.pause();
      setIsPlaying(false);
      return;
    }
    const targetId = currentTrackId || filteredTracks[0]?.id || tracks[0]?.id;
    if (!targetId) return;
    if (loadedTrackIdRef.current === targetId && audio.src) {
      try {
        await audio.play();
        setIsPlaying(true);
      } catch {
        await loadAndPlayTrack(targetId, true);
      }
    } else {
      await loadAndPlayTrack(targetId, true);
    }
  }, [isPlaying, currentTrackId, filteredTracks, tracks, loadAndPlayTrack]);

  const nextTrack = useCallback(async () => {
    const nextId = pickNextTrackId(1);
    if (nextId) {
      await loadAndPlayTrack(nextId, true);
    }
  }, [pickNextTrackId, loadAndPlayTrack]);

  const prevTrack = useCallback(async () => {
    const audio = audioRef.current;
    if (audio && audio.currentTime > 3) {
      audio.currentTime = 0;
      setCurrentTime(0);
      return;
    }
    const prevId = pickNextTrackId(-1);
    if (prevId) {
      await loadAndPlayTrack(prevId, true);
    }
  }, [pickNextTrackId, loadAndPlayTrack]);

  const seekTo = useCallback((seconds: number) => {
    const audio = audioRef.current;
    if (!audio || !Number.isFinite(seconds)) return;
    const maxDur = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : duration;
    const clamped = Math.max(0, Math.min(maxDur || seconds, seconds));
    audio.currentTime = clamped;
    setCurrentTime(clamped);
  }, [duration]);

  const setVolume = useCallback((v: number) => {
    const clamped = Math.max(0, Math.min(1, v));
    setVolumeState(clamped);
    if (clamped > 0 && isMuted) {
      setIsMuted(false);
    }
  }, [isMuted]);

  const toggleMute = useCallback(() => {
    setIsMuted((m) => !m);
  }, []);

  const toggleShuffle = useCallback(() => {
    setShuffle((s) => !s);
  }, []);

  const cycleRepeatMode = useCallback(() => {
    setRepeatMode((m) => (m === 'off' ? 'all' : m === 'all' ? 'one' : 'off'));
  }, []);

  const toggleFavorite = useCallback((id: string) => {
    setTracks((prev) => prev.map((t) => (t.id === id ? { ...t, favorite: !t.favorite } : t)));
  }, []);

  const deleteTrack = useCallback(
    async (id: string) => {
      if (loadedTrackIdRef.current === id && audioRef.current) {
        audioRef.current.pause();
        audioRef.current.removeAttribute('src');
        audioRef.current.load();
        revokeCurrentObjectUrl();
        loadedTrackIdRef.current = null;
        setIsPlaying(false);
        setCurrentTime(0);
        setDuration(0);
      }

      setTracks((prev) => {
        const remaining = prev.filter((t) => t.id !== id);
        if (currentTrackId === id) {
          setCurrentTrackId(remaining[0]?.id || null);
        }
        return remaining;
      });

      try {
        await deleteTrackBlob(id);
      } catch {
        // non-blocking
      }
    },
    [currentTrackId, revokeCurrentObjectUrl]
  );

  const moveTrack = useCallback((id: string, dir: -1 | 1) => {
    setTracks((prev) => {
      const idx = prev.findIndex((t) => t.id === id);
      if (idx < 0) return prev;
      const target = idx + dir;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      [next[idx], next[target]] = [next[target], next[idx]];
      return next;
    });
  }, []);

  const clearQueue = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    setIsPlaying(false);
    setCurrentTime(0);
    setCurrentTrackId(null);
  }, []);

  const createPlaylist = useCallback((rawName: string): StudyPlaylist | null => {
    const name = rawName.trim();
    if (!name) return null;
    const playlist: StudyPlaylist = {
      id: `pl_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name,
      createdAt: Date.now(),
    };
    setPlaylists((prev) => [...prev, playlist]);
    setActivePlaylistFilter(playlist.id);
    return playlist;
  }, []);

  const deletePlaylist = useCallback((id: string) => {
    setPlaylists((prev) => prev.filter((p) => p.id !== id));
    setTracks((prev) => prev.map((t) => (t.playlistId === id ? { ...t, playlistId: '' } : t)));
    setActivePlaylistFilter((curr) => (curr === id ? 'ALL' : curr));
  }, []);

  const assignTrackPlaylist = useCallback((trackId: string, playlistId: string) => {
    setTracks((prev) => prev.map((t) => (t.id === trackId ? { ...t, playlistId } : t)));
  }, []);

  const setPauseOnFocusEnd = useCallback((enabled: boolean) => {
    setPauseOnFocusEndState(enabled);
  }, []);

  const handleFocusWorkCompleted = useCallback(() => {
    if (stateRef.current.pauseOnFocusEnd && audioRef.current && !audioRef.current.paused) {
      audioRef.current.pause();
      setIsPlaying(false);
    }
  }, []);

  const clearAudioError = useCallback(() => setAudioError(null), []);

  const value: MusicPlayerContextValue = {
    tracks,
    playlists,
    filteredTracks,
    activePlaylistFilter,
    setActivePlaylistFilter,
    searchQuery,
    setSearchQuery,
    currentTrackId,
    currentTrack,
    isPlaying,
    currentTime,
    duration: duration || currentTrack?.durationSec || 0,
    volume,
    isMuted,
    shuffle,
    repeatMode,
    pauseOnFocusEnd,
    miniPlayerCollapsed,
    setMiniPlayerCollapsed,
    isImporting,
    audioError,
    clearAudioError,
    importFiles,
    playTrack,
    togglePlay,
    pause,
    nextTrack,
    prevTrack,
    seekTo,
    setVolume,
    toggleMute,
    toggleShuffle,
    cycleRepeatMode,
    toggleFavorite,
    deleteTrack,
    moveTrack,
    clearQueue,
    recentTrackIds,
    createPlaylist,
    deletePlaylist,
    assignTrackPlaylist,
    setPauseOnFocusEnd,
    handleFocusWorkCompleted,
  };

  return <MusicPlayerContext.Provider value={value}>{children}</MusicPlayerContext.Provider>;
};

export function useMusicPlayer(): MusicPlayerContextValue {
  const ctx = useContext(MusicPlayerContext);
  if (!ctx) {
    throw new Error('useMusicPlayer doit être utilisé dans MusicPlayerProvider.');
  }
  return ctx;
}
