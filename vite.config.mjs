import { mkdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { defineConfig, normalizePath } from 'vite'
import tailwindcss from '@tailwindcss/vite'
import { viteSingleFile } from 'vite-plugin-singlefile'
import { manifestPath, ocrPath, readCourse, readScan, root } from './scripts/course-source.mjs'
import { prepChapters } from './src/exam/catalog.ts'

function textbook() {
  const id = 'virtual:architecture-book'
  const sourceFiles = [manifestPath, ocrPath].map(normalizePath)
  let source
  const current = () => (source ??= readCourse(prepChapters.flatMap(chapter => chapter.concepts.map(concept => concept.term))))
  return {
    name: 'architecture-textbook',
    resolveId(name) {
      if (name === id) return '\0' + id
    },
    load(name) {
      if (name !== '\0' + id) return
      for (const file of sourceFiles) this.addWatchFile(file)
      return 'export default ' + JSON.stringify(current().book).replaceAll('<', '\\u003c')
    },
    watchChange(file) {
      if (sourceFiles.includes(file)) source = undefined
    },
    configureServer(server) {
      current()
      server.middlewares.use('/scans', (req, res) => {
        const name = new URL(req.url, 'http://localhost').pathname.slice(1)
        const entry = current().scans.get(name)
        if (!entry || !['GET', 'HEAD'].includes(req.method)) {
          res.writeHead(404).end()
          return
        }
        const bytes = readScan(entry)
        res.setHeader('Content-Type', name.endsWith('.png') ? 'image/png' : 'image/jpeg')
        res.setHeader('Content-Length', bytes.length)
        res.end(req.method === 'HEAD' ? undefined : bytes)
      })
    },
    writeBundle(options) {
      const folder = resolve(root, options.dir ?? 'dist', 'scans')
      mkdirSync(folder, { recursive: true })
      for (const [name, entry] of current().scans) {
        writeFileSync(join(folder, name), readScan(entry))
      }
    },
  }
}

// The offline HTML has a single browser bundle. Retain Lucide's React client
// boundary at the bundle entry, where a combined module can express it.
const singleFileClientBoundary = {
  name: 'single-file-client-boundary',
  apply: 'build',
  transform: {
    filter: { id: /[/\\]lucide-react[/\\]dist[/\\]esm[/\\](?:Icon|context)\.mjs$/ },
    handler(code) {
      return code.replace(/^("use strict";\r?\n)"use client";(?=\r?\n)/, '$1')
    },
  },
}

export default defineConfig({
  root,
  base: './',
  publicDir: false,
  plugins: [tailwindcss(), textbook(), singleFileClientBoundary, viteSingleFile()],
  build: {
    outDir: 'dist',
    reportCompressedSize: false,
    rolldownOptions: { output: { banner: '"use client";' } },
  },
})
