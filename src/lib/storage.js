// Acceso tolerante a fallos a localStorage: en modo privado o con la cuota llena el
// navegador puede lanzar excepciones y la radio debe seguir funcionando igualmente.

import { DEFAULT_VOLUME, HISTORY_LIMIT, STORAGE_KEYS } from '../config';

function safeGet(key) {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSet(key, value) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Sin persistencia no pasa nada: el estado sigue vivo en memoria.
  }
}

/** Tema oscuro por defecto, igual que ThemeViewModel en Android. */
export function readDarkTheme() {
  const stored = safeGet(STORAGE_KEYS.theme);
  if (stored === 'false') return false;
  if (stored === 'true') return true;
  return true;
}

export function writeDarkTheme(isDark) {
  safeSet(STORAGE_KEYS.theme, isDark ? 'true' : 'false');
}

export function readVolume() {
  const stored = safeGet(STORAGE_KEYS.volume);
  const parsed = Number.parseFloat(stored ?? '');
  if (!Number.isFinite(parsed)) return DEFAULT_VOLUME;
  return Math.min(1, Math.max(0, parsed));
}

export function writeVolume(volume) {
  safeSet(STORAGE_KEYS.volume, String(volume));
}

/** Devuelve el historial guardado, saneando la forma de cada entrada. */
export function readHistory() {
  const raw = safeGet(STORAGE_KEYS.history);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item) =>
          item &&
          typeof item.title === 'string' &&
          item.title.trim() !== '' &&
          typeof item.artist === 'string',
      )
      .map((item) => ({
        artist: item.artist,
        title: item.title,
        cover: typeof item.cover === 'string' ? item.cover : '',
      }))
      .slice(0, HISTORY_LIMIT);
  } catch {
    return [];
  }
}

export function writeHistory(history) {
  safeSet(STORAGE_KEYS.history, JSON.stringify(history.slice(0, HISTORY_LIMIT)));
}
