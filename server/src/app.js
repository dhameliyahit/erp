import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import { env } from './config/env.js';
import auth_routes from './modules/auth/auth_routes.js';
import admin_routes from './modules/admin/admin_routes.js';
import org_routes from './modules/organization/org_routes.js';
import supplier_routes from './modules/inventory/supplier_routes.js';
import box_routes from './modules/inventory/box_routes.js';
import laptop_routes from './modules/inventory/laptop_routes.js';
import activity_routes from './modules/inventory/activity_routes.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const client_dist_dir = path.resolve(__dirname, '../../client/dist/client/browser');

export function create_app() {
  const app = express();

  const allowed_origins = env.cors_origin
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);

  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin || allowed_origins.includes('*') || allowed_origins.includes(origin)) {
          return callback(null, true);
        }
        return callback(null, true);
      },
      credentials: true,
    })
  );

  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'rutvik_erp_api' });
  });

  app.use('/api/auth', auth_routes);
  app.use('/api/admin', admin_routes);
  app.use('/api/org', org_routes);
  app.use('/api/suppliers', supplier_routes);
  app.use('/api/boxes', box_routes);
  app.use('/api/laptops', laptop_routes);
  app.use('/api/activity', activity_routes);

  app.use('/api', (_req, res) => {
    res.status(404).json({ message: 'route not found' });
  });

  const index_html = path.join(client_dist_dir, 'index.html');
  if (fs.existsSync(index_html)) {
    app.use(
      express.static(client_dist_dir, {
        setHeaders: (res, file_path) => {
          const base = path.basename(file_path);
          if (
            base === 'index.html' ||
            base === 'ngsw.json' ||
            base === 'ngsw-worker.js' ||
            base === 'manifest.webmanifest'
          ) {
            res.setHeader('Cache-Control', 'no-cache');
          }
        },
      })
    );

    app.get('*', (_req, res) => {
      res.sendFile(index_html);
    });
  } else {
    app.use((_req, res) => {
      res.status(404).json({
        message: 'client build not found; run npm run build in client/ to serve UI on single port',
      });
    });
  }

  app.use((err, _req, res, _next) => {
    console.error('API Error:', err);
    res.status(err.status || 500).json({
      message: err.message || 'internal server error',
    });
  });

  return app;
}
