import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from 'react'
import { ArrowUpRight, Play, RefreshCw } from 'lucide-react'
import { galleryConfig as config } from './config'
import { fetchGallery, type GalleryItem } from './service'
import { GalleryShine } from './GalleryShine'
import { MediaViewer } from './MediaViewer'
import './gallery.css'

const mobile = matchMedia('(max-width: 767px)')
const tablet = matchMedia('(max-width: 1023px)')
function subscribe(update: () => void) {
  mobile.addEventListener('change',update)
  tablet.addEventListener('change',update)
  return () => {
    mobile.removeEventListener('change',update)
    tablet.removeEventListener('change',update)
  }
}
const size = () => mobile.matches ? 'mobile' : tablet.matches ? 'tablet' : 'desktop'

function Thumbnail({ item, open }: { item: GalleryItem; open: () => void }) {
  const [failed, setFailed] = useState(false)
  const video = item.type === 'video'
  return (
    <button type="button" className="galleryTile" aria-haspopup="dialog" onClick={open}
      aria-label={(video ? 'Play video: ' : 'View image: ') + item.altText}>
      {!failed ? <img loading="lazy" decoding="async" alt={item.altText}
        src={item.thumbnailUrl} srcSet={item.srcSet}
        sizes="(min-width: 1220px) 272px, (min-width: 1024px) 23vw, (min-width: 768px) 31vw, 46vw"
        style={{objectPosition: item.focalPointX + '% ' + item.focalPointY + '%'}}
        onError={()=>setFailed(true)} />
        : <span className="tileUnavailable" role="img" aria-label="Preview unavailable" />}
      {video && (!item.posterIncludesPlay || failed) && <Play className="tilePlay" aria-hidden="true" fill="currentColor" />}
    </button>
  )
}

export function Gallery({ full = false }: {full?: boolean}) {
  const viewport = useSyncExternalStore(subscribe,size)
  const grid = config.grid[viewport]
  const [items, setItems] = useState<GalleryItem[]>([])
  const [hasMore, more] = useState(false)
  const [loading, busy] = useState(true)
  const [error, failed] = useState(false)
  const [attempt, retry] = useState(0)
  const [viewer, select] = useState<{items: GalleryItem[]; index:number} | null>(null)
  const page = useRef(1)
  const limit = full ? config.pageSize : Math.max(...Object.values(config.grid).map(value=>value.limit))

  useEffect(()=>{
    let current = true
    busy(true)
    failed(false)
    fetchGallery(page.current,limit,!full).then(batch=>{
      if (!current) return
      const fetchedPage = page.current
      setItems(previous => {
        const combined = fetchedPage === 1 ? batch.items : previous.concat(batch.items)
        const seen = new Set<string>()
        return combined.filter(item => {
          if (seen.has(item.id)) return false
          seen.add(item.id)
          return true
        })
      })
      more(batch.hasMore)
    }).catch(()=>{ if (current) failed(true) }).finally(()=>{ if(current) busy(false) })
    return () => { current=false }
  },[full,limit,attempt])

  const visible = full ? items : items.slice(0,grid.limit)
  if (!full && !visible.length) return null
  const shine = config.shine
  const timing = viewport === 'mobile' ? shine.mobile : shine.desktop
  const style = {
    '--gallery-columns':grid.columns, '--gallery-gap':grid.gap + 'px', '--gallery-ratio':grid.ratio,
    '--hover-scale':config.hover.enabled ? config.hover.scale : 1,
    '--hover-time':config.hover.duration+'ms',
    '--shine-intensity':timing.intensity, '--shine-duration':timing.duration+'ms',
    '--shine-delay':timing.delay+'ms', '--shine-idle':timing.idle-timing.delay,
    '--shine-angle':shine.gradientAngle+'deg', '--shine-half':shine.widthPercent/2/1.3+'%',
  } as CSSProperties
  return (
    <section id="gallery" aria-labelledby="gallery-heading" className={'workshopGallery' + (full?' galleryPage':'')}>
      <div className="wrap" style={style}>
        <div className="galleryHeading">
          <h2 id="gallery-heading">Our work, unfiltered.</h2>
          <p>Real production. Real orders. Real people.</p>
        </div>
        {visible.length > 0 && <div className="galleryGrid">
          {visible.map((item,index)=><Thumbnail key={item.id} item={item}
            open={()=>select({ items:visible,index })} />)}
          {shine.enabled && (!full || !shine.homepageOnly) && <GalleryShine paused={!!viewer} />}
        </div>}
        {!full && (hasMore || items.length>grid.limit) &&
          <a className="galleryMore" href={'/gallery'+(import.meta.env.DEV?location.search:'')}>View All <ArrowUpRight aria-hidden="true" /></a>}
        {full && loading && <div role="status" aria-label="Loading gallery" className="galleryLoading" />}
        {full && error && <button className="galleryMore" onClick={()=>retry(n=>n+1)}>Try again <RefreshCw /></button>}
        {full && !loading && !error && !hasMore && !items.length && <p>There’s no media to show yet.</p>}
        {full && !loading && !error && hasMore && <button className="galleryMore" onClick={()=>{
          page.current++
          busy(true)
          retry(n=>n+1)
        }}>Load more</button>}
        {viewer && <MediaViewer initial={viewer.index} items={viewer.items} close={()=>select(null)} />}
      </div>
    </section>
  )
}
