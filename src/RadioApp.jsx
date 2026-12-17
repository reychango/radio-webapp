import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Download,
  ExternalLink,
  Github,
  Heart,
  Moon,
  Share2,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import CardPlayer from './components/CardPlayer';
import HistoryPanel from './components/HistoryPanel';
import { useNowPlaying } from './hooks/useNowPlaying';
import { useRadioEngine } from './hooks/useRadioEngine';
import {
  APK_URL,
  ANDROID_REPO_URL,
  KO_FI_URL,
  PLACEHOLDER_TITLE,
  PRIVACY_URL,
  SITE_URL,
  STATION_NAME,
  STATION_FULL_NAME,
} from './config';
import { readDarkTheme, writeDarkTheme } from './lib/storage';
import { buildSongShareText, shareContent } from './lib/share';

const THEME_COLORS = { dark: '#1A202C', light: '#E0D6C3' };
const TOAST_MS = 3500;

function RadioApp() {
  const [isDark, setIsDark] = useState(() => readDarkTheme());
  const [toast, setToast] = useState('');
  const toastTimerRef = useRef(null);

  const { status, isPlaying, volume, play, pause, toggle, stop, setVolume } = useRadioEngine();
  const { song, coverUrl, history, clearHistory } = useNowPlaying();

  const title = song ? song.title : PLACEHOLDER_TITLE;
  const artist = song ? song.artist : STATION_NAME;

  const showToast = useCallback((message) => {
    setToast(message);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(''), TOAST_MS);
  }, []);

  useEffect(
    () => () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    },
    [],
  );

  // Tema: oscuro por defecto (`is_dark_theme`), aplicado sobre <html>.
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('light-theme', !isDark);
    root.style.colorScheme = isDark ? 'dark' : 'light';
    writeDarkTheme(isDark);

    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', isDark ? THEME_COLORS.dark : THEME_COLORS.light);
  }, [isDark]);

  const share = useCallback(
    async ({ shareTitle, text, url }) => {
      const result = await shareContent({ title: shareTitle, text, url });
      if (result === 'copied') showToast('Texto copiado al portapapeles.');
      if (result === 'failed') showToast('No se pudo compartir en este navegador.');
    },
    [showToast],
  );

  const shareSong = useCallback(
    (target) => {
      const songTitle = target && target.title ? target.title : song && song.title;
      const songArtist = target && target.artist ? target.artist : song && song.artist;
      if (!songTitle) {
        showToast('Todavía no hay ninguna canción sonando.');
        return;
      }
      share({
        shareTitle: 'La Espárrago Rock',
        text: buildSongShareText({ title: songTitle, artist: songArtist }),
        url: SITE_URL,
      });
    },
    [share, showToast, song],
  );

  const shareApp = useCallback(() => {
    share({
      shareTitle: STATION_FULL_NAME,
      text: 'Estoy escuchando La Espárrago Rock.',
      url: SITE_URL,
    });
  }, [share]);

  // Controles del sistema (bloqueo de pantalla, teclas multimedia, notificación del SO).
  useEffect(() => {
    const session = navigator.mediaSession;
    if (!session) return;
    if (typeof window.MediaMetadata === 'function') {
      const absoluteCover = coverUrl.startsWith('http')
        ? coverUrl
        : new URL(coverUrl, window.location.origin).href;
      session.metadata = new window.MediaMetadata({
        title,
        artist,
        album: STATION_FULL_NAME,
        artwork: [{ src: absoluteCover, sizes: '512x512' }],
      });
    }
    try {
      session.playbackState = isPlaying ? 'playing' : 'paused';
    } catch {
      // Algunos navegadores no permiten escribir playbackState.
    }
  }, [title, artist, coverUrl, isPlaying]);

  useEffect(() => {
    const session = navigator.mediaSession;
    if (!session) return undefined;

    const handlers = { play, pause, stop };

    Object.entries(handlers).forEach(([action, handler]) => {
      try {
        session.setActionHandler(action, handler);
      } catch {
        // Acción no soportada por el navegador.
      }
    });

    return () => {
      Object.keys(handlers).forEach((action) => {
        try {
          session.setActionHandler(action, null);
        } catch {
          // Nada que limpiar.
        }
      });
    };
  }, [play, pause, stop]);

  return (
    <div className="app">
      <header className="app-header">
        <div className="brand">
          <img
            className="brand-logo"
            src="/icon-192.png"
            alt=""
            width="56"
            height="56"
          />
          <div className="brand-text">
            <p className="brand-eyebrow">Radio online · 24 h · Sin registro</p>
            <h1 className="brand-title">{STATION_FULL_NAME}</h1>
          </div>
        </div>

        <button
          type="button"
          className="theme-toggle"
          onClick={() => setIsDark((previous) => !previous)}
          aria-label={isDark ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro'}
          aria-pressed={!isDark}
          title={isDark ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro'}
        >
          {isDark ? <Sun size={18} aria-hidden="true" /> : <Moon size={18} aria-hidden="true" />}
        </button>
      </header>

      <main className="app-main">
        <CardPlayer
          status={status}
          isPlaying={isPlaying}
          volume={volume}
          title={title}
          artist={artist}
          coverUrl={coverUrl}
          onToggle={toggle}
          onStop={stop}
          onVolumeChange={setVolume}
          onShareSong={() => shareSong()}
          shareDisabled={!song}
        />

        <HistoryPanel
          history={history}
          currentSong={song}
          onClear={clearHistory}
          onShare={shareSong}
        />

        <section className="support-card" aria-labelledby="support-title">
          <div className="support-icon" aria-hidden="true">
            <Heart size={22} />
          </div>
          <div className="support-body">
            <h2 id="support-title" className="support-title">
              Apoya La Espárrago Rock
            </h2>
            <p className="support-text">
              La radio se mantiene gracias a los oyentes: el servidor, el streaming y las
              licencias se pagan entre todos. Cualquier ayuda, por pequeña que sea, suma.
            </p>
          </div>
          <a
            className="primary-button"
            href={KO_FI_URL}
            target="_blank"
            rel="noopener noreferrer"
          >
            <Heart size={18} aria-hidden="true" />
            Hacer una donación
          </a>
        </section>

        <section className="app-card" aria-labelledby="download-title">
          <div className="app-card-body">
            <h2 id="download-title" className="section-title">
              Llévate la radio en el bolsillo
            </h2>
            <p className="section-subtitle">
              La app para Android es gratis y no necesita cuenta ni registro. Incluye
              reproducción en segundo plano y controles en la pantalla de bloqueo.
            </p>
            <p className="store-note">Gratis · Android 7.0 o superior · Versión con publicidad discreta</p>
            <div className="link-row">
              <a
                className="primary-button"
                href={APK_URL}
                target="_blank"
                rel="noopener noreferrer"
              >
                <Download size={18} aria-hidden="true" />
                Descargar app Android
              </a>
              <a
                className="ghost-button"
                href={ANDROID_REPO_URL}
                target="_blank"
                rel="noopener noreferrer"
              >
                <Github size={16} aria-hidden="true" />
                Código en GitHub
                <ExternalLink size={14} aria-hidden="true" />
              </a>
              <button type="button" className="ghost-button" onClick={shareApp}>
                <Share2 size={16} aria-hidden="true" />
                Compartir la app
              </button>
              <a className="ghost-button" href={PRIVACY_URL}>
                <ShieldCheck size={16} aria-hidden="true" />
                Política de privacidad
              </a>
            </div>
          </div>
        </section>
      </main>

      <footer className="app-footer">
        <nav className="footer-links" aria-label="Enlaces de la emisora">
          <a href="https://www.reychango.es" target="_blank" rel="noopener noreferrer">
            WWW.REYCHANGO.ES
          </a>
          <a href="https://www.huetortajar.com" target="_blank" rel="noopener noreferrer">
            WWW.HUETORTAJAR.COM
          </a>
          <a href={PRIVACY_URL}>Privacidad</a>
        </nav>
        <p className="footer-copy">
          © {new Date().getFullYear()} {STATION_NAME} · Rock en directo
        </p>
      </footer>

      <div className={`toast${toast ? ' is-visible' : ''}`} role="status" aria-live="polite">
        {toast}
      </div>
    </div>
  );
}

export default RadioApp;
