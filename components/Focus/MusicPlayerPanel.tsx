import React, { useRef, useState } from 'react';
import {
  Music,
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
  Plus,
  Trash2,
  Upload,
  Search,
  FolderPlus,
  ArrowUp,
  ArrowDown,
  Square,
} from 'lucide-react';
import { useMusicPlayer } from './MusicPlayerContext';
import { formatAudioTime } from '../../services/audioLibrary';

export const MusicPlayerPanel: React.FC = () => {
  const {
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
    duration,
    volume,
    isMuted,
    shuffle,
    repeatMode,
    pauseOnFocusEnd,
    isImporting,
    audioError,
    clearAudioError,
    importFiles,
    playTrack,
    togglePlay,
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
  } = useMusicPlayer();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [newPlaylistOpen, setNewPlaylistOpen] = useState(false);
  const [newPlaylistName, setNewPlaylistName] = useState('');

  const handleFilesSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      await importFiles(e.target.files);
      e.target.value = '';
    }
  };

  const handleCreatePlaylist = (e: React.FormEvent) => {
    e.preventDefault();
    const created = createPlaylist(newPlaylistName);
    if (created) {
      setNewPlaylistName('');
      setNewPlaylistOpen(false);
    }
  };

  const handleSeekClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!duration || duration <= 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    seekTo(ratio * duration);
  };

  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  return (
    <div className="pt-4 border-t border-[var(--border)] space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Music size={14} className="text-[var(--accent)] shrink-0" />
          <h3 className="text-xs font-semibold text-[var(--text)] truncate">
            Lecteur musique d’étude
          </h3>
          {tracks.length > 0 && (
            <span className="tabular-nums text-[11px] text-[var(--text-muted)]">
              ({tracks.length})
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept=".mp3,.wav,.ogg,.m4a,audio/mpeg,audio/wav,audio/ogg,audio/mp4,audio/x-m4a"
            onChange={handleFilesSelected}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={isImporting}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[var(--border)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] text-[11px] font-medium text-[var(--text)] disabled:opacity-50 transition-colors cursor-pointer"
          >
            <Upload size={11} />
            {isImporting ? 'Import…' : 'Importer'}
          </button>
        </div>
      </div>

      {audioError && (
        <div className="p-2 rounded-md border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 text-[11px] text-red-700 dark:text-red-300 flex items-center justify-between gap-2">
          <span>{audioError}</span>
          <button
            type="button"
            onClick={clearAudioError}
            className="text-[10px] underline shrink-0 cursor-pointer"
          >
            Fermer
          </button>
        </div>
      )}

      {tracks.length === 0 ? (
        <div className="space-y-2">
          <p className="text-[11px] text-[var(--text-muted)] leading-relaxed">
            Importez vos fichiers audio locaux (MP3, WAV, OGG, M4A). Ils restent stockés dans votre navigateur et continuent de jouer lorsque vous changez d’onglet.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {/* Now playing + progress */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2 text-xs">
              <div className="min-w-0">
                <p className="font-medium text-[var(--text)] truncate">
                  {currentTrack ? currentTrack.title : 'Sélectionnez une piste'}
                </p>
                <p className="text-[11px] text-[var(--text-muted)] truncate">
                  {currentTrack ? currentTrack.artist : 'Bibliothèque locale'}
                </p>
              </div>
              <span className="tabular-nums text-[11px] text-[var(--text-muted)] shrink-0">
                {formatAudioTime(currentTime)} / {formatAudioTime(duration)}
              </span>
            </div>

            <div
              role="slider"
              tabIndex={0}
              aria-label="Progression de la piste"
              aria-valuemin={0}
              aria-valuemax={Math.round(duration)}
              aria-valuenow={Math.round(currentTime)}
              onClick={handleSeekClick}
              onKeyDown={(e) => {
                if (e.key === 'ArrowRight') seekTo(currentTime + 5);
                if (e.key === 'ArrowLeft') seekTo(currentTime - 5);
              }}
              className="h-1.5 w-full rounded-full bg-[var(--surface-muted)] cursor-pointer overflow-hidden"
            >
              <div
                className="h-full bg-[var(--accent)] transition-[width] duration-150"
                style={{ width: `${progressPct}%` }}
              />
            </div>

            {/* Transport & Volume Controls */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={toggleShuffle}
                  title="Lecture aléatoire"
                  aria-label="Lecture aléatoire"
                  className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                    shuffle
                      ? 'bg-[var(--accent-soft)] text-[var(--accent-ink)]'
                      : 'text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--bg-hover)]'
                  }`}
                >
                  <Shuffle size={13} />
                </button>
                <button
                  type="button"
                  onClick={prevTrack}
                  title="Piste précédente"
                  aria-label="Piste précédente"
                  className="p-1.5 rounded-md text-[var(--text-secondary)] hover:text-[var(--text)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
                >
                  <SkipBack size={14} />
                </button>
                <button
                  type="button"
                  onClick={togglePlay}
                  title={isPlaying ? 'Pause' : 'Lecture'}
                  aria-label={isPlaying ? 'Pause' : 'Lecture'}
                  className="w-7 h-7 rounded-md bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white flex items-center justify-center transition-colors cursor-pointer"
                >
                  {isPlaying ? <Pause size={13} /> : <Play size={13} />}
                </button>
                <button
                  type="button"
                  onClick={nextTrack}
                  title="Piste suivante"
                  aria-label="Piste suivante"
                  className="p-1.5 rounded-md text-[var(--text-secondary)] hover:text-[var(--text)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
                >
                  <SkipForward size={14} />
                </button>
                <button
                  type="button"
                  onClick={cycleRepeatMode}
                  title={`Répétition : ${repeatMode === 'off' ? 'désactivée' : repeatMode === 'all' ? 'liste' : '1 titre'}`}
                  aria-label="Mode de répétition"
                  className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                    repeatMode !== 'off'
                      ? 'bg-[var(--accent-soft)] text-[var(--accent-ink)]'
                      : 'text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--bg-hover)]'
                  }`}
                >
                  {repeatMode === 'one' ? <Repeat1 size={13} /> : <Repeat size={13} />}
                </button>
                {currentTrackId && (
                  <button
                    type="button"
                    onClick={clearQueue}
                    title="Vider la file de lecture"
                    aria-label="Vider la file de lecture"
                    className="p-1.5 rounded-md text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
                  >
                    <Square size={12} />
                  </button>
                )}
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={toggleMute}
                  aria-label={isMuted ? 'Réactiver le son' : 'Couper le son'}
                  className="p-1 rounded text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
                >
                  {isMuted || volume === 0 ? <VolumeX size={13} /> : <Volume2 size={13} />}
                </button>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={isMuted ? 0 : volume}
                  onChange={(e) => setVolume(Number(e.target.value))}
                  aria-label="Volume du lecteur audio"
                  className="w-16 h-1 accent-[var(--accent)] cursor-pointer"
                />
              </div>
            </div>
          </div>

          {/* Playlists & Search Filter */}
          <div className="space-y-2 pt-2 border-t border-[var(--border)]">
            <div className="flex flex-wrap items-center gap-1">
              <button
                type="button"
                onClick={() => setActivePlaylistFilter('ALL')}
                className={`px-2 py-0.5 rounded-full text-[11px] border transition-colors cursor-pointer ${
                  activePlaylistFilter === 'ALL'
                    ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-ink)] font-medium'
                    : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text)]'
                }`}
              >
                Toutes
              </button>
              <button
                type="button"
                onClick={() => setActivePlaylistFilter('FAVORITES')}
                className={`px-2 py-0.5 rounded-full text-[11px] border transition-colors cursor-pointer ${
                  activePlaylistFilter === 'FAVORITES'
                    ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-ink)] font-medium'
                    : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text)]'
                }`}
              >
                Favoris
              </button>
              {playlists.map((pl) => (
                <span key={pl.id} className="inline-flex items-center">
                  <button
                    type="button"
                    onClick={() => setActivePlaylistFilter(pl.id)}
                    className={`px-2 py-0.5 rounded-full text-[11px] border transition-colors cursor-pointer ${
                      activePlaylistFilter === pl.id
                        ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-ink)] font-medium'
                        : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text)]'
                    }`}
                  >
                    {pl.name}
                  </button>
                  {activePlaylistFilter === pl.id && (
                    <button
                      type="button"
                      onClick={() => deletePlaylist(pl.id)}
                      title="Supprimer cette playlist"
                      className="ml-0.5 text-[var(--text-muted)] hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 size={11} />
                    </button>
                  )}
                </span>
              ))}
              <button
                type="button"
                onClick={() => setNewPlaylistOpen((o) => !o)}
                className="inline-flex items-center gap-0.5 px-2 py-0.5 text-[11px] text-[var(--accent)] hover:underline cursor-pointer"
              >
                <FolderPlus size={11} /> Playlist
              </button>
            </div>

            {newPlaylistOpen && (
              <form onSubmit={handleCreatePlaylist} className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={newPlaylistName}
                  onChange={(e) => setNewPlaylistName(e.target.value)}
                  placeholder="Nom de la playlist d’étude…"
                  className="flex-1 min-w-0 px-2.5 py-1 rounded-md border border-[var(--border)] bg-[var(--bg-elevated)] text-[11px] text-[var(--text)] focus:outline-none focus:ring-1 focus:ring-[var(--accent)]"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[var(--accent)] text-white text-[11px] font-medium cursor-pointer"
                >
                  <Plus size={11} /> Créer
                </button>
              </form>
            )}

            {tracks.length > 3 && (
              <div className="relative">
                <Search size={11} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filtrer les pistes…"
                  className="w-full pl-7 pr-2.5 py-1 rounded-md border border-[var(--border)] bg-[var(--bg-elevated)] text-[11px] text-[var(--text)] focus:outline-none focus:ring-1 focus:ring-[var(--accent)]"
                />
              </div>
            )}

            {/* Track List */}
            <div className="max-h-40 overflow-y-auto divide-y divide-[var(--border)]">
              {filteredTracks.length === 0 ? (
                <p className="py-2 text-[11px] text-[var(--text-muted)]">
                  Aucune piste dans cette vue.
                </p>
              ) : (
                filteredTracks.map((t) => {
                  const isCurrent = t.id === currentTrackId;
                  return (
                    <div
                      key={t.id}
                      className={`py-1.5 flex items-center justify-between gap-2 text-xs ${
                        isCurrent ? 'text-[var(--accent-ink)]' : 'text-[var(--text)]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => (isCurrent ? togglePlay() : playTrack(t.id))}
                        className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer"
                      >
                        <span className="text-[var(--accent)] shrink-0">
                          {isCurrent && isPlaying ? <Pause size={12} /> : <Play size={12} />}
                        </span>
                        <span className="truncate font-medium">{t.title}</span>
                      </button>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="tabular-nums text-[10px] text-[var(--text-muted)]">
                          {formatAudioTime(t.durationSec)}
                        </span>
                        {playlists.length > 0 && (
                          <select
                            value={t.playlistId}
                            onChange={(e) => assignTrackPlaylist(t.id, e.target.value)}
                            aria-label={`Playlist pour ${t.title}`}
                            className="max-w-[78px] px-1 py-0.5 rounded border border-[var(--border)] bg-[var(--bg-elevated)] text-[10px] text-[var(--text-muted)] focus:outline-none"
                          >
                            <option value="">Aucune</option>
                            {playlists.map((pl) => (
                              <option key={pl.id} value={pl.id}>
                                {pl.name}
                              </option>
                            ))}
                          </select>
                        )}
                        <button
                          type="button"
                          onClick={() => moveTrack(t.id, -1)}
                          title="Monter dans la liste"
                          aria-label={`Monter ${t.title}`}
                          className="p-0.5 rounded text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
                        >
                          <ArrowUp size={11} />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveTrack(t.id, 1)}
                          title="Descendre dans la liste"
                          aria-label={`Descendre ${t.title}`}
                          className="p-0.5 rounded text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
                        >
                          <ArrowDown size={11} />
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleFavorite(t.id)}
                          aria-label="Favori"
                          className={`p-1 rounded cursor-pointer ${
                            t.favorite
                              ? 'text-[var(--accent)]'
                              : 'text-[var(--text-muted)] hover:text-[var(--text)]'
                          }`}
                        >
                          <Star size={12} fill={t.favorite ? 'currentColor' : 'none'} />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteTrack(t.id)}
                          aria-label={`Supprimer ${t.title}`}
                          className="p-1 rounded text-[var(--text-muted)] hover:text-red-600 cursor-pointer"
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {recentTrackIds.length > 0 && (
            <div className="pt-1 flex flex-wrap items-center gap-1.5 text-[11px]">
              <span className="text-[var(--text-muted)]">Récents :</span>
              {recentTrackIds.slice(0, 3).map((rid) => {
                const rt = tracks.find((tr) => tr.id === rid);
                if (!rt) return null;
                return (
                  <button
                    key={rid}
                    type="button"
                    onClick={() => playTrack(rid)}
                    className="px-2 py-0.5 rounded border border-[var(--border)] text-[var(--text-secondary)] hover:text-[var(--text)] hover:bg-[var(--bg-hover)] truncate max-w-[130px] cursor-pointer"
                  >
                    {rt.title}
                  </button>
                );
              })}
            </div>
          )}

          {/* Focus Timer Coordination Option */}
          <label className="flex items-center gap-2 pt-1 text-[11px] text-[var(--text-muted)] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={pauseOnFocusEnd}
              onChange={(e) => setPauseOnFocusEnd(e.target.checked)}
              className="accent-[var(--accent)] rounded"
            />
            <span>Mettre en pause à la fin d’une session Focus</span>
          </label>
        </div>
      )}
    </div>
  );
};
