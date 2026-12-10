/** @type {import('next').NextConfig} */
const nextConfig = {
  // Builds a small self-contained server for the Docker image (Fly.io). No effect on `npm run dev`.
  output: "standalone",
};

export default nextConfig;
