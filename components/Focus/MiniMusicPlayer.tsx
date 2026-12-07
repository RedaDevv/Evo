import React from 'react';
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Shuffle,
  Repeat,
  Repeat1,
  Volume2,
  VolumeX,
  Star,
  ChevronDown,
  ChevronUp,
  Music,
} from 'lucide-react';
import { useMusicPlayer } from './MusicPlayerContext';
import { formatAudioTime } from '../../services/audioLibrary';

export const MiniMusicPlayer: React.FC = () => {
  const {
    tracks,
    currentTrack,
    isPlaying,
    currentTime,
    duration,
    volume,
    isMuted,
    shuffle,
    repeatMode,
    miniPlayerCollapsed,
    setMiniPlayerCollapsed,
    togglePlay,
    nextTrack,
    prevTrack,
    seekTo,
    setVolume,
    toggleMute,
    toggleShuffle,
    cycleRepeatMode,
    toggleFavorite,
  } = useMusicPlayer();

  if (tracks.length === 0) return null;

  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  const handleSeek = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!duration || duration <= 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    seekTo(ratio * duration);
  };

  if (miniPlayerCollapsed) {
    return (
      <div className="fixed bottom-4 right-4 z-40 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 flex items-center gap-2.5 max-w-xs">
        <button
          type="button"
          onClick={togglePlay}
          aria-label={isPlaying ? 'Pause' : 'Lecture'}
          className="w-7 h-7 rounded-md bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white flex items-center justify-center shrink-0 cursor-pointer"
        >
          {isPlaying ? <Pause size={13} /> : <Play size={13} />}
        </button>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-medium text-[var(--text)] truncate">
            {currentTrack ? currentTrack.title : 'Lecteur audio'}
          </p>
          <p className="tabular-nums text-[10px] text-[var(--text-muted)]">
            {formatAudioTime(currentTime)} / {formatAudioTime(duration)}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setMiniPlayerCollapsed(false)}
          aria-label="Déplier le lecteur audio"
          title="Déplier le lecteur"
          className="p-1 rounded text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
        >
          <ChevronUp size={15} />
        </button>
      </div>
    );
  }

  return (
    <aside
      aria-label="Lecteur audio persistant"
      className="sticky bottom-0 z-30 border-t border-[var(--border)] bg-[var(--surface)] px-4 sm:px-6 py-2.5"
    >
      <div className="max-w-7xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        {/* Track Info */}
        <div className="flex items-center gap-2.5 min-w-0 sm:w-64">
          <div className="w-8 h-8 rounded-md bg-[var(--surface-muted)] border border-[var(--border)] flex items-center justify-center text-[var(--accent)] shrink-0">
            <Music size={14} />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-medium text-[var(--text)] truncate">
              {currentTrack ? currentTrack.title : 'Aucune piste active'}
            </p>
            <p className="text-[11px] text-[var(--text-muted)] truncate">
              {currentTrack ? currentTrack.artist : 'Bibliothèque locale'}
            </p>
          </div>
          {currentTrack && (
            <button
              type="button"
              onClick={() => toggleFavorite(currentTrack.id)}
              aria-label="Favori"
              className={`p-1 rounded shrink-0 cursor-pointer ${
                currentTrack.favorite
                  ? 'text-[var(--accent)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text)]'
              }`}
            >
              <Star size={13} fill={currentTrack.favorite ? 'currentColor' : 'none'} />
            </button>
          )}
        </div>

        {/* Transport & Progress Bar */}
        <div className="flex-1 flex flex-col gap-1 max-w-xl">
          <div className="flex items-center justify-center gap-1.5">
            <button
              type="button"
              onClick={toggleShuffle}
              aria-label="Lecture aléatoire"
              className={`p-1 rounded cursor-pointer ${
                shuffle
                  ? 'text-[var(--accent)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text)]'
              }`}
            >
              <Shuffle size={13} />
            </button>
            <button
              type="button"
              onClick={prevTrack}
              aria-label="Piste précédente"
              className="p-1 rounded text-[var(--text-secondary)] hover:text-[var(--text)] cursor-pointer"
            >
              <SkipBack size={14} />
            </button>
            <button
              type="button"
              onClick={togglePlay}
              aria-label={isPlaying ? 'Pause' : 'Lecture'}
              className="w-7 h-7 rounded-md bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white flex items-center justify-center cursor-pointer"
            >
              {isPlaying ? <Pause size={13} /> : <Play size={13} />}
            </button>
            <button
              type="button"
              onClick={nextTrack}
              aria-label="Piste suivante"
              className="p-1 rounded text-[var(--text-secondary)] hover:text-[var(--text)] cursor-pointer"
            >
              <SkipForward size={14} />
            </button>
            <button
              type="button"
              onClick={cycleRepeatMode}
              aria-label="Répétition"
              className={`p-1 rounded cursor-pointer ${
                repeatMode !== 'off'
                  ? 'text-[var(--accent)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text)]'
              }`}
            >
              {repeatMode === 'one' ? <Repeat1 size={13} /> : <Repeat size={13} />}
            </button>
          </div>

          <div className="flex items-center gap-2">
            <span className="tabular-nums text-[10px] text-[var(--text-muted)] w-9 text-right">
              {formatAudioTime(currentTime)}
            </span>
            <div
              role="slider"
              tabIndex={0}
              aria-label="Barre de progression audio"
              aria-valuemin={0}
              aria-valuemax={Math.round(duration)}
              aria-valuenow={Math.round(currentTime)}
              onClick={handleSeek}
              className="flex-1 h-1.5 rounded-full bg-[var(--surface-muted)] cursor-pointer overflow-hidden"
            >
              <div
                className="h-full bg-[var(--accent)] transition-[width] duration-150"
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <span className="tabular-nums text-[10px] text-[var(--text-muted)] w-9">
              {formatAudioTime(duration)}
            </span>
          </div>
        </div>

        {/* Volume & Collapse */}
        <div className="flex items-center justify-end gap-2 sm:w-44">
          <button
            type="button"
            onClick={toggleMute}
            aria-label={isMuted ? 'Réactiver le son' : 'Couper le son'}
            className="p-1 rounded text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
          >
            {isMuted || volume === 0 ? <VolumeX size={14} /> : <Volume2 size={14} />}
          </button>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={isMuted ? 0 : volume}
            onChange={(e) => setVolume(Number(e.target.value))}
            aria-label="Volume lecteur audio"
            className="w-20 h-1 accent-[var(--accent)] cursor-pointer"
          />
          <button
            type="button"
            onClick={() => setMiniPlayerCollapsed(true)}
            aria-label="Réduire le lecteur audio"
            title="Réduire"
            className="p-1 rounded text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
          >
            <ChevronDown size={15} />
          </button>
        </div>
      </div>
    </aside>
  );
};
