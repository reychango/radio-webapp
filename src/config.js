// Constantes compartidas por la webapp.
// La emisora es la misma que usa la app Android: el stream viaja por HTTP, así que en
// el navegador se reproduce a través del Cloudflare Worker (HTTPS) y, si este falla,
// del proxy serverless de Vercel.

export const STREAM_WORKER_URL = 'https://radioproxy.reychango.workers.dev';
export const STREAM_FALLBACK_URL = '/api/radio-stream';
export const METADATA_URL = '/api/metadata';
export const COVER_URL = '/api/cover';

export const PLACEHOLDER_COVER = '/logo.png';
export const PLACEHOLDER_TITLE = 'Sintonizando…';
export const STATION_NAME = 'La Espárrago Rock';
export const STATION_FULL_NAME = 'La Espárrago Rock Radio';

export const SITE_URL = 'https://radio-webapp-eight.vercel.app';
export const KO_FI_URL = 'https://ko-fi.com/juanfra1973';
export const APK_URL =
  'https://github.com/reychango/laesparragorock/releases/latest/download/app-ads-release.apk';
export const ANDROID_REPO_URL = 'https://github.com/reychango/laesparragorock';
export const PRIVACY_URL = '/privacidad/';

// Igual que RadioViewModel.POLL_INTERVAL_MS en la app Android.
export const POLL_INTERVAL_MS = 5000;
export const HISTORY_LIMIT = 5;
export const DEFAULT_VOLUME = 0.8;

export const STORAGE_KEYS = {
  // Misma clave que DataStore en Android (theme_preferences -> is_dark_theme).
  theme: 'is_dark_theme',
  volume: 'esparrago_volume',
  history: 'esparrago_history',
};
