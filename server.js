const express = require('express');
const fetch = (...args) => import('node-fetch').then(({ default: fetch }) => fetch(...args));
const app = express();
const port = process.env.PORT || 3000;

app.use(express.static('public'));

app.get('/proxy', async (req, res) => {
    const url = req.query.url;
    if (!url) {
        return res.status(400).send('URL is required');
    }

    console.log(`[Proxy] Fetching: ${url}`);

    try {
        const response = await fetch(url, {
            headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
                'Accept': '*/*',
                'Accept-Language': 'en-US,en;q=0.9',
                'Referer': 'https://www.sofascore.com/',
                'Origin': 'https://www.sofascore.com'
            },
            timeout: 10000 // 10 second timeout
        });

        const body = await response.text();

        console.log(`[Proxy] Status: ${response.status} for ${url}`);

        // Forward the status code and content type
        const contentType = response.headers.get('content-type');
        if (contentType) res.setHeader('Content-Type', contentType);

        res.status(response.status).send(body);
    } catch (error) {
        console.error('[Proxy Error]:', error.message);
        res.status(500).send(`Proxy Error: ${error.message}`);
    }
});

app.listen(port, '0.0.0.0', () => {
    console.log(`Server running on port ${port}`);
});
