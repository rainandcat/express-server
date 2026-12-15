import { fileURLToPath, URL } from 'node:url'
import { defineConfig, loadEnv } from 'vite'
import legacy from '@vitejs/plugin-legacy'
import vue2 from '@vitejs/plugin-vue2'
import autoprefixer from 'autoprefixer'
import tailwindcss from 'tailwindcss'

const webDirectory = fileURLToPath(new URL('.', import.meta.url))
const tailwindConfig = fileURLToPath(
  new URL('./tailwind.config.js', import.meta.url)
)

export default defineConfig(({ mode }) => {
  const { API_PROXY_TARGET } = loadEnv(mode, webDirectory, 'API_')

  return {
    plugins: [
      vue2(),
      legacy({
        targets: ['ie >= 11'],
        additionalLegacyPolyfills: ['regenerator-runtime/runtime'],
      }),
    ],
    css: {
      postcss: {
        plugins: [tailwindcss(tailwindConfig), autoprefixer],
      },
    },
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
      },
    },
    server: {
      port: 8666,
      proxy: {
        '/api': {
          target: API_PROXY_TARGET || 'http://127.0.0.1:3030',
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/api/, ''),
        },
      },
    },
  }
})
