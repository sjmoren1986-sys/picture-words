const localHosts = new Set(['localhost', '127.0.0.1', '[::1]', '::1'])
export const localImageManager = import.meta.env.DEV && localHosts.has(window.location.hostname)

export async function getAllWordImages(): Promise<Record<string, string>> {
  // Vite's dev-only API still serves original images during local editing.
  // A production site reads the generated index only, and needs no server API.
  const response = await fetch(import.meta.env.DEV ? '/api/word-images' : '/words/manifest.json', { cache: import.meta.env.DEV ? 'no-cache' : 'default' })
  if (!response.ok) throw new Error('Could not load images')
  return response.json()
}

export async function saveWordImage(wordId: string, image: Blob): Promise<string> {
  if (!localImageManager) throw new Error('Public images are read-only')
  const response = await fetch(`/api/word-images/${wordId}`, {
    method: 'POST',
    headers: { 'Content-Type': image.type },
    body: image,
  })
  if (!response.ok) throw new Error('Could not save image')
  const result: { url: string } = await response.json()
  return result.url
}

export async function deleteWordImage(wordId: string): Promise<void> {
  if (!localImageManager) throw new Error('Public images are read-only')
  const response = await fetch(`/api/word-images/${wordId}`, { method: 'DELETE' })
  if (!response.ok) throw new Error('Could not delete image')
}
