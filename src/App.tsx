import { ChangeEvent, useEffect, useMemo, useRef, useState } from 'react'
import { words } from './words'
import { moments } from './moments'
import { deleteWordImage, getAllWordImages, localImageManager, saveWordImage } from './imageStore'
import { WordPicture } from './WordPicture'

type Status = 'known' | 'review'
type Progress = Record<string, Status>

const storageKey = 'picture-words-progress-v1'
const allCategory = '全部'

function selectAmericanVoice(voices: SpeechSynthesisVoice[]) {
  const americanVoices = voices.filter((voice) => /^en[-_]US$/i.test(voice.lang))
  const candidates = americanVoices.length
    ? americanVoices
    : voices.filter((voice) => /^en([-_]|$)/i.test(voice.lang))

  const preferredNames = [
    'google us english', 'google english (united states)',
    'natural', 'ava', 'aria', 'jenny', 'guy', 'andrew',
    'emma', 'brian', 'samantha',
  ]

  return [...candidates].sort((left, right) => {
    const score = (voice: SpeechSynthesisVoice) => {
      const name = voice.name.toLowerCase()
      const preference = preferredNames.findIndex((item) => name.includes(item))
      return (preference < 0 ? 0 : 100 - preference * 5)
        + (/^en[-_]US$/i.test(voice.lang) ? 30 : 0)
        + (voice.localService ? 200 : 0)
    }
    return score(right) - score(left)
  })[0]
}

function loadProgress(): Progress {
  try { return JSON.parse(localStorage.getItem(storageKey) ?? '{}') }
  catch { return {} }
}

export default function App() {
  const [index, setIndex] = useState(0)
  const [selectedCategory, setSelectedCategory] = useState(allCategory)
  const [progress, setProgress] = useState<Progress>(loadProgress)
  const [speaking, setSpeaking] = useState(false)
  const [managerOpen, setManagerOpen] = useState(false)
  const [customImages, setCustomImages] = useState<Record<string, string>>({})
  const [notice, setNotice] = useState('')
  const firstWord = useRef(true)
  const americanVoice = useRef<SpeechSynthesisVoice | null>(null)
  const activeDot = useRef<HTMLButtonElement | null>(null)
  const dotsViewport = useRef<HTMLDivElement | null>(null)
  const categoryOptions = useMemo(() => {
    const counts = new Map<string, number>()
    words.forEach((word) => counts.set(word.category, (counts.get(word.category) ?? 0) + 1))
    return [
      { name: allCategory, count: words.length },
      ...Array.from(counts, ([name, count]) => ({ name, count })),
    ]
  }, [])
  const categoryWords = useMemo(
    () => selectedCategory === allCategory
      ? words
      : words.filter((word) => word.category === selectedCategory),
    [selectedCategory],
  )
  const studyWords = categoryWords.length ? categoryWords : words
  const current = studyWords[index] ?? studyWords[0]
  const currentMoment = moments[index % moments.length]
  const learned = useMemo(
    () => studyWords.filter((word) => progress[word.id] === 'known').length,
    [progress, studyWords],
  )

  useEffect(() => {
    try { localStorage.setItem(storageKey, JSON.stringify(progress)) }
    catch { // Storage may be blocked in an embedded browser. Keep the session usable.
    }
  }, [progress])
  useEffect(() => {
    if (!('speechSynthesis' in window)) return

    const loadVoice = () => {
      americanVoice.current = selectAmericanVoice(speechSynthesis.getVoices()) ?? null
    }

    loadVoice()
    speechSynthesis.addEventListener('voiceschanged', loadVoice)
    return () => {
      speechSynthesis.removeEventListener('voiceschanged', loadVoice)
      speechSynthesis.cancel()
    }
  }, [])
  useEffect(() => {
    let active = true
    getAllWordImages().then((images) => {
      if (!active) return
      setCustomImages(images)
    }).catch(() => { if (active && localImageManager) setNotice('读取自定义图片失败，请重试。') })
    return () => { active = false }
  }, [])

  useEffect(() => {
    if (categoryWords.length === 0) {
      setSelectedCategory(allCategory)
      setIndex(0)
    }
  }, [categoryWords.length])
  useEffect(() => {
    if (index >= studyWords.length) setIndex(0)
  }, [index, studyWords.length])
  useEffect(() => {
    const dot = activeDot.current
    const viewport = dotsViewport.current
    if (!dot || !viewport) return
    const left = dot.offsetLeft - viewport.clientWidth / 2 + dot.clientWidth / 2
    viewport.scrollTo?.({ left: Math.max(0, left), behavior: 'smooth' })
  }, [index, selectedCategory])

  const changeCategory = (category: string) => {
    setSelectedCategory(category)
    setIndex(0)
  }
  const move = (step: number) => setIndex((value) => (value + step + studyWords.length) % studyWords.length)
  const random = () => setIndex((value) => {
    if (studyWords.length < 2) return value
    let next = value
    while (next === value) next = Math.floor(Math.random() * studyWords.length)
    return next
  })

  const speak = (text = current.word, kind: 'word' | 'sentence' = 'word') => {
    if (!('speechSynthesis' in window)) return
    speechSynthesis.cancel()
    const utterance = new SpeechSynthesisUtterance(text)
    utterance.lang = 'en-US'
    utterance.rate = kind === 'word' ? 0.78 : 0.92
    utterance.pitch = 1
    utterance.volume = 1
    const voice = americanVoice.current ?? selectAmericanVoice(speechSynthesis.getVoices())
    if (voice) utterance.voice = voice
    utterance.onstart = () => setSpeaking(true)
    utterance.onend = () => setSpeaking(false)
    utterance.onerror = () => setSpeaking(false)
    speechSynthesis.speak(utterance)
  }

  useEffect(() => {
    if (firstWord.current) {
      firstWord.current = false
      return
    }
    speak(current.word)
  }, [current.id])

  const mark = (status: Status) => {
    setProgress((value) => ({ ...value, [current.id]: status }))
    window.setTimeout(() => move(1), 180)
  }

  const replaceImage = async (wordId: string, event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) { setNotice('请选择 JPG、PNG 或 WebP 图片。'); return }
    if (file.size > 5 * 1024 * 1024) { setNotice('图片不能超过 5 MB。'); return }
    try {
      const url = await saveWordImage(wordId, file)
      setCustomImages((value) => ({ ...value, [wordId]: url }))
      setNotice('图片已保存。')
    } catch { setNotice('图片保存失败，请重试。') }
  }

  const restoreImage = async (wordId: string) => {
    try {
      await deleteWordImage(wordId)
      setCustomImages((value) => {
        const next = { ...value }
        delete next[wordId]
        return next
      })
      setNotice('已恢复默认图片。')
    } catch { setNotice('恢复默认图片失败，请重试。') }
  }

  return (
    <main className="app-shell">
      <header className="topbar">
        <div className="brand"><span className="brand-mark">P</span><div><strong>图词岛</strong><small>PICTURE WORDS</small></div></div>
        {localImageManager && <button className="profile" onClick={() => { setManagerOpen(true); setNotice('') }} aria-label="管理单词图片">管理单词 <span>⚙</span></button>}
      </header>

      <section className="category-directory" aria-labelledby="category-title">
        <div className="category-heading">
          <div><p>WORD CATEGORIES</p><h2 id="category-title">单词分类</h2></div>
          <span>随词库自动更新</span>
        </div>
        <div className="category-list">
          {categoryOptions.map((category) => (
            <button
              key={category.name}
              className={selectedCategory === category.name ? 'active' : ''}
              onClick={() => changeCategory(category.name)}
              aria-pressed={selectedCategory === category.name}
            >
              <span>{category.name}</span><strong>{category.count}</strong>
            </button>
          ))}
        </div>
      </section>

      <section className="hero-copy">
        <div className="english-moment" key={`${selectedCategory}-${current.id}`}>
          <p className="eyebrow">ENGLISH MOMENT · {String(index + 1).padStart(2, '0')}</p>
          <blockquote>{currentMoment.english}</blockquote>
          <p className="moment-translation">{currentMoment.chinese}</p>
        </div>
        <div className="progress-wrap">
          <span>{selectedCategory === allCategory ? '全部进度' : `${selectedCategory}进度`}</span><strong>{learned} / {studyWords.length}</strong>
          <div className="progress-track"><i style={{ width: `${studyWords.length ? learned / studyWords.length * 100 : 0}%` }} /></div>
        </div>
      </section>

      <section className="study-layout">
        <button className="nav-arrow left" onClick={() => move(-1)} aria-label="上一个单词">‹</button>
        <article className="word-card" key={current.id}>
          <div className="picture" style={{ background: `linear-gradient(145deg, ${current.colors[0]}, color-mix(in srgb, ${current.colors[0]} 62%, white))` }}>
            <span className="category">{current.category}</span>
            <WordPicture key={`${current.id}:${customImages[current.id] ?? ''}`} src={customImages[current.id]} emoji={current.emoji} meaning={current.meaning} />
            <span className="picture-label">LOOK · LISTEN · LEARN</span>
          </div>
          <div className="word-info">
            <div className="word-heading"><div><h2>{current.word}</h2><p>{current.phonetic}</p></div>
              <button className={speaking ? 'sound speaking' : 'sound'} onClick={() => speak()} aria-label={`播放 ${current.word} 的发音`}>♪<span>{speaking ? '播放中' : '听发音'}</span></button>
            </div>
            <div className="meaning"><span>中文</span><strong>{current.meaning}</strong></div>
            <button className="example" onClick={() => speak(current.example, 'sentence')}>
              <span>例句</span>
              <span className="example-copy"><p>{current.example}</p><small>{current.exampleMeaning}</small></span>
              <i>♪</i>
            </button>
            <div className="actions">
              <button className={progress[current.id] === 'review' ? 'review active' : 'review'} onClick={() => mark('review')}><span>↻</span>还要复习</button>
              <button className={progress[current.id] === 'known' ? 'known active' : 'known'} onClick={() => mark('known')}><span>✓</span>我认识了</button>
            </div>
          </div>
        </article>
        <button className="nav-arrow right" onClick={() => move(1)} aria-label="下一个单词">›</button>
      </section>

      <footer className="bottom-controls">
        <button onClick={random}>⤨&nbsp; 随机抽查</button>
        <div className="dot-navigation">
          <span>{index + 1} / {studyWords.length}</span>
          <div className="dots" ref={dotsViewport}>{studyWords.map((word, i) => <button ref={i === index ? activeDot : undefined} key={word.id} onClick={() => setIndex(i)} className={i === index ? 'active' : ''} aria-label={`查看 ${word.word}`} />)}</div>
        </div>
        <p>学习记录会自动保存在这台设备上</p>
      </footer>

      {localImageManager && managerOpen && <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setManagerOpen(false) }}>
        <section className="manager" role="dialog" aria-modal="true" aria-labelledby="manager-title">
          <header><div><p>WORD LIBRARY</p><h2 id="manager-title">管理单词图片</h2></div><button onClick={() => setManagerOpen(false)} aria-label="关闭管理窗口">×</button></header>
          <p className="manager-help">选择一张图片即可立即替换。支持 JPG、PNG、WebP，最大 5 MB；原图保存在本项目中，提交 GitHub 后随下一次网站构建发布。</p>
          {notice && <p className="notice" role="status">{notice}</p>}
          <div className="word-grid">
            {words.map((word) => <article className="manage-item" key={word.id}>
              <div className="manage-preview" style={{ background: word.colors[0] }}>
                <WordPicture key={`${word.id}:${customImages[word.id] ?? ''}`} src={customImages[word.id]} emoji={word.emoji} meaning={word.meaning} thumbnail />
              </div>
              <div className="manage-meta"><strong>{word.word}</strong><span>{word.meaning}</span></div>
              <label className="upload-button">选择图片<input type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => replaceImage(word.id, event)} /></label>
              {customImages[word.id] && <button className="restore-button" onClick={() => restoreImage(word.id)}>恢复默认</button>}
            </article>)}
          </div>
        </section>
      </div>}
    </main>
  )
}
