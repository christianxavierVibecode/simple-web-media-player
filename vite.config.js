import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import tailwindcss from '@tailwindcss/vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

const projectRoot = import.meta.dirname;

const staticIcons = [
  ['/favicon.ico', 'image/x-icon'],
  ['/favicon-32x32.png', 'image/png'],
  ['/favicon-16x16.png', 'image/png'],
  ['/apple-touch-icon.png', 'image/png'],
];

function inlineStaticIcons() {
  return {
    name: 'inline-static-icons',
    apply: 'build',
    transformIndexHtml: {
      order: 'pre',
      handler(html) {
        let result = html.replace(
          /^[ \t]*<link rel="manifest" href="\/site\.webmanifest" \/>\r?\n/m,
          ''
        );

        for (const [href, mime] of staticIcons) {
          const file = resolve(projectRoot, 'public', href.slice(1));
          const base64 = readFileSync(file).toString('base64');
          result = result.replace(
            `href="${href}"`,
            `href="data:${mime};base64,${base64}"`
          );
        }

        return result;
      },
    },
  };
}

export default defineConfig(({ command }) => ({
  // The single-file build embeds public icons directly, so dist/ stays one HTML file.
  publicDir: command === 'build' ? false : 'public',
  plugins: [
    tailwindcss(),
    svelte(),
    inlineStaticIcons(),
    viteSingleFile({ removeViteModuleLoader: true }),
  ],
}));
