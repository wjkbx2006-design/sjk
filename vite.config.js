import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { handle } from './server/hotel.js'

function boanApiPlugin() {
  return {
    name: 'boan-api',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (req.url === '/boan') {
          res.writeHead(302, { Location: '/boan/' })
          res.end()
          return
        }
        if (!req.url?.startsWith('/api/')) return next()
        try {
          const chunks = []
          for await (const chunk of req) chunks.push(chunk)
          const body = chunks.length ? Buffer.concat(chunks) : undefined
          const request = new Request(`http://${req.headers.host || 'localhost'}${req.url}`, {
            method: req.method,
            headers: req.headers,
            body: req.method === 'GET' || req.method === 'HEAD' ? undefined : body,
          })
          const response = await handle(request, {})
          res.statusCode = response.status
          response.headers.forEach((value, key) => res.setHeader(key, value))
          res.end(Buffer.from(await response.arrayBuffer()))
        } catch (err) {
          res.statusCode = 500
          res.setHeader('Content-Type', 'application/json; charset=utf-8')
          res.end(JSON.stringify({ ok: false, error: err.message }))
        }
      })
    },
  }
}

export default defineConfig({
  plugins: [react(), boanApiPlugin()],
})
