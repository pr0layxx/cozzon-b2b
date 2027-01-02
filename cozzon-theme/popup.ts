import './popup.css'

// Keep the original trigger, since the close button becomes focused inside a form.
let trigger: {x:number; y:number; element: Element; time:number} | undefined
function remember(event: MouseEvent | KeyboardEvent) {
  const target = event.target
  if (!(target instanceof Element)) return
  const element = target.closest('button, a, input, select, summary, [role="button"], [tabindex]') || target
  // Keep the same origin while arrow keys and touch move between options.
  if (element instanceof HTMLSelectElement && CSS.supports('selector(:open)') && element.matches(':open')) return
  const rect = element.getBoundingClientRect()
  const pointer = event instanceof MouseEvent && (event.type === 'pointerdown' || event.detail > 0)
  const x = pointer ? event.clientX : rect.left + rect.width / 2
  const y = pointer ? event.clientY : rect.top + rect.height / 2
  trigger = {x, y, element, time: performance.now()}
  if (element instanceof HTMLSelectElement) {
    const fromBottom = innerHeight - rect.bottom < Math.min(300,element.options.length * 38 + 12) && rect.top > innerHeight - rect.bottom
    element.style.setProperty('--picker-origin', (x-rect.left)+'px '+(fromBottom?'bottom':'top'))
  }
}
document.addEventListener('pointerdown', remember, true)
document.addEventListener('click', remember, true)
document.addEventListener('keydown', event => {
  if (['Enter',' ','ArrowUp','ArrowDown','Tab'].includes(event.key)) remember(event)
}, true)

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches
const origins = new WeakMap<HTMLElement,{x:number;y:number}>()
const animations = new WeakMap<HTMLElement,Animation>()

export function reveal(box: HTMLElement, dropdown=false) {
  const recent = trigger && performance.now()-trigger.time < 1500 ? trigger : undefined
  if (box.classList.contains('drop') && recent && recent.element.isConnected) {
    const parent = box.offsetParent?.getBoundingClientRect()
    if (parent) {
      const left = recent.element.getBoundingClientRect().left-parent.left
      box.style.left=Math.max(0,Math.min(left,parent.width-box.offsetWidth))+'px'
    }
  }
  const rect=box.getBoundingClientRect()
  origins.set(box,recent ? {x:recent.x,y:recent.y} : {x:rect.left+rect.width/2,y:dropdown?rect.top:rect.top+rect.height/2})
  if (reduced()) return
  const animation=box.animate(frames(box,dropdown),{duration:230,easing:'cubic-bezier(.2,.78,.24,1)'})
  animations.set(box,animation)
  return ()=>animation.cancel()
}

function frames(box:HTMLElement,dropdown:boolean) {
  const rect=box.getBoundingClientRect()
  const origin=origins.get(box)!
  const x=origin.x-rect.left-rect.width/2
  const y=origin.y-rect.top-rect.height/2
  const start=dropdown?'scale(.22,.04)':'scale(.1)'
  return [
    {opacity:0,transform:'translate('+x+'px,'+y+'px) '+start},
    {opacity:1,transform:'translate(0,0) scale(1)'}
  ]
}

// Hold the mounted surface until exit finishes, including Escape and outside clicks.
export function dismiss(box:HTMLElement|null,done:()=>void,dropdown=false) {
  if(!box || !origins.has(box) || reduced()) { done(); return }
  if(box.dataset.leaving) return
  box.dataset.leaving='true'
  const opening=animations.get(box)
  if(opening?.playState==='running') {
    opening.reverse()
    opening.onfinish=done
    return
  }
  const animation=box.animate(frames(box,dropdown).reverse(),{
    duration:165,easing:'cubic-bezier(.55,0,.85,.45)',fill:'forwards'
  })
  animation.onfinish=done
}
