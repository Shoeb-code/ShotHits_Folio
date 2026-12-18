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
  ],
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
