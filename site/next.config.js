const { createHash } = require('node:crypto');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

// Keep saved sphere cards across unrelated releases. Changes to the drawing code,
// inks or typefaces invalidate the artwork even when the printed text is unchanged.
const artwork = createHash('sha256');
[
  'src/components/courseSphere/sleeves.mjs',
  'src/lib/courseInks.mjs',
  'src/styles/fonts.scss',
  'public/fonts/Inter-Bold.woff2',
  'public/fonts/InterDisplay-SemiBold.woff2',
  'public/fonts/InterDisplay-ExtraBold.woff2',
].forEach((file) => artwork.update(readFileSync(join(__dirname, file))));

// Static export for GitHub Pages. The site is served from a sub-path of the
// Pages project, so every route and asset URL carries a basePath. The published
// build sets SITE_BASE_PATH=/tmu-course-guides (.github/workflows/pages.yml).
// Without it the default is the earlier preview location, /tmu-course-guides/next,
// which the QA scripts in scripts/ expect. NEXT_PUBLIC_BASE_PATH works too, and
// '' builds for a domain root.
const rawBasePath = process.env.SITE_BASE_PATH ?? process.env.NEXT_PUBLIC_BASE_PATH ?? '/tmu-course-guides/next';
const basePath = rawBasePath === '/' ? '' : rawBasePath.replace(/\/+$/, '');

/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'export',
  basePath,
  assetPrefix: basePath || undefined,
  trailingSlash: true,
  pageExtensions: ['page.jsx'],
  env: {
    // Read by src/utils/basePath.js for files in public/ (images, models,
    // HDRs, fonts referenced from JS) that Next does not prefix by itself.
    NEXT_PUBLIC_BASE_PATH: basePath,
    NEXT_PUBLIC_SLEEVE_ART: artwork.digest('hex').slice(0, 16),
  },
  sassOptions: {
    // Lets SCSS reach files in public/ under the basePath: url('#{$base-path}/fonts/x.woff2').
    additionalData: `$base-path: '${basePath}';`,
  },
  experimental: {
    // optimizeCss: true,
    // nextScriptWorkers: true,
  },
  // uncomment the following snippet if using styled components
  // compiler: {
  //   styledComponents: true,
  // },
  reactStrictMode: false, // Recommended for the `pages` directory, default in `app`.

  // No image optimisation server on GitHub Pages.
  images: { unoptimized: true },
  webpack(config, { isServer, webpack }) {
    // React Bits' Infinite Menu (src/components/courseSphere/InfiniteMenu.jsx) is kept byte for byte as published,
    // and it imports its own stylesheet. The pages router takes global CSS only from _app, which imports that
    // stylesheet itself (src/pages/_app.page.jsx), so the component's own import becomes an empty module.
    config.plugins.push(
      new webpack.NormalModuleReplacementPlugin(/^\.\/InfiniteMenu\.css$/, (resource) => {
        if (/courseSphere[\\/]InfiniteMenu\.jsx$/.test(resource.contextInfo?.issuer || '')) {
          resource.request = 'data:text/javascript,';
        }
      }),
    );
    if (!isServer) {
      // We're in the browser build, so we can safely exclude the sharp module
      config.externals.push('sharp');
    }
    // shader support
    config.module.rules.push({
      test: /\.(glsl|vs|fs|vert|frag)$/,
      exclude: /node_modules/,
      use: ['raw-loader', 'glslify-loader'],
    });

    return config;
  },
  // headers() and redirects() are not supported by `output: 'export'`.
  // The /404 -> / redirect is still done client side by src/pages/404.page.jsx;
  // /home -> / is dropped (GitHub Pages serves 404.html for it, which redirects).
};

module.exports = nextConfig;
