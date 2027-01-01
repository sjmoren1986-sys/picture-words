import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import fs from 'node:fs/promises'
import path from 'node:path'

const imageDirectory = path.resolve('user-images')
const allowedTypes: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
}

function sharedImages() {
  return {
    name: 'shared-word-images',
    configureServer(server: { middlewares: { use: (handler: (req: any, res: any, next: () => void) => void) => void } }) {
      server.middlewares.use(async (req, res, next) => {
        const url = new URL(req.url ?? '/', 'http://localhost')

        if (url.pathname.startsWith('/user-images/')) {
          const filename = path.basename(url.pathname)
          if (!/^[a-z0-9-]+\.(jpe?g|png|webp)$/i.test(filename)) { res.statusCode = 404; res.end('Not found'); return }
          try {
            const file = await fs.readFile(path.join(imageDirectory, filename))
            const extension = path.extname(filename).slice(1)
            const contentTypes: Record<string, string> = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' }
            res.statusCode = 200
            res.setHeader('Content-Type', contentTypes[extension] ?? 'application/octet-stream')
            res.setHeader('Cache-Control', 'no-cache')
            res.end(file)
          } catch { res.statusCode = 404; res.end('Not found') }
          return
        }

        if (url.pathname === '/api/word-images' && req.method === 'GET') {
          await fs.mkdir(imageDirectory, { recursive: true })
          const files = await fs.readdir(imageDirectory)
          const images: Record<string, string> = {}
          const priority = ['jpeg', 'jpg', 'png', 'webp']
          files.sort((a, b) => priority.indexOf(path.extname(a).slice(1).toLowerCase()) - priority.indexOf(path.extname(b).slice(1).toLowerCase())).forEach((file) => {
            const match = file.match(/^([a-z0-9-]+)\.(jpe?g|png|webp)$/i)
            if (match) images[match[1]] = `/user-images/${file}`
          })
          res.setHeader('Content-Type', 'application/json')
          res.end(JSON.stringify(images))
          return
        }

        const match = url.pathname.match(/^\/api\/word-images\/([a-z0-9-]+)$/)
        if (!match) { next(); return }
        const wordId = match[1]
        // Writing originals is a local development operation, not a LAN or public API.
        const remote = req.socket?.remoteAddress
        const host = String(req.headers.host ?? '')
        const origin = req.headers.origin
        const loopback = ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(remote)
        const localHost = /^(localhost|127\.0\.0\.1|\[::1\])(?::[0-9]+)?$/i.test(host)
        if (!loopback || !localHost || (origin && origin !== `http://${host}` && origin !== `https://${host}`)) {
          res.statusCode = 403; res.end('Local image manager only'); return
        }
        await fs.mkdir(imageDirectory, { recursive: true })

        if (req.method === 'DELETE') {
          const files = await fs.readdir(imageDirectory)
          await Promise.all(files.filter((file) => file.startsWith(`${wordId}.`)).map((file) => fs.unlink(path.join(imageDirectory, file))))
          res.statusCode = 204
          res.end()
          return
        }

        if (req.method === 'POST') {
          const extension = allowedTypes[String(req.headers['content-type'] ?? '').split(';')[0]]
          if (!extension) { res.statusCode = 415; res.end('Unsupported image type'); return }
          const chunks: Buffer[] = []
          let size = 0
          for await (const chunk of req) {
            size += chunk.length
            if (size > 5 * 1024 * 1024) { res.statusCode = 413; res.end('Image too large'); return }
            chunks.push(chunk)
          }
          const files = await fs.readdir(imageDirectory)
          await Promise.all(files.filter((file) => file.startsWith(`${wordId}.`)).map((file) => fs.unlink(path.join(imageDirectory, file))))
          const filename = `${wordId}.${extension}`
          await fs.writeFile(path.join(imageDirectory, filename), Buffer.concat(chunks))
          res.setHeader('Content-Type', 'application/json')
          res.end(JSON.stringify({ url: `/user-images/${filename}?v=${Date.now()}` }))
          return
        }

        res.statusCode = 405
        res.end('Method not allowed')
      })
    },
  }
}

export default defineConfig({
  build: { target: ["chrome87", "safari14", "firefox83", "edge88"] },
  // The upload/delete middleware is never part of a build or preview.
  plugins: [react(), { ...sharedImages(), apply: 'serve' as const }],
})
