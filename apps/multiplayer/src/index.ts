import { createMultiplayerServer } from './server.js';

async function main() {
  const port = Number(process.env.MULTIPLAYER_PORT ?? 2567);
  const { gameServer } = createMultiplayerServer();
  await gameServer.listen(port);
  console.log(`[PlayGrid Multiplayer] Colyseus listening on ws://localhost:${port}`);
}

main().catch((err) => {
  console.error('[PlayGrid Multiplayer] Failed to start:', err);
  process.exit(1);
});
