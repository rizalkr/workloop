import type { NextConfig } from 'next';
import { getNextHeaderRules } from './src/lib/security-headers';

const nextConfig: NextConfig = {
  transpilePackages: ['@workloop/shared'],
  async headers() {
    return getNextHeaderRules(process.env.NODE_ENV !== 'production');
  },
};

export default nextConfig;
