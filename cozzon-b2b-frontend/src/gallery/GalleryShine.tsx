import { useEffect, useRef } from 'react'
import { galleryConfig } from './config'

export function GalleryShine({ paused }: { paused: boolean }) {
  const ref = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    const beam = ref.current!
    const grid = beam.parentElement!
    if (paused || !window.IntersectionObserver || !window.ResizeObserver) return
    const reduced = matchMedia('(prefers-reduced-motion: reduce)')
    const threshold = galleryConfig.shine.visibilityThreshold
    let observer: IntersectionObserver
    let visible = false
    let timer: number | undefined
    const reset = () => {
      window.clearTimeout(timer)
      beam.classList.remove('sweeping')
    }
    const sync = () => {
      reset()
      if (visible && !document.hidden && !reduced.matches) beam.classList.add('sweeping')
    }
    const rest = () => {
      reset()
      const idle = parseFloat(getComputedStyle(beam).getPropertyValue('--shine-idle'))
      timer = window.setTimeout(sync, idle)
    }
    const measure = () => {
      observer?.disconnect()
      const ratio = Math.min(1,innerHeight / Math.max(1,grid.offsetHeight)) * threshold
      observer = new IntersectionObserver(([entry]) => {
        const next = entry.isIntersecting && entry.intersectionRatio >= ratio
        if (next !== visible) {
          visible = next
          sync()
        }
      },{threshold:[0,ratio]})
      observer.observe(grid)
    }
    const resize = new ResizeObserver(measure)
    resize.observe(grid)
    resize.observe(document.documentElement)
    window.addEventListener('resize',measure)
    document.addEventListener('visibilitychange',sync)
    reduced.addEventListener('change',sync)
    beam.addEventListener('animationend',rest)
    return () => {
      reset()
      resize.disconnect()
      observer?.disconnect()
      window.removeEventListener('resize',measure)
      document.removeEventListener('visibilitychange',sync)
      reduced.removeEventListener('change',sync)
      beam.removeEventListener('animationend',rest)
    }
  },[paused])
  return <span className="galleryShine" ref={ref} aria-hidden="true" />
}
