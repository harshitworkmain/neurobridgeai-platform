import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

const origin = url => { try { return new URL(url).origin } catch { return '' } }

/**
 * The built app may load only its own files and talk only to our server and the sign-in service.
 * 'wasm-unsafe-eval' lets it run the body and eye trackers, compiled programs that are its own files. It allows no other code.
 */
const signedInApp = env => ({
  name: 'signed-in-app',
  transformIndexHtml: {
    order: 'post',
    handler(html, ctx) {
      if (ctx.server) return html
      const reach = ["'self'", origin(env.SUPABASE_URL), origin(env.VITE_API_URL || 'http://localhost:3001')].filter(Boolean).join(' ')
      const policy = `default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self'; font-src 'self'; img-src 'self' data: blob:; media-src 'self' data: blob:; connect-src ${reach}; manifest-src 'self'; form-action 'self'; base-uri 'none'; object-src 'none'`
      return html.replace('<meta charset="UTF-8" />', `<meta charset="UTF-8" />\n    <meta http-equiv="Content-Security-Policy" content="${policy}" />`)
    }
  }
})

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  // Only these names reach the website. SUPABASE_SECRET_KEY must never match.
  const envPrefix = ['VITE_', 'SUPABASE_URL', 'SUPABASE_PUBLISHABLE_KEY']
  return {
    plugins: [react(), signedInApp(loadEnv(mode, process.cwd(), envPrefix))],
    envPrefix,
    // local-only holds old copies of the project, which are not part of the website
    server: { watch: { ignored: ['**/local-only/**'] } },
    optimizeDeps: { entries: ['index.html'] },
    // Small files stay files, because the rules above allow no fonts inside the stylesheet
    build: { assetsInlineLimit: 0 }
  }
})
