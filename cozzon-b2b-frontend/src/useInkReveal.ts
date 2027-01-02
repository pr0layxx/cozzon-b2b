import { useLayoutEffect, type RefObject } from 'react'
import type { Client } from './TrustedBrandsSection'

export const ink = {
  columns: {desktop: 6, tablet: 4, mobile: 3},
  particleCount: 112,
  minRadius: 36,
  maxRadius: 81,
  expansionMs: 780,
  irregularity: .17,
  noise: .06,
  sensitivity: .37,
  satellites: 4,
  durationMs: 2550,
  threshold: .30,
  maxDpr: 2,
  maxPixels: 2600000,
}

type Drop = {
  x: number
  y: number
  start: number
  duration: number
  automatic: boolean
  edge: [number,number][]
}
const tau = 2 * Math.PI
const random = (lo:number,hi:number) => lo + Math.random() * (hi-lo)

function droplet(x:number, y:number, radius:number, start:number, duration:number, automatic=false): Drop {
  const phase=random(0,tau), tilt=random(0,tau)
  const edge: Drop['edge'] = []
  const segments=Math.max(16,Math.min(138,Math.ceil(radius*1.6)))
  for(let i=0;i<segments;i++){
    const a=tau*i/segments
    const lobes=.55*Math.cos(3*a+phase)+.32*Math.sin(5*a+tilt)+.25*Math.sin(9*a-phase)
    const grain=.4*Math.sin(21*a+tilt)+random(-.75,.75)
    const length=radius*(1+ink.irregularity*lobes+ink.noise*grain)
    edge.push([Math.cos(a)*length,Math.sin(a)*length])
  }
  return {x,y,start,duration,edge,automatic}
}

// Stagger thin layers of pigment along the moving edge. A permanent mask retains
// the absorbed ink after the particle itself is retired.
function spread(ctx: CanvasRenderingContext2D, drop: Drop, time:number) {
  const progress = Math.min(1,(time-drop.start)/drop.duration)
  if (progress < 0) return
  const growth = drop.automatic ? progress**1.65 : 1-(1-progress)**2
  const radius = .045 + .955*growth
  ctx.save()
  ctx.translate(drop.x,drop.y)
  ctx.scale(radius,radius)
  ctx.beginPath()
  for(const [x,y] of drop.edge) ctx.lineTo(x,y)
  ctx.closePath()
  ctx.globalAlpha=.1
  ctx.lineWidth=5
  ctx.stroke()
  ctx.globalAlpha=.32
  ctx.lineWidth=2
  ctx.stroke()
  ctx.globalAlpha=1
  ctx.fill()
  ctx.restore()
}

function layer() {
  return document.createElement('canvas').getContext('2d')
}

// Preserve the silhouette of transparent PNGs. Flattened logos need their
// white backing removed before they can be printed on dark ink.
function lightMark(img: HTMLImageElement,w:number,h:number,paper:string) {
  const stamp=layer()
  if (!stamp) throw Error('No canvas')
  stamp.canvas.width=w
  stamp.canvas.height=h
  stamp.drawImage(img,0,0,w,h)
  const pixels=stamp.getImageData(0,0,w,h)
  const rgba=pixels.data
  const opaque=rgba[3]===255 && rgba[w*4-1]===255 && rgba[rgba.length-1]===255
  // Keep original colours when the mark already contrasts with the ink.
  let dark=0, coverage=0
  for(let i=0;i<rgba.length;i+=4) {
    const r=rgba[i]!,g=rgba[i+1]!,b=rgba[i+2]!
    if(opaque) rgba[i+3]=255-Math.min(r,g,b)
    const alpha=rgba[i+3]!
    coverage+=alpha
    if(.21*r+.72*g+.07*b<140)dark+=alpha
  }
  if(opaque)stamp.putImageData(pixels,0,0)
  if(dark>coverage*.15){
    stamp.globalCompositeOperation='source-in'
    stamp.fillStyle=paper
    stamp.fillRect(0,0,w,h)
  }
  return stamp.canvas
}

type ElementRef<T> = RefObject<T|null>
export function useInkReveal(
  section: ElementRef<HTMLElement>,
  grid: ElementRef<HTMLDivElement>,
  canvas: ElementRef<HTMLCanvasElement>,
  complete: RefObject<boolean>,
  clients: Client[],
) {
  useLayoutEffect(()=>{
    const root=section.current!, base=grid.current!, output=canvas.current!
    if(!window.matchMedia || !window.requestAnimationFrame || !window.PointerEvent) return
    const theme=getComputedStyle(root)
    const colour=theme.color
    const paper=theme.backgroundColor
    const reduced=matchMedia('(prefers-reduced-motion: reduce)')
    const touch=matchMedia('(hover: none), (pointer: coarse)')
    if(!touch.addEventListener) return
    const ctx=output.getContext('2d'), mask=layer(), revealed=layer()
    if(!ctx || !mask || !revealed || !window.IntersectionObserver || !window.ResizeObserver) return
    let width=0,height=0,dpr=1,frame=0,active=false,disabled=false
    let last: {x:number;y:number}|undefined
    let drops: Drop[]=[]
    let autoStart: number|undefined
    const marks=new WeakMap<HTMLImageElement,HTMLCanvasElement>()
    const images=Array.from(base.querySelectorAll('img'))
    let positions: DOMRect[]=[]
    const completed=()=>complete.current || reduced.matches

    function paint(){
      if(!ctx||!mask||!revealed)return
      ctx.clearRect(0,0,output.width,output.height)
      ctx.drawImage(mask.canvas,0,0)
      ctx.globalCompositeOperation='source-in'
      ctx.drawImage(revealed.canvas,0,0)
      ctx.globalCompositeOperation='source-over'
    }
    function refresh(){
      if(!revealed||!mask||disabled||!width)return
      const bounds=base.getBoundingClientRect()
      positions=images.map(img=>img.parentElement!.getBoundingClientRect())
      revealed.setTransform(dpr,0,0,dpr,0,0)
      revealed.clearRect(0,0,width,height)
      try {
        for(const [i,img] of images.entries()){
          const boundsCell=positions[i]!
          const x=boundsCell.left-bounds.left, y=boundsCell.top-bounds.top
          const {width:w,height:h}=boundsCell
          revealed.fillStyle=colour
          revealed.fillRect(x,y,w,h)
          if(!img.naturalWidth)continue
          const rect=img.getBoundingClientRect()
          const scale=Math.min(rect.width/img.naturalWidth,rect.height/img.naturalHeight)
          const iw=img.naturalWidth*scale,ih=img.naturalHeight*scale
          const mw=Math.ceil(iw*dpr), mh=Math.ceil(ih*dpr)
          let mark=marks.get(img)
          if(!mark || mark.width!==mw || mark.height!==mh){
            mark=lightMark(img,mw,mh,paper)
            marks.set(img,mark)
          }
          revealed.drawImage(mark,x+(w-iw)/2,y+(h-ih)/2,iw,ih)
        }
        paint()
      } catch {
        disabled=true
        stop()
        base.classList.remove('animating')
        output.hidden=true
      }
    }
    function stop(){
      cancelAnimationFrame(frame)
      frame=0
      last=undefined
    }
    function resize(){
      if(!ctx||!revealed||!mask||disabled)return
      const bounds=base.getBoundingClientRect()
      if(!bounds.width||!bounds.height)return
      const ratio=Math.min(devicePixelRatio||1,ink.maxDpr,Math.sqrt(ink.maxPixels/(bounds.width*bounds.height)))
      if(width===bounds.width&&height===bounds.height&&ratio===dpr)return
      // Transfer each logo's already inked area to its new position on reflow.
      const previous=layer()
      if(previous&&width){
        previous.canvas.width=output.width
        previous.canvas.height=output.height
        previous.drawImage(mask.canvas,0,0)
      }
      const oldDpr=dpr
      const oldOrigin=positions[0]
      width=bounds.width
      height=bounds.height
      dpr=ratio
      for(const layer of [output,mask.canvas,revealed.canvas]){
        layer.width=Math.ceil(width*dpr)
        layer.height=Math.ceil(height*dpr)
      }
      mask.setTransform(dpr,0,0,dpr,0,0)
      if(previous&&oldOrigin&&!completed()){
        positions.forEach((old,i)=>{
          const next=images[i]!.parentElement!.getBoundingClientRect()
          mask.drawImage(previous.canvas,(old.x-oldOrigin.x)*oldDpr,(old.y-oldOrigin.y)*oldDpr,
            old.width*oldDpr,old.height*oldDpr,next.x-bounds.x,next.y-bounds.y,next.width,next.height)
        })
      }
      drops=[]
      last=undefined
      if(complete.current)mask.fillRect(0,0,width,height)
      else if(autoStart!==undefined) seed(autoStart)
      refresh()
    }

    function seed(start:number){
      // Cover the full grid even when the catalogue leaves a partial last row.
      const across=Math.min(ink.columns.desktop,Math.ceil(width/120))
      const down=Math.min(Math.ceil(height/92),Math.floor(ink.particleCount/across))
      const w=width/across,h=height/down
      for(let i=0;i<across*down;i++){
        const x=(i%across+random(.26,.74))*w, y=(Math.floor(i/across)+random(.26,.74))*h
        const delay=random(0,.30)*ink.durationMs
        const duration=(ink.durationMs-delay)*random(.85,1)
        drops.push(droplet(x,y,Math.hypot(w,h)*1.1,start+delay,duration,true))
      }
    }
    function tick(time:number){
      frame=0
      if(!mask||!active||disabled||reduced.matches)return
      if(autoStart!==undefined && time-autoStart>=ink.durationMs){
        mask.fillRect(0,0,width,height)
        complete.current=true
        autoStart=undefined
        drops=[]
      }else{
        for(const d of drops)spread(mask,d,time)
        drops=drops.filter(d=>time<d.start+d.duration)
      }
      paint()
      if(drops.length||autoStart!==undefined)wake()
    }
    function wake(){
      if(!frame&&active&&!disabled&&!reduced.matches)frame=requestAnimationFrame(tick)
    }
    function pointer(e:PointerEvent){
      if(touch.matches||e.pointerType!=='mouse'||!active||disabled||completed())return
      const bounds=base.getBoundingClientRect()
      const x=e.clientX-bounds.x, y=e.clientY-bounds.y
      const distance=last?Math.hypot(x-last.x,y-last.y):0
      if(last&&distance<ink.minRadius*ink.sensitivity)return
      const count=Math.max(1,Math.ceil(distance/(ink.minRadius*.95)))
      const start=performance.now()
      const prior=last||{x,y}
      for(let i=1;i<=count;i++){
        const cx=prior.x+(x-prior.x)*i/count,cy=prior.y+(y-prior.y)*i/count
        const r=random(ink.minRadius,ink.maxRadius)
        const duration=ink.expansionMs*random(.72,1.18)
        drops.push(droplet(cx,cy,r,start,duration))
        for(let j=0;j<ink.satellites;j++){
          const angle=random(0,tau), offset=random(.62,1.4)*r
          drops.push(droplet(cx+Math.cos(angle)*offset,cy+Math.sin(angle)*offset,
            random(.06,.36)*r,start+random(0,100),duration*.7))
        }
      }
      if(drops.length>ink.particleCount)drops.splice(0,drops.length-ink.particleCount)
      last={x,y}
      wake()
    }
    function leave(){last=undefined}
    function activate(){
      if(disabled)return
      stop()
      base.classList.toggle('animating',!reduced.matches)
      output.hidden=reduced.matches
      if(reduced.matches)return
      if(touch.matches&&visibleFraction>=ink.threshold&&!complete.current&&autoStart===undefined){
        autoStart=performance.now()
        drops=[]
        seed(autoStart)
      }
      if(drops.length||autoStart!==undefined)wake()
    }
    let visibleFraction=0
    const observer=new IntersectionObserver(([entry])=>{
      if(!entry)return
      active=entry.isIntersecting
      visibleFraction=entry.intersectionRect.height/Math.min(innerHeight,entry.boundingClientRect.height)
      activate()
    },{threshold:[0,Math.min(ink.threshold,innerHeight/Math.max(1,root.offsetHeight)*ink.threshold)]})
    const size=new ResizeObserver(resize)
    size.observe(base)
    resize()
    activate()
    observer.observe(root)
    base.addEventListener('pointerenter',pointer)
    base.addEventListener('pointermove',pointer)
    base.addEventListener('pointerleave',leave)
    // Only rebuild the logo layer after a lazy image resolves, never per frame.
    for(const img of images)img.addEventListener('load',refresh)
    touch.addEventListener('change',activate)
    reduced.addEventListener('change',activate)
    return ()=>{
      stop()
      size.disconnect()
      observer.disconnect()
      base.removeEventListener('pointerenter',pointer)
      base.removeEventListener('pointermove',pointer)
      base.removeEventListener('pointerleave',leave)
      for(const img of images)img.removeEventListener('load',refresh)
      touch.removeEventListener('change',activate)
      reduced.removeEventListener('change',activate)
      base.classList.remove('animating')
      ctx.clearRect(0,0,output.width,output.height)
    }
  },[section,grid,canvas,clients,complete])
}
