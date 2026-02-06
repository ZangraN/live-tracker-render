const express = require('express');
const fetch = (...args) => import('node-fetch').then(({ default: fetch }) => fetch(...args));
const app = express();
const port = process.env.PORT || 3000;

app.use(express.static('public'));

async function tryFetch(url) {
    const headers = {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36',
        'Accept': 'application/json, text/plain, */*',
        'Accept-Language': 'en-US,en;q=0.9,ru;q=0.8',
        'Cache-Control': 'no-cache',
        'Pragma': 'no-cache',
        'Referer': 'https://www.sofascore.com/',
        'Origin': 'https://www.sofascore.com',
        'Sec-Ch-Ua': '"Not A(Bread";v="99", "Google Chrome";v="121", "Chromium";v="121"',
        'Sec-Ch-Ua-Mobile': '?0',
        'Sec-Ch-Ua-Platform': '"Windows"',
        'Sec-Fetch-Dest': 'empty',
        'Sec-Fetch-Mode': 'cors',
        'Sec-Fetch-Site': 'same-site'
    };

    // Attempt 1: Direct fetch
    try {
        const response = await fetch(url, { headers, timeout: 5000 });
        if (response.ok) return response;
        if (response.status === 403) console.log(`Direct fetch failed with 403 for ${url}`);
    } catch (e) {
        console.log(`Direct fetch error: ${e.message}`);
    }

    // Attempt 2: Via corsproxy.io (Server-side)
    try {
        const proxyUrl = `https://corsproxy.io/?${encodeURIComponent(url)}`;
        const response = await fetch(proxyUrl, { headers, timeout: 8000 });
        if (response.ok) return response;
    } catch (e) {
        console.log(`Corsproxy.io error: ${e.message}`);
    }

    // Attempt 3: Via allorigins.win (Server-side)
    try {
        const proxyUrl = `https://api.allorigins.win/raw?url=${encodeURIComponent(url)}`;
        const response = await fetch(proxyUrl, { headers, timeout: 8000 });
        if (response.ok) return response;
    } catch (e) {
        console.log(`AllOrigins error: ${e.message}`);
    }

    return null;
}

app.get('/proxy', async (req, res) => {
    const url = req.query.url;
    if (!url) return res.status(400).send('URL is required');

    console.log(`[Proxy] Request for: ${url}`);

    try {
        const response = await tryFetch(url);

        if (response) {
            const body = await response.text();
            const contentType = response.headers.get('content-type');
            if (contentType) res.setHeader('Content-Type', contentType);
            console.log(`[Proxy] Success: ${response.status}`);
            return res.status(response.status).send(body);
        }

        res.status(403).json({
            error: "All proxy attempts failed",
            detail: "Sofascore is actively blocking data center IPs. Cloudflare challenge detected."
        });
    } catch (error) {
        console.error('[Proxy Final Error]:', error.message);
        res.status(500).send(`Proxy Error: ${error.message}`);
    }
});

app.listen(port, '0.0.0.0', () => {
    console.log(`Server running on port ${port}`);
});
