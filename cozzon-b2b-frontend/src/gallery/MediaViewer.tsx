import { galleryConfig } from './config'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ChevronLeft, ChevronRight, Pause, Play, Volume2, VolumeX, X } from 'lucide-react'
import type { GalleryItem } from './service'

function Reel({ item, fail }: { item: GalleryItem; fail: () => void }) {
  const ref = useRef<HTMLVideoElement>(null)
  const progress = useRef<HTMLProgressElement>(null)
  const [playing, setPlaying] = useState(false)
  const [muted, setMuted] = useState(galleryConfig.viewer.videoInitiallyMuted)
  const play = (video: HTMLVideoElement) => {
    video.play().catch(() => { if (video.isConnected) setPlaying(false) })
  }
  const toggle = () => {
    const video = ref.current!
    if (video.paused) play(video)
    else video.pause()
  }
  useLayoutEffect(() => {
    const video = ref.current!
    const pauseHidden = () => { if (document.hidden) video.pause() }
    document.addEventListener('visibilitychange',pauseHidden)
    if (progress.current) progress.current.value = 0
    video.src = item.mediaUrl
    play(video)
    return () => {
      document.removeEventListener('visibilitychange',pauseHidden)
      video.pause()
      video.removeAttribute('src')
      video.load()
    }
  },[item.mediaUrl])
  return <>
    <video ref={ref} playsInline poster={item.thumbnailUrl} muted={muted} aria-label={item.altText}
      onError={event => { if (event.currentTarget.error) fail() }}
      onPlaying={() => setPlaying(true)} onPause={() => setPlaying(false)}
      onTimeUpdate={event => {
        const video = event.currentTarget
        if (progress.current && video.duration) progress.current.value = video.currentTime/video.duration
      }} />
    <button className="reelToggle" onClick={toggle} aria-label={playing ? 'Pause video' : 'Play video'}>
      {!playing && <Play fill="currentColor" />}
    </button>
    <button className="reelSound" onClick={() => setMuted(!muted)} aria-label={muted ? 'Unmute' : 'Mute'}>
      {muted ? <VolumeX /> : <Volume2 />}
    </button>
    <progress ref={progress} max={1} aria-label="Playback progress" />
    {playing && <button className="reelPause" aria-label="Pause playback" onClick={toggle}><Pause /></button>}
  </>
}

function FullMedia({ item }: {item: GalleryItem}) {
  const [failed, fail] = useState(false)
  if (failed) return <p role="status">This item is unavailable.</p>
  return item.type === 'video'
    ? <Reel item={item} fail={() => fail(true)} />
    : <img src={item.mediaUrl} alt={item.altText} onError={() => fail(true)} />
}

type ViewerProps = {
  items: GalleryItem[]
  initial: number
  close: () => void
}
export function MediaViewer({items,initial,close}: ViewerProps) {
  const dialog = useRef<HTMLDialogElement>(null)
  const touch = useRef<{x:number;y:number} | null>(null)
  const [index, select] = useState(initial)
  const step = (amount: number) => select(i => (i + amount + items.length) % items.length)
  const closing = useRef(false)
  const exit = () => {
    if (closing.current) return
    closing.current = true
    if (history.state?.galleryViewer) history.back()
    else close()
  }

  useLayoutEffect(() => {
    const box = dialog.current!
    const previous = document.activeElement as HTMLElement | null
    const offset = window.scrollY
    const root = document.documentElement
    const overflow = root.style.overflow
    root.style.overflow = 'hidden'
    box.showModal()
    return () => {
      box.close()
      root.style.overflow = overflow
      previous?.focus({preventScroll:true})
      window.scrollTo({top:offset,behavior:'instant'})
    }
  },[])
  useEffect(() => {
    if (!history.state?.galleryViewer) history.pushState({galleryViewer:true},'',location.href)
    window.addEventListener('popstate',close)
    return () => window.removeEventListener('popstate',close)
  },[close])

  return createPortal(
    <dialog ref={dialog} aria-label="Gallery viewer" className="mediaViewer"
      onCancel={event=>{event.preventDefault();exit()}}
      onKeyDown={event=>{
        if (galleryConfig.viewer.keyboardNavigation && ['ArrowRight','ArrowDown','ArrowLeft','ArrowUp'].includes(event.key)) {
          event.preventDefault()
          step(event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : -1)
        }
      }}
      onTouchStart={event=>{
        const point = event.touches[0]
        touch.current = galleryConfig.viewer.swipeEnabled && event.touches.length === 1 ? {x:point.clientX,y:point.clientY} : null
      }}
      onTouchCancel={()=>{touch.current=null}}
      onTouchEnd={event=>{
        const start = touch.current
        touch.current = null
        if (!start || event.touches.length || (window.visualViewport?.scale ?? 1) > 1) return
        const dx = event.changedTouches[0].clientX - start.x
        const dy = event.changedTouches[0].clientY - start.y
        const delta = Math.abs(dx)>Math.abs(dy) ? dx : dy
        if (Math.abs(delta)>galleryConfig.viewer.swipeThreshold) {
          step(delta<0 ? 1 : -1)
        }
      }}>
      <button className="viewerClose" aria-label="Close gallery" onClick={exit}><X /></button>
      <FullMedia key={items[index].id} item={items[index]} />
      {items.length>1 && <>
        <button className="viewerPrev" aria-label="Previous media" onClick={()=>step(-1)}><ChevronLeft /></button>
        <button className="viewerNext" aria-label="Next media" onClick={()=>step(1)}><ChevronRight /></button>
      </>}
    </dialog>,document.body
  )
}
