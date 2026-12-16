import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  output: 'export',
  reactStrictMode: true,
  trailingSlash: true,
  // The extension and its packages ship TypeScript source, which the site compiles.
  transpilePackages: ['@hyper/fake-browser', '@hyper/ui', 'hyper-sidebar'],
};

export default nextConfig;
