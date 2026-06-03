import path from 'node:path';
import express from 'express';
import { createApp } from './app.js';
import { loadConfig } from './config.js';

const config = loadConfig();
const { app } = createApp({ config });
const clientDist = path.resolve('client/dist');

if (config.nodeEnv === 'production' || process.env.SERVE_CLIENT === 'true') {
  app.use(express.static(clientDist));
  app.get(/.*/, (_req, res) => {
    res.sendFile(path.join(clientDist, 'index.html'));
  });
}

const host = config.nodeEnv === 'production' ? '0.0.0.0' : 'localhost';

app.listen(config.port, host, () => {
  const displayedHost = host === '0.0.0.0' ? '0.0.0.0' : 'localhost';
  console.log(`Todo app API listening on http://${displayedHost}:${config.port}`);
});
