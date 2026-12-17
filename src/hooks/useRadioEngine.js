import { useCallback, useEffect, useRef, useState } from 'react';
import { DEFAULT_VOLUME, STREAM_FALLBACK_URL, STREAM_WORKER_URL } from '../config';
import { readVolume, writeVolume } from '../lib/storage';

export const PLAYER_STATUS = {
  idle: 'idle',
  loading: 'loading',
  live: 'live',
  recovering: 'recovering',
  offline: 'offline',
};

// Reconexión progresiva: primero se cambia de fuente al instante, después se espera.
const BACKOFF_MS = [2000, 4000, 8000, 15000];
const HANDSHAKE_TIMEOUT_MS = 12000;
const STALL_TIMEOUT_MS = 25000;
const STALL_CHECK_MS = 5000;

function clampVolume(value) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return DEFAULT_VOLUME;
  return Math.min(1, Math.max(0, numeric));
}

/**
 * Motor de audio del directo.
 *
 * Se encapsula en una clase fuera de React para que los listeners del elemento
 * `Audio` lean siempre el estado real (`wantsPlay`, `failures`, `sourceIndex`) y no
 * una copia obsoleta del render, que era el fallo del reproductor anterior.
 */
class RadioEngine {
  constructor(onStatusChange, initialVolume) {
    this.onStatusChange = onStatusChange;
    // Se registra desde el hook con `setAutoplayBlockedHandler`: así el motor avisa
    // de que el navegador ha bloqueado la reproducción automática.
    this.onAutoplayBlocked = null;
    this.status = PLAYER_STATUS.idle;
    this.audio = null;
    this.wantsPlay = false;
    this.online = typeof navigator === 'undefined' ? true : navigator.onLine;
    this.volume = clampVolume(initialVolume);
    this.failures = 0;
    this.sourceIndex = 0;
    this.retryTimer = null;
    this.watchdogTimer = null;
    this.stallTimer = null;
    this.lastProgressAt = 0;
  }

  emit(status) {
    if (this.status === status) return;
    this.status = status;
    this.onStatusChange(status);
  }

  setVolume(value) {
    this.volume = clampVolume(value);
    if (this.audio) this.audio.volume = this.volume;
  }

  setAutoplayBlockedHandler(handler) {
    this.onAutoplayBlocked = typeof handler === 'function' ? handler : null;
  }

  buildUrl() {
    const bust = Date.now();
    if (this.sourceIndex === 0) return `${STREAM_WORKER_URL}?t=${bust}`;
    return `${STREAM_FALLBACK_URL}?t=${bust}`;
  }

  play() {
    this.wantsPlay = true;
    this.failures = 0;
    this.sourceIndex = 0;
    this.clearRetry();
    this.connect();
  }

  /**
   * Al pausar se destruye el elemento `Audio`: el stream es en directo, así que reanudar
   * con el mismo elemento reproduciría audio atrasado.
   */
  pause() {
    this.wantsPlay = false;
    this.clearTimers();
    this.destroyAudio();
    this.emit(PLAYER_STATUS.idle);
  }

  stop() {
    this.pause();
  }

  setOnline(online) {
    this.online = online;
    if (!online) {
      this.clearTimers();
      this.destroyAudio();
      this.emit(this.wantsPlay ? PLAYER_STATUS.offline : PLAYER_STATUS.idle);
      return;
    }
    if (this.wantsPlay) {
      this.failures = 0;
      this.sourceIndex = 0;
      this.connect();
    }
  }

  dispose() {
    this.pause();
  }

  connect() {
    if (!this.wantsPlay) return;
    if (!this.online) {
      this.emit(PLAYER_STATUS.offline);
      return;
    }

    this.clearWatchdog();
    this.destroyAudio();

    const audio = new Audio();
    audio.preload = 'none';
    audio.volume = this.volume;
    audio.autoplay = false;
    this.audio = audio;
    this.emit(this.failures === 0 ? PLAYER_STATUS.loading : PLAYER_STATUS.recovering);

    const isCurrent = () => this.audio === audio;
    const markProgress = () => {
      if (isCurrent()) this.lastProgressAt = Date.now();
    };

    const handlePlaying = () => {
      if (!isCurrent()) return;
      this.failures = 0;
      this.sourceIndex = 0;
      markProgress();
      this.clearWatchdog();
      this.startStallWatch();
      this.emit(PLAYER_STATUS.live);
    };

    const handleFailure = () => {
      if (isCurrent()) this.fail();
    };

    const handleTimeUpdate = () => {
      markProgress();
      // Red de seguridad: si el navegador no emite `playing` para un stream en directo
      // pero la reproducción avanza, el estado también pasa a "en directo".
      if (
        isCurrent() &&
        !audio.paused &&
        audio.readyState >= 3 &&
        this.status !== PLAYER_STATUS.live
      ) {
        handlePlaying();
      }
    };

    audio.addEventListener('playing', handlePlaying);
    audio.addEventListener('canplay', markProgress);
    audio.addEventListener('progress', markProgress);
    audio.addEventListener('timeupdate', handleTimeUpdate);
    audio.addEventListener('waiting', markProgress);
    audio.addEventListener('error', handleFailure);
    audio.addEventListener('ended', handleFailure);

    this.watchdogTimer = setTimeout(() => {
      if (isCurrent() && this.status !== PLAYER_STATUS.live) this.fail();
    }, HANDSHAKE_TIMEOUT_MS);

    audio.src = this.buildUrl();

    const playback = audio.play();
    if (playback && typeof playback.catch === 'function') {
      playback.catch((error) => {
        if (!isCurrent()) return;
        if (error && error.name === 'NotAllowedError') {
          // El navegador exige un gesto del usuario: reintentar en bucle no ayuda.
          // pause() emite `idle`, que el hook traduce a "no está reproduciendo".
          this.pause();
          // El motor ya no quiere reproducir, así que la intención del hook también
          // debe olvidarse: si no, el siguiente clic entraría en la rama de pausa y
          // el oyente no podría volver a intentar reproducir sin recargar.
          if (this.onAutoplayBlocked) this.onAutoplayBlocked();
          return;
        }
        if (error && error.name === 'AbortError') return;
        this.fail();
      });
    }
  }

  fail() {
    this.clearWatchdog();
    this.destroyAudio();

    if (!this.wantsPlay) {
      this.emit(PLAYER_STATUS.idle);
      return;
    }
    if (!this.online) {
      this.emit(PLAYER_STATUS.offline);
      return;
    }

    this.failures += 1;
    // Fallo impar -> proxy de Vercel; fallo par -> de nuevo el Worker de Cloudflare.
    this.sourceIndex = this.failures % 2;
    this.emit(PLAYER_STATUS.recovering);

    const delay =
      this.failures <= 1 ? 0 : BACKOFF_MS[Math.min(this.failures - 2, BACKOFF_MS.length - 1)];

    this.clearRetry();
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null;
      if (this.wantsPlay) this.connect();
    }, delay);
  }

  startStallWatch() {
    this.stopStallWatch();
    this.stallTimer = setInterval(() => {
      if (!this.wantsPlay || !this.audio) return;
      if (Date.now() - this.lastProgressAt > STALL_TIMEOUT_MS) this.fail();
    }, STALL_CHECK_MS);
  }

  stopStallWatch() {
    if (this.stallTimer) {
      clearInterval(this.stallTimer);
      this.stallTimer = null;
    }
  }

  clearWatchdog() {
    if (this.watchdogTimer) {
      clearTimeout(this.watchdogTimer);
      this.watchdogTimer = null;
    }
  }

  clearRetry() {
    if (this.retryTimer) {
      clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }
  }

  clearTimers() {
    this.clearWatchdog();
    this.clearRetry();
    this.stopStallWatch();
  }

  destroyAudio() {
    const audio = this.audio;
    // Se anula antes de tocar el elemento para que sus eventos ya no cuenten.
    this.audio = null;
    this.stopStallWatch();
    if (!audio) return;
    try {
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
    } catch {
      // El elemento puede quedar en un estado inconsistente: se descarta igualmente.
    }
  }
}

/**
 * Hook público del reproductor.
 * Expone el estado real (`status`), la intención del usuario (`isPlaying`) y el volumen.
 */
export function useRadioEngine() {
  const [status, setStatus] = useState(PLAYER_STATUS.idle);
  const [isPlaying, setIsPlaying] = useState(false);
  const [volume, setVolumeState] = useState(() => readVolume());
  const intentRef = useRef(false);
  const [engine] = useState(
    () =>
      new RadioEngine((nextStatus) => {
        setStatus(nextStatus);
        // `idle` significa que el motor no está reproduciendo: pausa, parada o
        // autoplay bloqueado por el navegador.
        if (nextStatus === PLAYER_STATUS.idle) setIsPlaying(false);
      }, readVolume()),
  );

  // Autoplay bloqueado por el navegador: el motor se ha parado por su cuenta, así que
  // la intención del usuario debe quedar cancelada. Si no, el siguiente clic entraría
  // en la rama de pausa y no se reintentaría la reproducción.
  useEffect(() => {
    engine.setAutoplayBlockedHandler(() => {
      intentRef.current = false;
      setIsPlaying(false);
    });
    return () => engine.setAutoplayBlockedHandler(null);
  }, [engine]);

  useEffect(() => {
    const handleOnline = () => engine.setOnline(true);
    const handleOffline = () => engine.setOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      engine.dispose();
    };
  }, [engine]);

  const play = useCallback(() => {
    intentRef.current = true;
    setIsPlaying(true);
    engine.play();
  }, [engine]);

  const pause = useCallback(() => {
    intentRef.current = false;
    setIsPlaying(false);
    engine.pause();
  }, [engine]);

  const stop = useCallback(() => {
    intentRef.current = false;
    setIsPlaying(false);
    engine.stop();
  }, [engine]);

  const toggle = useCallback(() => {
    if (intentRef.current) {
      intentRef.current = false;
      setIsPlaying(false);
      engine.pause();
      return;
    }
    intentRef.current = true;
    setIsPlaying(true);
    engine.play();
  }, [engine]);

  const setVolume = useCallback(
    (value) => {
      const next = clampVolume(value);
      engine.setVolume(next);
      setVolumeState(next);
      writeVolume(next);
    },
    [engine],
  );

  return { status, isPlaying, volume, play, pause, stop, toggle, setVolume };
}
