import { PHASE_DEVELOPMENT_SERVER } from 'next/constants.js';

/** @type {(phase: string) => import('next').NextConfig} */
const nextConfig = (phase) => ({
  env: {
    // Notes can be left from inside the world (world/notes.ts) in development and on preview
    // deployments, which only the site's owner can open; never on the live site.
    NEXT_PUBLIC_WORLD_NOTES: phase === PHASE_DEVELOPMENT_SERVER || process.env.VERCEL_ENV === 'preview' ? '1' : '',
    // which build this is: a note says which one it was left on
    NEXT_PUBLIC_WORLD_BUILD: (process.env.VERCEL_GIT_COMMIT_SHA ?? '').slice(0, 7),
  },
  // Each project has its own page under /projects/<slug>; the list of them is a section of the home page.
  async redirects() {
    return [{ source: '/projects', destination: '/#project', permanent: false }];
  },
  images: {
    domains: [
      "api.microlink.io", // Microlink Image Preview
    ],
  },
});

export default nextConfig;
