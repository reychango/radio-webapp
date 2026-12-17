import { useState } from 'react';
import { Pause, Play, Share2, Square, Volume2, VolumeX } from 'lucide-react';
import { PLACEHOLDER_COVER } from '../config';

const STATUS_LABELS = {
  idle: 'Listo para escuchar',
  loading: 'Conectando con el directo…',
  live: 'En directo',
  recovering: 'Recuperando la señal…',
  offline: 'Sin conexión con la radio',
};

const VU_BARS = 12;

const CardPlayer = ({
  status,
  isPlaying,
  volume,
  title,
  artist,
  coverUrl,
  onToggle,
  onStop,
  onVolumeChange,
  onShareSong,
  shareDisabled,
}) => {
  // Si una carátula falla se recuerda esa URL concreta: al cambiar de canción se
  // vuelve a intentar con la nueva portada sin necesidad de reiniciar el estado.
  const [failedSrc, setFailedSrc] = useState('');
  const source = failedSrc === coverUrl ? PLACEHOLDER_COVER : coverUrl;
  const muted = volume === 0;
  const showRetry = status === 'offline' || status === 'recovering';

  return (
    <section className="player-card" aria-label="Reproductor de la radio">
      <div className="cover-frame">
        <img
          className="cover-image"
          src={source}
          alt={`Carátula de ${title}`}
          width="320"
          height="320"
          onError={() => setFailedSrc(coverUrl)}
        />
      </div>

      <div className="player-body">
        <p className={`status status-${status}`} role="status" aria-live="polite">
          <span className="status-dot" aria-hidden="true" />
          {STATUS_LABELS[status] ?? STATUS_LABELS.idle}
        </p>

        <h2 className="song-title">{title}</h2>
        <p className="song-artist">{artist}</p>

        <div className={`vu-meter${isPlaying ? ' is-active' : ''}`} aria-hidden="true">
          {Array.from({ length: VU_BARS }, (_, index) => (
            <span key={index} className="vu-bar" />
          ))}
        </div>

        <div className="transport">
          <button
            type="button"
            className="icon-button"
            onClick={onStop}
            aria-label="Detener la reproducción"
            title="Detener"
          >
            <Square size={20} aria-hidden="true" />
          </button>

          <button
            type="button"
            className="play-button"
            onClick={onToggle}
            aria-label={isPlaying ? 'Pausar el directo' : 'Reproducir el directo'}
            title={isPlaying ? 'Pausar' : 'Reproducir'}
          >
            {isPlaying ? (
              <Pause size={28} aria-hidden="true" fill="currentColor" />
            ) : (
              <Play size={28} aria-hidden="true" fill="currentColor" />
            )}
          </button>

          <button
            type="button"
            className="icon-button"
            onClick={onShareSong}
            disabled={shareDisabled}
            aria-label="Compartir canción"
            title="Compartir canción"
          >
            <Share2 size={20} aria-hidden="true" />
          </button>
        </div>

        <div className="volume-row">
          <button
            type="button"
            className="icon-button icon-button-small"
            onClick={() => onVolumeChange(muted ? 0.8 : 0)}
            aria-label={muted ? 'Activar sonido' : 'Silenciar'}
            aria-pressed={muted}
            title={muted ? 'Activar sonido' : 'Silenciar'}
          >
            {muted ? <VolumeX size={18} aria-hidden="true" /> : <Volume2 size={18} aria-hidden="true" />}
          </button>

          <input
            className="volume-slider"
            type="range"
            min="0"
            max="1"
            step="0.01"
            value={volume}
            onChange={(event) => onVolumeChange(Number.parseFloat(event.target.value))}
            aria-label="Volumen"
            aria-valuetext={`${Math.round(volume * 100)} %`}
          />

          <span className="volume-value" aria-hidden="true">
            {Math.round(volume * 100)}%
          </span>
        </div>

        {showRetry ? (
          <p className="playback-hint">
            Sin conexión con la radio. Comprueba tu conexión e inténtalo de nuevo.
          </p>
        ) : null}
      </div>
    </section>
  );
};

export default CardPlayer;
