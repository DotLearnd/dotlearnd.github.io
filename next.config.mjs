/** Korkai builds to a static site (the `out` folder), so it can be hosted for free
 * on Vercel, Cloudflare Pages or GitHub Pages. Set NEXT_PUBLIC_BASE_PATH=/korkai
 * when it is served from a sub-folder such as username.github.io/korkai; leave it empty for a root site like dotlearnd.github.io. */
const basePath = process.env.NEXT_PUBLIC_BASE_PATH || '';

const nextConfig = {
  output: 'export',
  trailingSlash: true,
  basePath,
  images: { unoptimized: true },
  reactStrictMode: true,
};

export default nextConfig;
