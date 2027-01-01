// Generate web assets from the owner's original artwork; never alter the originals.
import { createHash } from 'node:crypto'
import { mkdir, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const root = fileURLToPath(new URL('../', import.meta.url))
const source = path.join(root, 'user-images')
const publicWords = path.join(root, 'public', 'words')
const output = path.join(publicWords, 'generated')
const extensions = ['webp', 'png', 'jpg', 'jpeg']
const ids = [...(await readFile(path.join(root, 'src', 'words.ts'), 'utf8')).matchAll(/\bid\s*:\s*['"]([a-z0-9-]+)['"]/g)].map(match => match[1])
const validIds = new Set(ids)
if (!ids.length || ids.length !== validIds.size) throw new Error('词库 ID 为空或重复，停止生成配图。')
const candidates = new Map()
const unknown = []
const duplicates = []

// Optional hand-picked public/words/<id>.<ext> overrides take precedence.
for (const directory of [source, publicWords]) {
  const entries = await readdir(directory, { withFileTypes: true }).catch(error => {
    if (error.code === 'ENOENT') return []
    throw error
  })
  for (const entry of entries.filter(item => item.isFile()).sort((a, b) => a.name.localeCompare(b.name))) {
    const match = entry.name.match(/^([a-z0-9-]+)\.(webp|png|jpe?g)$/i)
    if (!match) continue
    const [, id, extension] = match
    if (!validIds.has(id)) { unknown.push(path.relative(root, path.join(directory, entry.name))); continue }
    const list = candidates.get(id) ?? []
    list.push({ filename: path.join(directory, entry.name), priority: (directory === publicWords ? 0 : 10) + extensions.indexOf(extension.toLowerCase()) })
    candidates.set(id, list)
  }
}
await mkdir(publicWords, { recursive: true })
// Only delete the owned generated directory, never user-images or manually placed files.
await rm(output, { recursive: true, force: true })
await mkdir(output, { recursive: true })
const manifest = {}
const failed = []
let originalBytes = 0
let outputBytes = 0
for (const id of ids) {
  const list = candidates.get(id)
  if (!list) continue
  list.sort((a, b) => a.priority - b.priority || a.filename.localeCompare(b.filename))
  if (list.length > 1) duplicates.push({ id, candidates: list.map(item => path.relative(root, item.filename)) })
  // Try the next source if a preferred file is unreadable.
  for (const { filename } of list) {
    let image
    try {
      // Do not crop or stretch deliberately composed art; preserve alpha and orientation.
      image = await sharp(filename, { failOn: 'error' }).rotate()
        .resize({ width: 500, height: 500, fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 82, effort: 5 }).toBuffer()
    } catch (error) {
      failed.push({ id, file: path.relative(root, filename), reason: error.message })
      continue
    }
    const hash = createHash('sha256').update(image).digest('hex').slice(0, 16)
    const generated = `${id}.${hash}.webp`
    await writeFile(path.join(output, generated), image)
    manifest[id] = `/words/generated/${generated}`
    originalBytes += (await stat(filename)).size
    outputBytes += image.length
    break
  }
}
await writeFile(path.join(publicWords, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n')
const report = {
  totalWords: ids.length, illustratedWords: Object.keys(manifest).length,
  missingWords: ids.filter(id => !manifest[id]), originalBytes, outputBytes,
  unknownFiles: unknown, duplicateIds: duplicates, failedFiles: failed,
}
await writeFile(path.join(root, 'image-build-report.json'), JSON.stringify(report, null, 2) + '\n')
console.log(`Word images: ${report.illustratedWords}/${report.totalWords}; ${(originalBytes / 1024 / 1024).toFixed(2)} MiB -> ${(outputBytes / 1024 / 1024).toFixed(2)} MiB; missing: ${report.missingWords.length}; unknown: ${unknown.length}; duplicates: ${duplicates.length}; failures: ${failed.length}`)
if (unknown.length || duplicates.length || failed.length) console.warn('See image-build-report.json for details.')
