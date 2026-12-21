import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { defineConfig } from 'vite';
import { visualizer } from 'rollup-plugin-visualizer';

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    visualizer({
      filename: 'dist/bundle-analysis.html',
      template: 'treemap',
      gzipSize: true,
      brotliSize: true,
      open: false,
    }),
    visualizer({
      filename: 'dist/bundle-analysis.json',
      template: 'raw-data',
      gzipSize: true,
      brotliSize: true,
    }),
  ],

  resolve: {
    dedupe: ['react', 'react-dom', '@tanstack/react-query', '@tanstack/query-core', 'react-router', 'react-router-dom'],
    alias: {
      '@': path.resolve(import.meta.dirname, './src'),
    },
  },

  server: {
    port: 3000,
    host: '0.0.0.0',
  },

  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: 'react-core',
              test: /node_modules[\\/](?:react|react-dom|scheduler)[\\/]/,
              priority: 30,
            },
            {
              name: 'router-vendor',
              test: /node_modules[\\/](?:react-router|react-router-dom)[\\/]/,
              priority: 25,
            },
            {
              name: 'query-vendor',
              test: /node_modules[\\/]@tanstack[\\/]/,
              priority: 20,
            },
            {
              name: 'ui-vendor',
              test: /node_modules[\\/](?:@radix-ui|lucide-react|sonner|class-variance-authority|clsx|tailwind-merge)[\\/]/,
              priority: 15,
            },
            {
              name: 'forms-vendor',
              test: /node_modules[\\/](?:react-hook-form|@hookform|zod)[\\/]/,
              priority: 10,
            },
          ],
        },
      },
    },
  },
});