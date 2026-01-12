const http = require('http');

export default function handler(req, res) {
    // URL del stream - usando el hostname correcto
    const streamUrl = "http://uk2freenew.listen2myradio.com:10718/;";

    // CORS headers
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET');
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.setHeader('Content-Type', 'audio/mpeg');
    res.setHeader('Connection', 'keep-alive');

    const proxyRequest = http.request(streamUrl, {
        method: 'GET',
        headers: {
            'User-Agent': 'VLC/3.0.18 LibVLC/3.0.18',
            'Accept': '*/*',
            'Icy-MetaData': '0',
        }
    }, (proxyResponse) => {
        res.writeHead(200, {
            'Content-Type': 'audio/mpeg',
            'Cache-Control': 'no-cache',
            'Connection': 'keep-alive',
            'Transfer-Encoding': 'chunked'
        });

        proxyResponse.pipe(res);
    });

    proxyRequest.on('error', (e) => {
        console.error("Proxy Error:", e.message);
        if (!res.headersSent) {
            res.status(500).send("Stream Error: " + e.message);
        }
    });

    req.on('close', () => {
        proxyRequest.destroy();
    });

    proxyRequest.end();
}
