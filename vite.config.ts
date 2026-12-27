import { defineConfig } from 'vite'

export default defineConfig({
  base: './',
  // Benchmark snapshots and test captures must not reload a live room.
  server: { watch: { ignored: ['**/.local/**', '**/test-results/**'] } },
  worker: { format: 'es' },
  build: {
    outDir: 'dist/client',
    emptyOutDir: true,
    target: 'es2022',
  },
})
