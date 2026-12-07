/** @type {import('next').NextConfig} */
const nextConfig = {
  /* config options here */
  // Lets tests run a second server with its own build folder: NEXT_DIST_DIR=.next-e2e
  distDir: process.env.NEXT_DIST_DIR || ".next",
  cacheComponents: true,
  partialPrefetching: true,
};

export default nextConfig;
