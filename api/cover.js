// Carátula del tema que suena. Puerto directo de RadioRepository.kt + TitleMatcher.kt:
// primero Deezer, después iTunes, aceptando solo resultados cuyo título y artista
// coincidan con lo que anuncia la emisora.
//
// Devuelve { coverUrl, source } o { coverUrl: null }.

export const config = { runtime: 'edge' };

const DEEZER_SEARCH = 'https://api.deezer.com/search';
const ITUNES_SEARCH = 'https://itunes.apple.com/search';
const SEARCH_LIMIT = 10;
const TIMEOUT_MS = 8000;

// Límites de la consulta: evita URLs y búsquedas desmesuradas contra Deezer/iTunes
// si alguien llama al endpoint con parámetros arbitrarios.
const MAX_ARTIST_LENGTH = 200;
const MAX_TITLE_LENGTH = 200;
const MAX_QUERY_LENGTH = 400;

const MIN_CONTAINMENT_LENGTH = 3;
const TITLE_TOKEN_COVERAGE_THRESHOLD = 0.75;
const ARTIST_DICE_THRESHOLD = 0.6;

const PARENTHESIZED = /\([^)]*\)|\[[^\]]*\]|\{[^}]*\}/g;
const DASH_SUFFIX =
  /\s[-–—]\s*(single|live|en directo|acoustic|remaster(?:ed)?(?:\s+\d{4})?|radio edit|album version|bonus track)\b.*$/;
const DIACRITICS = /\p{M}+/gu;
const NON_ALNUM = /[^\p{L}\p{N}]+/gu;
const WHITESPACE = /\s+/g;

const RESPONSE_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

function json(body, status, cacheControl) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...RESPONSE_HEADERS, 'Cache-Control': cacheControl },
  });
}

/** Forma canónica usada para comparar títulos y artistas (TitleMatcher.normalize). */
function normalize(raw) {
  if (typeof raw !== 'string' || raw.trim() === '') return '';
  let text = raw.toLowerCase();
  text = text.replace(PARENTHESIZED, ' ');
  text = text.replace(DASH_SUFFIX, ' ');
  text = text.normalize('NFD').replace(DIACRITICS, '');
  text = text.replace(NON_ALNUM, ' ');
  return text.replace(WHITESPACE, ' ').trim();
}

function tokens(normalized) {
  if (normalized === '') return [];
  return normalized.split(' ');
}

function containsWordSequence(haystack, needle) {
  if (haystack === '' || needle === '') return false;
  return ` ${haystack} `.includes(` ${needle} `);
}

function isUnknownArtist(normalizedArtist) {
  return (
    normalizedArtist === '' ||
    normalizedArtist === 'unknown artist' ||
    normalizedArtist === 'artista desconocido'
  );
}

function isTitleMatch(searchedTitle, candidateTitle) {
  const searched = normalize(searchedTitle);
  const candidate = normalize(candidateTitle);
  if (searched === '' || candidate === '') return false;
  if (searched === candidate) return true;

  if (
    searched.length >= MIN_CONTAINMENT_LENGTH &&
    (containsWordSequence(candidate, searched) || containsWordSequence(searched, candidate))
  ) {
    return true;
  }

  const searchedTokens = tokens(searched);
  const candidateTokens = tokens(candidate);
  if (searchedTokens.length === 0 || candidateTokens.length === 0) return false;
  const matched = searchedTokens.filter((token) => candidateTokens.includes(token)).length;
  return matched / searchedTokens.length >= TITLE_TOKEN_COVERAGE_THRESHOLD;
}

function isArtistMatch(searchedArtist, candidateArtist) {
  const searched = normalize(searchedArtist);
  if (isUnknownArtist(searched)) return true;
  const candidate = normalize(candidateArtist);
  if (candidate === '') return false;
  if (searched === candidate) return true;

  if (
    searched.length >= MIN_CONTAINMENT_LENGTH &&
    (containsWordSequence(candidate, searched) || containsWordSequence(searched, candidate))
  ) {
    return true;
  }

  const searchedTokens = tokens(searched);
  const candidateTokens = tokens(candidate);
  const intersection = searchedTokens.filter((token) => candidateTokens.includes(token)).length;
  if (intersection === 0) return false;
  const dice = (2 * intersection) / (searchedTokens.length + candidateTokens.length);
  return dice >= ARTIST_DICE_THRESHOLD;
}

function isMatch(searchedArtist, searchedTitle, candidateArtist, candidateTitle) {
  return (
    isTitleMatch(searchedTitle, candidateTitle) &&
    isArtistMatch(searchedArtist, candidateArtist)
  );
}

/** Consulta canónica (normalizada) y, si aporta algo, la consulta literal. */
function buildQueries(artist, title) {
  const queries = [];
  const normalizedArtist = normalize(artist);
  const normalizedTitle = normalize(title);
  const canonicalParts = [];
  if (!isUnknownArtist(normalizedArtist)) canonicalParts.push(normalizedArtist);
  if (normalizedTitle !== '') canonicalParts.push(normalizedTitle);
  const canonical = canonicalParts.join(' ').trim();
  if (canonical !== '') queries.push(canonical);

  const raw = `${artist || ''} ${title || ''}`.trim();
  const sameQuery = (first, second) =>
    first.replace(/\s+/g, '').toLowerCase() === second.replace(/\s+/g, '').toLowerCase();
  if (raw !== '' && !queries.some((query) => sameQuery(query, raw))) queries.push(raw);

  return queries;
}

/** iTunes sirve la carátula a 100x100; se pide a 600x600. */
function itunesHighResArtwork(url) {
  if (typeof url !== 'string' || url.trim() === '') return null;
  return url.replace('/100x100bb.', '/600x600bb.');
}

async function searchDeezer(artist, title, queries) {
  for (const query of queries) {
    const url = `${DEEZER_SEARCH}?q=${encodeURIComponent(query)}&limit=${SEARCH_LIMIT}`;
    let payload;
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
      if (!response.ok) continue;
      payload = await response.json();
    } catch {
      continue;
    }

    const results = payload && Array.isArray(payload.data) ? payload.data : [];
    for (const track of results) {
      const album = track && track.album;
      const cover = album && (album.cover_xl || album.cover_big || album.cover_medium);
      if (!cover) continue;
      const candidateArtist = track.artist && track.artist.name;
      if (!isMatch(artist, title, candidateArtist, track.title)) continue;
      return cover;
    }
  }
  return null;
}

async function searchITunes(artist, title, queries) {
  for (const query of queries) {
    const url =
      `${ITUNES_SEARCH}?term=${encodeURIComponent(query)}` +
      `&media=music&entity=song&limit=${SEARCH_LIMIT}`;
    let payload;
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
      if (!response.ok) continue;
      payload = await response.json();
    } catch {
      continue;
    }

    const results = payload && Array.isArray(payload.results) ? payload.results : [];
    for (const result of results) {
      if (!isMatch(artist, title, result.artistName, result.trackName)) continue;
      const artwork = itunesHighResArtwork(result.artworkUrl100);
      if (artwork) return artwork;
    }
  }
  return null;
}

export default async function handler(request) {
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: RESPONSE_HEADERS });
  }
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return json({ coverUrl: null, error: 'Method not allowed' }, 405, 'no-store');
  }

  const { searchParams } = new URL(request.url);
  const artist = (searchParams.get('artist') || '').trim();
  const title = (searchParams.get('title') || '').trim();

  if (
    artist.length > MAX_ARTIST_LENGTH ||
    title.length > MAX_TITLE_LENGTH ||
    artist.length + title.length > MAX_QUERY_LENGTH
  ) {
    return json({ coverUrl: null, error: 'invalid_query' }, 400, 'no-store');
  }

  // Sin título no hay nada que buscar; el cliente lo trata como "sin carátula".
  if (title === '') {
    return json({ coverUrl: null }, 200, 'no-store');
  }

  const queries = buildQueries(artist, title);

  try {
    const deezerCover = await searchDeezer(artist, title, queries);
    if (deezerCover) {
      return json(
        { coverUrl: deezerCover, source: 'deezer' },
        200,
        'public, s-maxage=86400, stale-while-revalidate=604800',
      );
    }
  } catch {
    // Un fallo de Deezer no impide probar iTunes, igual que en la app Android.
  }

  try {
    const iTunesCover = await searchITunes(artist, title, queries);
    if (iTunesCover) {
      return json(
        { coverUrl: iTunesCover, source: 'itunes' },
        200,
        'public, s-maxage=86400, stale-while-revalidate=604800',
      );
    }
  } catch {
    // Sin carátula disponible: el front usa /logo.png.
  }

  // Resultado vacío cacheado poco tiempo para no martillear las APIs externas.
  return json({ coverUrl: null }, 200, 'public, s-maxage=120, stale-while-revalidate=600');
}
