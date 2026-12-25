import { loadEnv, type Plugin } from 'vite';
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { SHELTER_PETS } from './src/data/shelterPets';
import { HOME_PREVIEW, petPreview, previewTags, twinPath } from './src/lib/share';

const SLOT = '<!--preview-->';

/**
 * Chat apps don't run scripts, so each rescue gets its own copy of the page with
 * its own preview tags. Set SITE_URL when building, or previews have no picture.
 */
function sharePages(site: string): Plugin {
  return {
    name: 'share-pages',
    enforce: 'post',
    generateBundle(_, bundle) {
      const page = bundle['index.html'];
      if (page?.type !== 'asset') return;
      const html = String(page.source);
      if (!html.includes(SLOT)) this.error(`index.html has lost its ${SLOT} slot`);
      if (!site) this.warn('SITE_URL is not set, so shared links will have no picture.');
      for (const pet of SHELTER_PETS) {
        const preview = petPreview(pet);
        this.emitFile({
          type: 'asset',
          fileName: `${twinPath(pet.id).slice(1)}index.html`,
          source: html
            .replace(SLOT, () => previewTags(preview, site))
            .replace(/<title>.*?<\/title>/s, () => `<title>${preview.title}</title>`),
        });
      }
      page.source = html.replace(SLOT, () => previewTags(HOME_PREVIEW, site));
    },
  };
}

export default defineConfig(({ mode }) => ({
  plugins: [react(), sharePages(loadEnv(mode, '.', 'SITE_').SITE_URL ?? '')],
  worker: { format: 'es' },
  optimizeDeps: { exclude: ['onnxruntime-web'] },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
}));
