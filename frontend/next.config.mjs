import path from 'node:path';
import { fileURLToPath } from 'node:url';
import withPWAInit from 'next-pwa';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const withPWA = withPWAInit({
  dest: 'public',
  register: true,
  skipWaiting: true,
  disable: process.env.NODE_ENV === 'development',
  runtimeCaching: [
    {
      urlPattern: /^\/models\/.*\.(onnx|json)$/i,
      handler: 'CacheFirst',
      options: {
        cacheName: 'agronavis-onnx-models',
        expiration: {
          maxEntries: 12,
          maxAgeSeconds: 30 * 24 * 60 * 60,
        },
      },
    },
    {
      urlPattern: /^\/wasm\/.*\.(wasm|mjs|js)$/i,
      handler: 'CacheFirst',
      options: {
        cacheName: 'agronavis-ort-wasm',
        expiration: {
          maxEntries: 16,
          maxAgeSeconds: 30 * 24 * 60 * 60,
        },
      },
    },
    {
      urlPattern: /^https:\/\/.*\/api\/(diseases|soil).*$/i,
      handler: 'StaleWhileRevalidate',
      options: {
        cacheName: 'agronavis-reference-api',
        expiration: {
          maxEntries: 50,
          maxAgeSeconds: 7 * 24 * 60 * 60,
        },
      },
    },
    {
      urlPattern: ({ request }) => request.mode === 'navigate',
      handler: 'NetworkFirst',
      options: {
        cacheName: 'agronavis-pages',
        networkTimeoutSeconds: 4,
        expiration: {
          maxEntries: 32,
          maxAgeSeconds: 7 * 24 * 60 * 60,
        },
      },
    },
  ],
});

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  images: {
    unoptimized: true,
  },
  webpack: (config, { isServer }) => {
    if (isServer) {
      config.externals = [...(config.externals || []), 'onnxruntime-web'];
    }
    config.resolve.alias = {
      ...config.resolve.alias,
      'onnxruntime-web': path.resolve(
        __dirname,
        'node_modules/onnxruntime-web/dist/ort.wasm.min.js'
      ),
    };
    return config;
  },
};

export default withPWA(nextConfig);
