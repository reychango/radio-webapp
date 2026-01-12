export const config = {
    runtime: 'edge',
    // Permitir streaming de respuestas
    supportsResponseStreaming: true,
};

export default async function handler(req) {
    const streamUrl = "http://uk2freenew.listen2myradio.com:10718/;";

    try {
        const response = await fetch(streamUrl, {
            headers: {
                'User-Agent': 'VLC/3.0.18 LibVLC/3.0.18',
                'Accept': '*/*',
                'Icy-MetaData': '0',
            },
        });

        if (!response.ok) {
            return new Response(JSON.stringify({ error: 'Stream unavailable', status: response.status }), {
                status: 502,
                headers: {
                    'Content-Type': 'application/json',
                    'Access-Control-Allow-Origin': '*'
                }
            });
        }

        // Retransmitir el stream
        return new Response(response.body, {
            status: 200,
            headers: {
                'Content-Type': 'audio/mpeg',
                'Cache-Control': 'no-cache, no-store, must-revalidate',
                'Access-Control-Allow-Origin': '*',
                'Connection': 'keep-alive',
            },
        });
    } catch (error) {
        return new Response(JSON.stringify({ error: 'Connection failed', message: error.message }), {
            status: 500,
            headers: {
                'Content-Type': 'application/json',
                'Access-Control-Allow-Origin': '*'
            }
        });
    }
}
