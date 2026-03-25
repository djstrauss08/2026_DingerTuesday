/** @type {import('next').NextConfig} */
const nextConfig = {
  experimental: {
    typedRoutes: true,
  },
  allowedDevOrigins: ["*.replit.dev", "*.riker.replit.dev"],
};

export default nextConfig;
