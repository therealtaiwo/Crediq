import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

function crediqSwVersionPlugin() {
  return {
    name: 'crediq-sw-version',
    closeBundle() {
      const distSw = path.resolve(process.cwd(), 'dist', 'sw.js');
      if (fs.existsSync(distSw)) {
        const version = `crediq-${Date.now()}`;
        const raw = fs.readFileSync(distSw, 'utf8');
        fs.writeFileSync(distSw, raw.replace(/__CQ_CACHE_VERSION__/g, version), 'utf8');
      }
    },
  };
}

function vercelApiDevPlugin() {
  return {
    name: 'crediq-vercel-api-dev',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (!req.url || !req.url.startsWith('/api/')) return next();
        const urlObj = new URL(req.url, 'http://127.0.0.1');
        const routeName = urlObj.pathname.replace(/^\/api\//, '').replace(/\/$/, '');
        const allowed = new Set(['ai-tutor', 'grade-theory', 'verify-payment', 'webhook']);
        if (!allowed.has(routeName)) return next();

        try {
          // Read JSON body
          const chunks = [];
          for await (const chunk of req) chunks.push(chunk);
          const rawBody = Buffer.concat(chunks).toString('utf8');
          req.body = rawBody ? JSON.parse(rawBody) : {};
          req.query = Object.fromEntries(urlObj.searchParams.entries());

          // Attach Vercel-style res.status().json() / res.send()
          res.status = (code) => {
            res.statusCode = code;
            return res;
          };
          res.json = (payload) => {
            if (!res.headersSent) res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify(payload));
            return res;
          };
          res.send = (payload) => {
            res.end(typeof payload === 'string' ? payload : JSON.stringify(payload));
            return res;
          };

          const modPath = pathToFileURL(path.resolve(process.cwd(), 'api', `${routeName}.js`)).href;
          const mod = await import(`${modPath}?t=${Date.now()}`);
          const handler = mod.default;
          if (typeof handler !== 'function') {
            return res.status(500).json({ error: `Handler not found for /api/${routeName}` });
          }
          await handler(req, res);
        } catch (err) {
          console.error(`[vite-api-dev] /api/${routeName} error:`, err);
          if (!res.headersSent) {
            res.statusCode = 500;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ error: err?.message || 'Local API middleware error' }));
          }
        }
      });
    },
  };
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  Object.assign(process.env, env);

  return {
    plugins: [react(), vercelApiDevPlugin(), crediqSwVersionPlugin()],
    build: {
      sourcemap: false,
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (id.includes('node_modules/react') || id.includes('node_modules/react-dom')) {
              return 'react-vendor';
            }
            if (id.includes('node_modules/framer-motion')) {
              return 'motion-vendor';
            }
            if (id.includes('node_modules/lucide-react')) {
              return 'icons-vendor';
            }
          },
        },
      },
    },
  };
})
