import { defineConfig, Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

function resolveAgyBinary(): string {
  const candidates = [
    path.join(os.homedir(), '.local', 'bin', 'agy'),
    '/usr/local/bin/agy',
    '/usr/bin/agy',
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  return 'agy';
}

function agyBridgePlugin(): Plugin {
  const attachMiddleware = (middlewares: any) => {
    middlewares.use('/api/agy-chat', (req: any, res: any, next: any) => {
      if (req.method !== 'POST') {
        next();
        return;
      }

      let rawBody = '';
      req.on('data', (chunk: any) => {
        rawBody += chunk.toString('utf8');
      });

      req.on('end', () => {
        let parsedBody: { prompt?: string; model?: string } = {};
        try {
          parsedBody = JSON.parse(rawBody || '{}');
        } catch {
          res.statusCode = 400;
          res.end(JSON.stringify({ error: 'Invalid JSON body' }));
          return;
        }

        const prompt = parsedBody.prompt || '';
        const model = parsedBody.model || 'gemini-4-hydrogen-low';
        if (!prompt.trim()) {
          res.statusCode = 400;
          res.end(JSON.stringify({ error: 'Missing prompt' }));
          return;
        }

        res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache');
        res.setHeader('Connection', 'keep-alive');

        const agyBin = resolveAgyBinary();
        const child = spawn(
          agyBin,
          [
            '--disable-slash-commands',
            '--output-format',
            'stream-json',
            '--model',
            model,
            '-p',
            prompt,
          ],
          {
            cwd: os.tmpdir(),
            env: { ...process.env, NO_COLOR: '1' },
          }
        );

        let stderrText = '';
        child.stdout.on('data', (chunk) => {
          if (!res.writableEnded) {
            res.write(chunk);
          }
        });

        child.stderr.on('data', (chunk) => {
          stderrText += chunk.toString('utf8');
        });

        child.on('error', (err) => {
          if (!res.writableEnded) {
            res.write(
              JSON.stringify({
                event: 'error',
                error: err.message || 'Failed to spawn agy CLI',
              }) + '\n'
            );
            res.end();
          }
        });

        child.on('close', (code) => {
          if (!res.writableEnded) {
            if (code !== 0 && stderrText.trim()) {
              res.write(
                JSON.stringify({
                  event: 'error',
                  error: stderrText.trim(),
                }) + '\n'
              );
            }
            res.end();
          }
        });

        res.on('close', () => {
          if (!child.killed) {
            try {
              child.kill('SIGTERM');
            } catch {
              // Ignore kill errors
            }
          }
        });
      });
    });
  };

  return {
    name: 'folio-agy-bridge',
    configureServer(server) {
      attachMiddleware(server.middlewares);
    },
    configurePreviewServer(server) {
      attachMiddleware(server.middlewares);
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [react(), agyBridgePlugin()],
  server: {
    watch: {
      ignored: ['**/release/**'],
    },
  },
  build: {
    target: 'esnext',
  },
  optimizeDeps: {
    esbuildOptions: {
      target: 'esnext',
    },
  },
});
