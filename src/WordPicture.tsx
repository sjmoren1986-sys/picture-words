import { useState } from 'react'

export function WordPicture({ src, emoji, meaning, thumbnail = false }: {
  src?: string
  emoji: string
  meaning: string
  thumbnail?: boolean
}) {
  // The parent keys this component by ID and URL, so a failed image cannot
  // accidentally suppress the next word or a newly uploaded replacement.
  const [failed, setFailed] = useState(false)
  if (!src || failed) return <span className={thumbnail ? undefined : 'art'} role="img" aria-label={meaning}>{emoji}</span>
  return <img className={thumbnail ? undefined : 'art custom-art'} src={src} alt={meaning}
    loading={thumbnail ? 'lazy' : 'eager'} decoding="async" onError={() => setFailed(true)} />
}
