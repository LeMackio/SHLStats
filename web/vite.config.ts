import { createReadStream, existsSync, statSync } from 'node:fs'
import path from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

// The data files are built by ../fetch-data.mjs into ../site/data. In dev they are served
// from there at /data, so the React app reads exactly what the live site reads.
const DATA_DIR = path.resolve(import.meta.dirname, '../site/data')
const serveSiteData = (): Plugin => ({
  name: 'serve-site-data',
  configureServer(server) {
    server.middlewares.use('/data', (req, res, next) => {
      const file = path.join(DATA_DIR, decodeURIComponent((req.url || '').split('?')[0]))
      if (!file.startsWith(DATA_DIR) || !existsSync(file) || !statSync(file).isFile()) return next()
      res.setHeader('Content-Type', 'application/json; charset=utf-8')
      createReadStream(file).pipe(res)
    })
  },
})

// Our JSX runtime is part of the site, but the React plugin has Vite bundle it as if it were a package. That copy would have its
// own idea of the chosen language, so it is taken off the list.
const ownJsxRuntime = (): Plugin => ({
  name: 'own-jsx-runtime',
  configResolved(c) {
    for (const o of [c.optimizeDeps, ...Object.values(c.environments).map((e) => e.optimizeDeps)]) if (o.include) o.include = o.include.filter((x) => !x.startsWith('@/'))
  },
})

// https://vite.dev/config/
export default defineConfig({
  // Absolute asset URLs: pages live at different depths (/tabell, /lag/DIF)
  base: '/',
  // jsxImportSource: text in JSX is translated on its way to the page (src/i18n)
  plugins: [react({ jsxImportSource: '@/i18n' }), ownJsxRuntime(), tailwindcss(), serveSiteData()],
  define: {
    // Fallback version for data URLs; the published site gets its own stamp from ../assemble-site.mjs
    __BUILD__: JSON.stringify(Date.now().toString(36)),
  },
  build: {
    rollupOptions: {
      output: {
        // React in its own file, which rarely changes, so browsers keep it cached across updates (the shadcn/Base UI
        // components stay with the pages that use them)
        manualChunks: (id) => (/node_modules\/(react|react-dom|scheduler)\//.test(id) ? 'vendor' : undefined),
      },
    },
  },
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, './src'),
    },
  },
})
