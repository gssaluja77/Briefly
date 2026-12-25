import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { readFileSync } from 'fs'
import { fileURLToPath } from 'url'
import { dirname, resolve } from 'path'

const __dirname = dirname(fileURLToPath(import.meta.url))

// Ships Mozilla Readability as a plain (non-module) script so it can be
// injected into pages with chrome.scripting.executeScript({ files }).
const copyReadability = () => ({
  name: 'copy-readability',
  generateBundle() {
    this.emitFile({
      type: 'asset',
      fileName: 'vendor/Readability.js',
      source: readFileSync(resolve(__dirname, 'node_modules/@mozilla/readability/Readability.js'), 'utf8'),
    })
  },
})

export default defineConfig({
  plugins: [react(), tailwindcss(), copyReadability()],
  build: {
    rollupOptions: {
      input: {
        sidepanel: resolve(__dirname, 'sidepanel.html'),
        background: resolve(__dirname, 'src/background.js'),
      },
      output: {
        entryFileNames: (chunk) => (chunk.name === 'background' ? 'background.js' : 'assets/[name]-[hash].js'),
      },
    },
  },
})
