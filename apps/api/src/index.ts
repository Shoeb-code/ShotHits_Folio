import { loadEnv } from './config/env.js';
import { buildApiServer } from './server.js';

async function main() {
  const env = loadEnv();
  const app = await buildApiServer(env);

  await app.listen({ port: env.port, host: env.host });
  console.log(`[PlayGrid API] Listening on http://${env.host}:${env.port} (mode=${env.localDevMode ? 'local-dev' : 'production'})`);
}

main().catch((err) => {
  console.error('[PlayGrid API] Failed to start:', err);
  process.exit(1);
});
