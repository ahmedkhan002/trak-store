import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');

const GATEWAY_PORT = Number(process.env.GATEWAY_PORT || 3000);
const API_PORT = Number(process.env.API_PORT || 4000);
const STOREFRONT_PORT = Number(process.env.STOREFRONT_PORT || 3001);
const ADMIN_PORT = Number(process.env.ADMIN_PORT || 3002);

const children = [];
let shuttingDown = false;

function spawnService(name, command, args, cwd, extraEnv = {}) {
  const child = spawn(command, args, {
    cwd,
    env: { ...process.env, ...extraEnv },
    stdio: ['ignore', 'pipe', 'pipe'],
    detached: true,
  });

  child.stdout.on('data', (chunk) => {
    const text = chunk.toString().trimEnd();
    if (text) process.stdout.write(`[${name}] ${text}\n`);
  });

  child.stderr.on('data', (chunk) => {
    const text = chunk.toString().trimEnd();
    if (text) process.stderr.write(`[${name}] ${text}\n`);
  });

  child.on('exit', (code, signal) => {
    if (!shuttingDown) {
      process.stderr.write(`[${name}] exited unexpectedly (code=${code}, signal=${signal})\n`);
    }
  });

  children.push(child);
  return child;
}

function waitForPort(port, timeoutMs = 45000) {
  const start = Date.now();
  return new Promise((resolve, reject) => {
    const attempt = () => {
      if (shuttingDown) return reject(new Error('Shutting down'));
      const socket = net.connect({ host: '127.0.0.1', port }, () => {
        socket.end();
        resolve();
      });
      socket.on('error', () => {
        socket.destroy();
        if (Date.now() - start > timeoutMs) {
          reject(new Error(`Timed out waiting for port ${port}`));
          return;
        }
        setTimeout(attempt, 250);
      });
    };
    attempt();
  });
}

async function waitForApiHealth(timeoutMs = 45000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (shuttingDown) throw new Error('Shutting down');
    try {
      const res = await fetch(`http://127.0.0.1:${API_PORT}/api/v1/health`);
      if (res.ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error('Timed out waiting for Express API health check');
}

function resolveUpstreamPort(urlPath = '/') {
  if (
    urlPath.startsWith('/api/v1') ||
    urlPath === '/health' ||
    urlPath === '/ready' ||
    urlPath === '/openapi.yaml' ||
    urlPath === '/docs' ||
    urlPath.startsWith('/docs/') ||
    urlPath.startsWith('/uploads')
  ) {
    return API_PORT;
  }
  if (urlPath === '/admin' || urlPath.startsWith('/admin/')) {
    return ADMIN_PORT;
  }
  return STOREFRONT_PORT;
}

function cleanup() {
  if (shuttingDown) return;
  shuttingDown = true;
  for (const child of children) {
    try {
      if (child.pid) process.kill(-child.pid, 'SIGTERM');
    } catch {
      try {
        child.kill('SIGTERM');
      } catch {
        // ignore
      }
    }
  }
  setTimeout(() => process.exit(0), 300);
}

process.on('SIGINT', cleanup);
process.on('SIGTERM', cleanup);

function freePort(port) {
  try {
    const out = execFileSync('ss', ['-H', '-lptn', `sport = :${port}`], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    const pids = new Set();
    for (const m of out.matchAll(/pid=(\d+)/g)) {
      const pid = Number(m[1]);
      if (pid && pid !== process.pid) pids.add(pid);
    }
    for (const pid of pids) {
      try {
        process.kill(pid, 'SIGKILL');
        process.stdout.write(`[gateway] Reclaimed stale process ${pid} on port ${port}\n`);
      } catch {
        // already exited
      }
    }
  } catch {
    // ss unavailable on host; skip
  }
}

async function main() {
  const sharedDist = path.join(ROOT_DIR, 'packages/shared/dist/index.js');
  if (!fs.existsSync(sharedDist)) {
    process.stdout.write('[gateway] Building @trak/shared before starting services...\n');
    execFileSync('npm', ['run', 'build', '--workspace=packages/shared'], {
      cwd: ROOT_DIR,
      stdio: 'inherit',
    });
  }

  const apiDir = path.join(ROOT_DIR, 'apps/api');
  const storefrontDir = path.join(ROOT_DIR, 'apps/storefront');
  const adminDir = path.join(ROOT_DIR, 'apps/admin');

  freePort(API_PORT);
  freePort(STOREFRONT_PORT);
  freePort(ADMIN_PORT);

  const readyState = {
    [API_PORT]: false,
    [STOREFRONT_PORT]: false,
    [ADMIN_PORT]: false,
  };

  const server = http.createServer(async (req, res) => {
    const targetPort = resolveUpstreamPort(req.url || '/');

    if (!readyState[targetPort]) {
      try {
        await waitForPort(targetPort, 30000);
        readyState[targetPort] = true;
      } catch {
        res.writeHead(503, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: { code: 'BOOTING', message: 'TRAK service booting' } }));
        return;
      }
    }

    const headers = {
      ...req.headers,
      'x-forwarded-host': req.headers.host || `127.0.0.1:${GATEWAY_PORT}`,
      'x-forwarded-proto': req.headers['x-forwarded-proto'] || 'http',
    };

    const proxyReq = http.request(
      {
        hostname: '127.0.0.1',
        port: targetPort,
        path: req.url,
        method: req.method,
        headers,
      },
      (proxyRes) => {
        res.writeHead(proxyRes.statusCode || 502, proxyRes.headers);
        proxyRes.pipe(res, { end: true });
      }
    );

    proxyReq.on('error', (err) => {
      if (!res.headersSent) {
        res.writeHead(502, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            error: { code: 'GATEWAY_ERROR', message: err.message },
          })
        );
      }
    });

    req.pipe(proxyReq, { end: true });
  });

  server.on('upgrade', (req, socket, head) => {
    const targetPort = resolveUpstreamPort(req.url || '/');
    const upstream = net.connect(targetPort, '127.0.0.1', () => {
      const headerLines = [`${req.method} ${req.url} HTTP/${req.httpVersion}`];
      for (const [k, v] of Object.entries(req.headers)) {
        if (v !== undefined) {
          headerLines.push(`${k}: ${Array.isArray(v) ? v.join(', ') : v}`);
        }
      }
      upstream.write(`${headerLines.join('\r\n')}\r\n\r\n`);
      if (head.length > 0) upstream.write(head);
      upstream.pipe(socket);
      socket.pipe(upstream);
    });
    upstream.on('error', () => socket.destroy());
    socket.on('error', () => upstream.destroy());
  });

  server.listen(GATEWAY_PORT, '0.0.0.0', () => {
    process.stdout.write(`[gateway] Listening on http://0.0.0.0:${GATEWAY_PORT}\n`);
  });

  // 1. Start Express API first so storefront SSR can read seeded catalog cleanly
  const apiEntry =
    fs.existsSync(path.join(apiDir, 'dist/index.js')) && process.env.TRAK_NEXT_MODE !== 'dev'
      ? ['node', ['dist/index.js']]
      : ['npx', ['tsx', 'src/index.ts']];

  spawnService('api', apiEntry[0], apiEntry[1], apiDir, {
    PORT: String(API_PORT),
    MONGODB_USE_IN_MEMORY: process.env.MONGODB_USE_IN_MEMORY || (process.env.MONGODB_URI ? 'false' : 'true'),
    MONGOMS_DOWNLOAD_DIR:
      process.env.MONGOMS_DOWNLOAD_DIR || path.join(ROOT_DIR, 'node_modules/.cache/mongodb-memory-server'),
  });

  await waitForApiHealth(60000);
  readyState[API_PORT] = true;
  process.stdout.write(`[gateway] Express API healthy on :${API_PORT}\n`);

  // 2. Start Storefront & Admin Next.js servers (clear stale fetch-cache from prior DB runs)
  const storefrontFetchCache = path.join(storefrontDir, '.next/cache/fetch-cache');
  if (fs.existsSync(storefrontFetchCache)) {
    fs.rmSync(storefrontFetchCache, { recursive: true, force: true });
  }
  const storefrontBuilt = fs.existsSync(path.join(storefrontDir, '.next/BUILD_ID'));
  const adminBuilt = fs.existsSync(path.join(adminDir, '.next/BUILD_ID'));
  const useBuilt = storefrontBuilt && adminBuilt && process.env.TRAK_NEXT_MODE !== 'dev';

  const nextSubCmd = useBuilt ? 'start' : 'dev';
  process.stdout.write(`[gateway] Starting Storefront & Admin in "${nextSubCmd}" mode\n`);

  spawnService(
    'storefront',
    'npx',
    ['next', nextSubCmd, '-p', String(STOREFRONT_PORT), '-H', '127.0.0.1'],
    storefrontDir,
    {
      NODE_ENV: useBuilt ? 'production' : 'development',
      API_INTERNAL_URL: `http://127.0.0.1:${API_PORT}/api/v1`,
      NEXT_PUBLIC_API_URL: '/api/v1',
    }
  );

  spawnService(
    'admin',
    'npx',
    ['next', nextSubCmd, '-p', String(ADMIN_PORT), '-H', '127.0.0.1'],
    adminDir,
    {
      NODE_ENV: useBuilt ? 'production' : 'development',
      ADMIN_API_INTERNAL_URL: `http://127.0.0.1:${API_PORT}/api/v1`,
      NEXT_PUBLIC_ADMIN_API_URL: '/api/v1',
      NEXT_PUBLIC_ADMIN_BASE_PATH: '/admin',
      NEXT_PUBLIC_STOREFRONT_URL: '/',
    }
  );

  await Promise.all([waitForPort(STOREFRONT_PORT), waitForPort(ADMIN_PORT)]);
  readyState[STOREFRONT_PORT] = true;
  readyState[ADMIN_PORT] = true;
  process.stdout.write(
    `[gateway] All TRAK apps ready -> Storefront http://localhost:${GATEWAY_PORT} | Admin http://localhost:${GATEWAY_PORT}/admin | API http://localhost:${GATEWAY_PORT}/api/v1/docs\n`
  );
}

main().catch((err) => {
  process.stderr.write(`[gateway] Fatal error: ${err instanceof Error ? err.message : String(err)}\n`);
  cleanup();
  process.exit(1);
});
