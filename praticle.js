// URL Shortener using Node.js, Express and MongoDB

const express = require('express');
const mongoose = require('mongoose');

const app = express();
app.use(express.json());
app.use(express.urlencoded({ extended: true })); // for HTML form submissions

// connect to MongoDB
mongoose.connect('mongodb://localhost:27017/url_shortener').then(() => {
    console.log('DB connected');
}).catch((err) => {
    console.log('DB error:', err);
});

// Schema
const urlSchema = new mongoose.Schema({
    fullUrl:   { type: String, required: true },
    shortCode: { type: String, required: true, unique: true },
    clicks:    { type: Number, default: 0 }
});

const Url = mongoose.model('Url', urlSchema);

// GET /  →  simple HTML form for browser use
app.get('/', (req, res) => {
    res.send(`
        <!DOCTYPE html>
        <html>
        <head><title>URL Shortener</title></head>
        <body>
            <h2>URL Shortener</h2>
            <form action="/shorten" method="POST">
                <input type="text" name="url" placeholder="Enter full URL" size="50" required />
                <button type="submit">Shorten</button>
            </form>
            <br/>
            <a href="/stats/all">View all URLs</a>
        </body>
        </html>
    `);
});

// POST /shorten  →  create short URL
// body: { "url": "https://example.com" } OR form data
app.post('/shorten', async (req, res) => {
    const { url } = req.body;

    if (!url) {
        return res.status(400).json({ error: 'Please provide a url' });
    }

    try {
        // if already exists, return the existing short code
        const existing = await Url.findOne({ fullUrl: url });
        if (existing) {
            const shortUrl = `http://localhost:3000/${existing.shortCode}`;
            if (req.headers['content-type']?.includes('application/x-www-form-urlencoded')) {
                return res.send(`
                    <!DOCTYPE html><html><body>
                    <h2>✅ Already Shortened!</h2>
                    <p>Short URL: <a href="${shortUrl}">${shortUrl}</a></p>
                    <p>Clicks: ${existing.clicks}</p>
                    <a href="/">← Shorten another</a>
                    </body></html>
                `);
            }
            return res.json({ shortUrl, clicks: existing.clicks });
        }

        // generate a unique 6-char code (retry if collision)
        let shortCode;
        do {
            shortCode = Math.random().toString(36).substring(2, 8);
        } while (await Url.findOne({ shortCode }));

        const newUrl = new Url({ fullUrl: url, shortCode });
        await newUrl.save();

        const shortUrl = `http://localhost:3000/${shortCode}`;

        // if request came from browser form, send HTML response
        if (req.headers['content-type']?.includes('application/x-www-form-urlencoded')) {
            return res.send(`
                <!DOCTYPE html><html><body>
                <h2>✅ URL Shortened!</h2>
                <p>Short URL: <a href="${shortUrl}">${shortUrl}</a></p>
                <a href="/">← Shorten another</a>
                </body></html>
            `);
        }

        res.json({ shortUrl });

    } catch (err) {
        console.log(err);
        res.status(500).json({ error: 'Server error' });
    }
});

// GET /stats/all  →  see all shortened URLs
// NOTE: must be defined BEFORE /:shortCode to avoid being matched as a short code
app.get('/stats/all', async (req, res) => {
    try {
        const urls = await Url.find();
        res.json(urls);
    } catch (err) {
        console.log(err);
        res.status(500).json({ error: 'Server error' });
    }
});

// GET /:shortCode  →  redirect to original URL
app.get('/:shortCode', async (req, res) => {
    try {
        const data = await Url.findOne({ shortCode: req.params.shortCode });

        if (!data) {
            return res.status(404).json({ error: 'URL not found' });
        }

        data.clicks += 1;
        await data.save();

        res.redirect(data.fullUrl);

    } catch (err) {
        console.log(err);
        res.status(500).json({ error: 'Server error' });
    }
});

app.listen(3000, () => {
    console.log('Server started on port 3000');
});
