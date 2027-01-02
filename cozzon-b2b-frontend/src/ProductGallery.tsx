import { useLayoutEffect, useRef, useState, type PointerEvent } from 'react'
import { ChevronLeft, ChevronRight, Expand, ZoomIn, ZoomOut, X } from 'lucide-react'
import './product-gallery.css'

type Point = { x: number; y: number }
const centre = { x: 0, y: 0 }
const magnification = 2.5
const clamp = (value: number, limit: number) => Math.max(-limit, Math.min(limit, value))

export function ProductGallery({ name, pictures }: { name: string; pictures: string[] }) {
  const [index, select] = useState(0)
  const [expanded, expand] = useState(false)
  const [zoomed, zoom] = useState(false)
  const [offset, move] = useState(centre)
  const [dragging, drag] = useState(false)
  const gesture = useRef<{ id: number; start: Point; offset: Point } | null>(null)
  const dragged = useRef(false)
  const viewer = useRef<HTMLDialogElement>(null)
  const mainPhoto = useRef<HTMLButtonElement>(null)
  const count = pictures.length

  function reset() {
    gesture.current = null
    drag(false)
    move(centre)
    zoom(false)
  }

  function go(next: number) {
    reset()
    select(Math.min(count - 1, Math.max(0, next)))
  }

  useLayoutEffect(() => {
    if (!expanded) return
    const dialog = viewer.current!
    dialog.showModal()
    const opener = mainPhoto.current
    return () => {
      dialog.close()
      opener?.focus({preventScroll:true})
    }
  }, [expanded])

function start(e: PointerEvent<HTMLButtonElement>) {
    if (!e.isPrimary || e.button !== 0) return
    e.currentTarget.setPointerCapture(e.pointerId)
    gesture.current = { id: e.pointerId, start: {x:e.clientX, y:e.clientY}, offset }
    dragged.current = false
  }

  function pan(e: PointerEvent<HTMLButtonElement>) {
    const g = gesture.current
    if (!g || e.pointerId !== g.id || (!zoomed && count === 1)) return
    const dx = e.clientX - g.start.x, dy = e.clientY - g.start.y
    if (!dragged.current && Math.hypot(dx,dy) < 7) return
    dragged.current = true
    drag(true)
    const {clientWidth:w, clientHeight:h} = e.currentTarget
    if (zoomed) {
      const image = e.currentTarget.querySelector<HTMLImageElement>('img')!
      const maxX = Math.max(0, (image.clientWidth * magnification - w) / 2)
      const maxY = Math.max(0, (image.clientHeight * magnification - h) / 2)
      move({x:clamp(g.offset.x + dx,maxX),y:clamp(g.offset.y + dy,maxY)})
    } else if (count > 1) {
      const edge = (index === 0 && dx > 0) || (index === count - 1 && dx < 0)
      move({x:clamp(edge ? dx / 5 : dx,w),y:0})
    }
  }

  function finish(e: PointerEvent<HTMLButtonElement>) {
    const g = gesture.current
    if (!g || g.id !== e.pointerId) return
    gesture.current = null
    drag(false)
    if (zoomed || count === 1) return
    const dx = e.clientX - g.start.x
    const threshold = Math.min(65,e.currentTarget.clientWidth * .16)
    if (Math.abs(dx) > threshold && Math.abs(dx) > Math.abs(e.clientY - g.start.y)) {
      dragged.current = true
      go(index + (dx < 0 ? 1 : -1))
    } else move(centre)
  }

  function toggleZoom() {
    move(centre)
    zoom(!zoomed)
  }

  function closeViewer() {
    reset()
    expand(false)
  }

  function stage(full: boolean) {
    const active = full === expanded
    return <div className={'photoStage' + (full ? ' fullPhoto' : '')}>
      <button type="button" ref={full ? undefined : mainPhoto} className="photoSlide"
        aria-label={full ? (zoomed ? 'Zoom out' : 'Zoom in') : 'Enlarge ' + name}
        data-zoom={full && zoomed} data-dragging={active && dragging}
        onPointerDown={start} onPointerMove={pan} onPointerUp={finish}
        onPointerCancel={() => {gesture.current=null;drag(false);if (!zoomed) move(centre)}}
        onClick={e=>{
          if (e.detail && dragged.current) return
          if (full) toggleZoom()
          else {reset();expand(true)}
        }}>
        <span className="photoRail" style={{transform:'translateX(calc(-'+index*100+'% + '+(active && !zoomed ? offset.x : 0)+'px))'}}>
          {pictures.map((src,i)=><span key={i}>
            {Math.abs(i-index)<=1 && <img src={src} draggable={false}
              alt={i===index ? name+' · Image '+(i+1) : ''}
              style={active && zoomed && i===index ? {transform:'translate('+offset.x+'px,'+offset.y+'px) scale('+magnification+')'} : undefined}/>}
          </span>)}
        </span>
        {!full && <span className="photoExpand"><Expand size={18}/></span>}
      </button>
      {count>1 && <>
        <button className="photoPrev" type="button" aria-label="Previous product image" disabled={index===0} onClick={()=>go(index-1)}><ChevronLeft/></button>
        <button className="photoNext" type="button" aria-label="Next product image" disabled={index===count-1} onClick={()=>go(index+1)}><ChevronRight/></button>
        <span className="photoPosition" aria-live="polite">{index+1} / {count}</span>
      </>}
    </div>
  }

  return <div className="productGallery" role="group" aria-label={name+' photos'}
    onKeyDown={e=>{
      if (e.key!=='ArrowLeft' && e.key!=='ArrowRight') return
      e.preventDefault()
      go(index+(e.key==='ArrowLeft'?-1:1))
    }}>
    {stage(false)}
    {expanded && <dialog ref={viewer} className="productViewer" aria-label={name+' enlarged photos'}
      onCancel={e=>{e.preventDefault();e.stopPropagation();closeViewer()}}>
      <div className="photoBar">
        <strong>{name}</strong>
        <button type="button" aria-label={zoomed?'Fit to screen':'Magnify image'} onClick={toggleZoom}>
          {zoomed?<ZoomOut/>:<ZoomIn/>}
        </button>
        <button type="button" aria-label="Close enlarged photos" onClick={closeViewer}><X/></button>
      </div>
      {stage(true)}
    </dialog>}
  </div>
}
