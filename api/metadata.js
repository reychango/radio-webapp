// Metadatos del directo. Normaliza la respuesta del servidor de la emisora para que
// el front reciba siempre la misma forma: { hasSong, artist, title, raw }.
// Réplica de RadioViewModel.parseSong + RadioApiService en la app Android.

export const config = { runtime: 'edge' };

const STATS_URL = 'http://uk2freenew.listen2myradio.com:10718/stats?sid=1&json=1';
const UNKNOWN_ARTIST = 'Unknown Artist';
const TIMEOUT_MS = 8000;

const BASE_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

function json(body, status, cacheControl) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...BASE_HEADERS, 'Cache-Control': cacheControl },
  });
}

/**
 * Trocea "Artista - Título" en dos partes como máximo (`split(" - ", limit = 2)`).
 * Sin separador, el artista es desconocido y todo el texto es el título.
 */
function parseSongTitle(raw) {
  const clean = typeof raw === 'string' ? raw.trim() : '';
  if (clean === '') {
    return { hasSong: false, artist: '', title: '', raw: '' };
  }

  const separator = clean.indexOf(' - ');
  if (separator <= 0) {
    return { hasSong: true, artist: UNKNOWN_ARTIST, title: clean, raw: clean };
  }

  const artist = clean.slice(0, separator).trim() || UNKNOWN_ARTIST;
  const title = clean.slice(separator + 3).trim();
  if (title === '') {
    return { hasSong: false, artist: '', title: '', raw: clean };
  }

  return { hasSong: true, artist, title, raw: clean };
}

export default async function handler(request) {
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: BASE_HEADERS });
  }
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return json({ error: 'Method not allowed' }, 405, 'no-store');
  }

  let upstream;
  try {
    upstream = await fetch(STATS_URL, {
      headers: {
        'User-Agent': 'LaEsparragoRockWeb/1.0 (+https://radio-webapp-eight.vercel.app)',
        Accept: 'application/json, text/plain, */*',
      },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (error) {
    return json(
      {
        hasSong: false,
        artist: '',
        title: '',
        raw: '',
        error: 'Connection failed',
        message: error instanceof Error ? error.message : String(error),
      },
      502,
      'no-store',
    );
  }

  if (!upstream.ok) {
    return json(
      { hasSong: false, artist: '', title: '', raw: '', error: 'Upstream error', status: upstream.status },
      502,
      'no-store',
    );
  }

  let payload;
  try {
    payload = await upstream.json();
  } catch {
    return json(
      { hasSong: false, artist: '', title: '', raw: '', error: 'Invalid upstream JSON' },
      502,
      'no-store',
    );
  }

  const parsed = parseSongTitle(payload && payload.songtitle);

  // El estado del directo es volátil: caché muy corta en el CDN para no sondear de más.
  return json(parsed, 200, 'public, s-maxage=5, stale-while-revalidate=10');
}
