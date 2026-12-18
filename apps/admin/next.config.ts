import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  transpilePackages: ['@playgrid/ui', '@playgrid/shared-types'],
};

export default nextConfig;
