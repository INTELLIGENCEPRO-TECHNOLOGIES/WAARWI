import { mergeConfig } from 'vite';
import { fileURLToPath } from 'node:url';
import main from '../../vite.config';

const appClient = fileURLToPath(new URL('../../src/lib/supabase.ts', import.meta.url));
const demoClient = fileURLToPath(new URL('./supabase.ts', import.meta.url));

export default mergeConfig(main, {
  define: {
    'import.meta.env.VITE_SUPABASE_URL': JSON.stringify('https://waarwi-recette.invalid'),
    'import.meta.env.VITE_SUPABASE_ANON_KEY': JSON.stringify('recette-visuelle'),
  },
  plugins: [{
    name: 'waarwi-recette-isolee',
    enforce: 'pre',
    async resolveId(id, importer) {
      if (!/\/supabase(?:\.ts)?$/.test(id)) return null;
      const resolved = await this.resolve(id, importer, { skipSelf: true });
      return resolved?.id === appClient ? demoClient : null;
    },
    transformIndexHtml(html) {
      return html
        .replace(/\s*<link rel="manifest"[^>]*>/, '')
        .replace(/\s*<script>\s*if \('serviceWorker' in navigator\) \{[\s\S]*?<\/script>/, '')
        .replace(/<title>[^<]*<\/title>/, '<title>Waarwi — Recette visuelle · Données fictives</title>');
    },
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: '_headers',
        source: "/*\n  Content-Security-Policy: connect-src 'self'; base-uri 'self'; object-src 'none'\n  X-Robots-Tag: noindex, nofollow\n",
      });
      this.emitFile({ type: 'asset', fileName: '_redirects', source: '/* /index.html 200\n' });
    },
  }],
});
