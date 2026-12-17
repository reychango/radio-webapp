// Proxy de respaldo del directo (edge runtime). El reproductor usa primero el Worker
// de Cloudflare (HTTPS) y solo cae aquí si este falla. Retransmite el stream tal cual,
// con la misma UA que usa la app Android para que el servidor de la emisora lo acepte.

export const config = { runtime: 'edge' };

const STREAM_URL = 'http://uk2freenew.listen2myradio.com:10718/;';

// VLC/Dalvik: el servidor de listen2myradio rechaza algunas UAs de navegador.
const UPSTREAM_HEADERS = {
  'User-Agent': 'VLC/3.0.18 LibVLC/3.0.18',
  Accept: '*/*',
  'Accept-Encoding': 'identity',
  'Icy-MetaData': '0',
  Connection: 'keep-alive',
};

const RESPONSE_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Range',
};

function errorResponse(message, status) {
  return new Response(JSON.stringify({ error: message, status }), {
    status,
    headers: { ...RESPONSE_HEADERS, 'Cache-Control': 'no-store' },
  });
}

export default async function handler(request) {
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: RESPONSE_HEADERS });
  }
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return errorResponse('Method not allowed', 405);
  }

  const upstreamHeaders = { ...UPSTREAM_HEADERS };
  const range = request.headers.get('range');
  if (range) upstreamHeaders.Range = range;

  let upstream;
  // El timeout solo debe cubrir el handshake: si se deja vivo abortaría también el
  // cuerpo de la respuesta y cortaría el directo a los pocos segundos.
  const controller = new AbortController();
  const handshakeTimeout = setTimeout(() => controller.abort(), 15000);

  try {
    upstream = await fetch(STREAM_URL, {
      headers: upstreamHeaders,
      redirect: 'follow',
      signal: controller.signal,
    });
  } catch (error) {
    return errorResponse(
      `Connection failed: ${error instanceof Error ? error.message : String(error)}`,
      502,
    );
  } finally {
    clearTimeout(handshakeTimeout);
  }

  if (!upstream.ok || !upstream.body) {
    return errorResponse(`Stream unavailable (HTTP ${upstream.status})`, 502);
  }

  const contentType = upstream.headers.get('content-type') || 'audio/mpeg';

  const headers = {
    'Content-Type': contentType,
    'Cache-Control': 'no-store',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Expose-Headers': 'Content-Type',
    'X-Accel-Buffering': 'no',
  };

  if (upstream.status === 206) {
    return new Response(upstream.body, { status: 206, headers });
  }

  return new Response(upstream.body, { status: 200, headers });
}
