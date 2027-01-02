import {useEffect, useRef, useState} from 'react'
import {ArrowUpRight, ChevronLeft, ChevronRight, Star} from 'lucide-react'
import {api, type Row} from './data'
import './google-reviews.css'

function Stars({value}:{value:number}) {
  return <span className="grStars" aria-label={value+' out of 5 stars'} role="img">
    {[1,2,3,4,5].map(n=><Star key={n} size={16} fill={n<=Math.round(value)?'currentColor':'none'} aria-hidden />)}
  </span>
}

function ReviewCard({review}:{review:Row}){
  const [expanded,expand]=useState(false)
  const author=review.authorAttribution
  const copy=review.text?.text || ''
  const long=Array.from(copy).length>215
  return <article>
    <header>
      <div className="grAuthor">{author.photoUri && <img src={author.photoUri} width="32" height="32" loading="lazy" alt="" referrerPolicy="no-referrer"/>}<strong>{author.uri?<a href={author.uri} target="_blank" rel="noopener noreferrer">{author.displayName}</a>:author.displayName}</strong></div>
      <a href={review.googleMapsUri} target="_blank" rel="noopener noreferrer" aria-label={'View review by '+author.displayName+' on Google Maps'}><ArrowUpRight size={19}/></a>
    </header>
    <div className="grRating">
      <Stars value={review.rating}/>
      {review.relativePublishTimeDescription}
      {review.visitDate && <span>Visited {review.visitDate.month}/{review.visitDate.year}</span>}
    </div>
    {copy && <p>{long&&!expanded ? Array.from(copy).slice(0,210).join('')+'…' : copy}</p>}
    {long && <button type="button" aria-expanded={expanded} onClick={()=>expand(!expanded)}>{expanded?'Show less':'Read more'}</button>}
  </article>
}

export function GoogleReviews({onReady}:{onReady:(ready:boolean)=>void}){
  const section=useRef<HTMLElement>(null)
  const list=useRef<HTMLDivElement>(null)
  const [place,setPlace]=useState<Row|null>()
  useEffect(()=>{
    onReady(Boolean(place?.reviews.length))
    return ()=>onReady(false)
  },[place,onReady])
  const [edges,setEdges]=useState({first:true,last:true})
  useEffect(()=>{
    let active=true
    function load(){
      api('/google-reviews').then(data=>{if(active)setPlace(data)}).catch(()=>{if(active)setPlace(null)})
    }
    if(!('IntersectionObserver' in window)){load();return ()=>{active=false}}
    const observer=new IntersectionObserver(entries=>{
      if(entries.some(entry=>entry.isIntersecting)){observer.disconnect();load()}
    },{rootMargin:'350px'})
    observer.observe(section.current!)
    return ()=>{active=false;observer.disconnect()}
  },[])
  useEffect(()=>{
    const el=list.current
    if(!el)return
    const sync=()=>setEdges({first:el.scrollLeft<2,last:el.scrollLeft+el.clientWidth>=el.scrollWidth-2})
    const resize=new ResizeObserver(sync)
    resize.observe(el)
    el.addEventListener('scroll',sync)
    return ()=>{resize.disconnect();el.removeEventListener('scroll',sync)}
  },[place])
  function move(direction:number){
    const el=list.current
    if(el?.firstElementChild)el.scrollBy({left:direction*(el.firstElementChild.clientWidth+17),behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})
  }
  if(place===null || (place && !place.reviews.length))return null
  return <section ref={section} className="wrap googleReviews" id="google-reviews" aria-label="Google reviews">
    {place && <>
      <div className="grHeading">
        <div>
          <h2>Google reviews</h2>
          <div className="grRating">
            <strong>{place.displayName.text}</strong>
            {place.rating && <><b>{place.rating.toFixed(1)}</b><Stars value={place.rating}/></>}
            {place.userRatingCount.toLocaleString('en-IN')} {place.userRatingCount===1?'rating':'ratings'}
          </div>
        </div>
        <div className="grActions">
          <a href={'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(place.displayName.text)+'&query_place_id='+encodeURIComponent(place.id)} target="_blank" rel="noopener noreferrer">View all on Google Maps <ArrowUpRight size={17}/></a>
          {!(edges.first&&edges.last) && <>
            <button type="button" aria-label="Previous review" disabled={edges.first} onClick={()=>move(-1)}><ChevronLeft size={18}/></button>
            <button type="button" aria-label="Next review" disabled={edges.last} onClick={()=>move(1)}><ChevronRight size={18}/></button>
          </>}
        </div>
      </div>
      <div className="grList" ref={list}>
        {place.reviews.map((review:Row)=><ReviewCard key={review.googleMapsUri} review={review}/>)}
      </div>
      <footer>
        <strong>Google Maps</strong>
        {place.attributions.map((item:Row,i:number)=>item.providerUri?<a key={i} href={item.providerUri}>{item.provider}</a>:<span key={i}>{item.provider}</span>)}
        <span>Sorted by relevance. Google checks for fake content but does not verify individual reviews.</span>
      </footer>
    </>}
  </section>
}
