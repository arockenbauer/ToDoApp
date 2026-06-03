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

app.listen(config.port, () => {
  console.log(`Todo app API listening on http://localhost:${config.port}`);
});
