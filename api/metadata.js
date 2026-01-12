export const config = { runtime: 'edge' };

export default async function handler(req) {
    // Endpoint de stats en formato JSON
    const targetUrl = "http://uk2freenew.listen2myradio.com:10718/stats?sid=1&json=1";

    try {
        const response = await fetch(targetUrl, {
            method: 'GET',
            headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
                'Accept': 'application/json, text/plain, */*',
            },
            signal: AbortSignal.timeout(8000)
        });

        if (!response.ok) {
            return new Response(JSON.stringify({ error: "Upstream Error", status: response.status }), {
                status: 502,
                headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" }
            });
        }

        const data = await response.json();

        return new Response(JSON.stringify(data), {
            status: 200,
            headers: {
                "Content-Type": "application/json",
                "Access-Control-Allow-Origin": "*",
                "Cache-Control": "no-cache, no-store, must-revalidate"
            },
        });
    } catch (error) {
        return new Response(JSON.stringify({ error: "Connection Failed", message: error.message }), {
            status: 500,
            headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" },
        });
    }
}
