import express from 'express';
import { fileURLToPath } from 'node:url';
import { isDate, loadData } from './data.js';
import { createAnalytics } from './overview.js';
import { DETECTION } from './detection.js';

export function createApp(data = loadData()) {
  const app = express();
  const analytics = createAnalytics(data);
  const { metadata } = data;
  app.disable('x-powered-by');
  function validate(query, allowed) {
    for (const [key, value] of Object.entries(query)) {
      if (!allowed.includes(key) || typeof value !== 'string' || !value) return 'Unknown or invalid query parameter: ' + key;
    }
    if (query.service && !metadata.services.includes(query.service)) return 'Unknown service';
    for (const key of ['date', 'from', 'to']) {
      if (query[key] && (!isDate(query[key]) || query[key] < metadata.from || query[key] > metadata.to)) return 'Invalid or out-of-range ' + key;
    }
    if (query.from && query.to && query.from > query.to) return 'from must be on or before to';
    return null;
  }
  function route(allowed, handler) {
    return (req, res) => {
      const error = validate(req.query, allowed);
      if (error) return res.status(400).json({ error });
      const result = handler(req.query);
      if (result.error) return res.status(400).json(result);
      return res.json(result);
    };
  }
  app.get('/api/overview', route(['date', 'service'], q => analytics.overview(q.date, q.service)));
  app.get('/api/history', route(['from', 'to', 'service'], q => {
    const from = q.from ?? metadata.from, to = q.to ?? metadata.to;
    if (from > to) return { error: 'from must be on or before to' };
    return analytics.history(from, to, q.service);
  }));
  app.get('/api/quality', route([], () => ({ ...analytics.quality, detectionPolicy: DETECTION })));
  app.use('/api', (_req, res) => res.status(404).json({ error: 'API endpoint not found' }));
  app.use('/api', (error, _req, res, _next) => {
    console.error('API request failed:', error);
    res.status(500).json({ error: 'Internal server error' });
  });
  const dist = fileURLToPath(new URL('../client/dist/', import.meta.url));
  app.use(express.static(dist));
  app.get(/.*/, (_req, res) => res.sendFile(dist + 'index.html', err => {
    if (err && !res.headersSent) res.status(404).send('Frontend build unavailable. Run npm start.');
  }));
  return app;
}
