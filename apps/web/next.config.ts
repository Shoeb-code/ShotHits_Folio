import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  transpilePackages: [
    '@playgrid/ui',
    '@playgrid/shared-types',
    '@playgrid/validation',
    '@playgrid/game-sdk',
    '@playgrid/game-registry',
    '@playgrid/game-racing-3d',
    '@playgrid/game-endless-runner',
    '@playgrid/game-multiplayer-arena',
    '@playgrid/game-robot-balance',
    '@playgrid/game-mathbot-rush',
    '@playgrid/game-marble-rush',
    '@playgrid/game-tower-master',
    '@playgrid/game-snake-evolution',
    '@playgrid/game-water-sort',
  ],
  images: {
    unoptimized: true,
  },
  async redirects() {
    return [
      {
        source: '/games/neon-canyon-drift',
        destination: '/games/apex-circuit-3d',
        permanent: true,
      },
      {
        source: '/play/neon-canyon-drift',
        destination: '/play/apex-circuit-3d',
        permanent: true,
      },
    ];
  },
};

export default nextConfig;
