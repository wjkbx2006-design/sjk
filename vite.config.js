import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { handle } from './server/hotel.js'

function boanApiPlugin() {
  return {
    name: 'boan-api',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const path = req.url?.split('?')[0]
        if (path === '/boan') {
          res.writeHead(302, { Location: '/boan/' })
          res.end()
          return
        }
        if (path === '/boan/') req.url = req.url.replace('/boan/', '/boan/index.html')
        if (!req.url?.startsWith('/api/')) return next()
        try {
          const chunks = []
          let bytes = 0
          for await (const chunk of req) {
            bytes += chunk.length
            if (bytes > 1048576) {
              res.writeHead(413, { 'Content-Type': 'application/json; charset=utf-8' })
              res.end(JSON.stringify({ ok: false, error: '请求内容过大。' }))
              return
            }
            chunks.push(chunk)
          }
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
        } catch {
          res.statusCode = 500
          res.setHeader('Content-Type', 'application/json; charset=utf-8')
          res.end(JSON.stringify({ ok: false, error: '请求处理失败，请重试。' }))
        }
      })
    },
  }
}

export default defineConfig({
  plugins: [react(), boanApiPlugin()],
})
