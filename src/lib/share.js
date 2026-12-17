// Compartir con Web Share API y caída a portapapeles, como el selector del sistema
// que usa la app Android.

/**
 * @returns {Promise<'shared'|'copied'|'cancelled'|'failed'>}
 */
export async function shareContent({ title, text, url }) {
  const payload = { title, text };
  if (url) payload.url = url;

  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share(payload);
      return 'shared';
    } catch (error) {
      if (error && error.name === 'AbortError') return 'cancelled';
      // Cualquier otro fallo (navegador sin soporte real, permiso denegado...)
      // continúa con la copia al portapapeles.
    }
  }

  try {
    await navigator.clipboard.writeText(url ? `${text}\n${url}` : text);
    return 'copied';
  } catch {
    return 'failed';
  }
}

const UNKNOWN_ARTISTS = ['unknown artist', 'artista desconocido'];

export function isKnownArtist(artist) {
  if (typeof artist !== 'string' || artist.trim() === '') return false;
  return !UNKNOWN_ARTISTS.includes(artist.trim().toLowerCase());
}

/** Texto de compartir idéntico al de ShareSong.kt en Android. */
export function buildSongShareText({ title, artist }) {
  if (isKnownArtist(artist)) {
    return `‘${title}’ de ${artist} — suena en La Espárrago Rock`;
  }
  return `‘${title}’ — suena en La Espárrago Rock`;
}
