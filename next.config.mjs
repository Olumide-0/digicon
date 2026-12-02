/** @type {import('next').NextConfig} */
const nextConfig = {
  // Admin profile photos are up to 5MB; leave room for the form overhead.
  experimental: { serverActions: { bodySizeLimit: "6mb" } },
  // Product photos uploaded in the admin are served by Cloudinary (see src/lib/storage.js).
  images: { remotePatterns: [{ protocol: "https", hostname: "res.cloudinary.com", pathname: "/**" }] },
  // Development only: let phones/tablets on the same Wi-Fi open the dev site by the computer's
  // address (e.g. http://192.168.1.98:3000). Has no effect on the live site.
  allowedDevOrigins: ["192.168.*.*", "10.*.*.*"],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
