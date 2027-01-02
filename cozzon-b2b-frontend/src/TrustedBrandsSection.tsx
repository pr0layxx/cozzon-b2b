import { useRef, type CSSProperties, type RefObject } from 'react'
import { ArrowUpRight } from 'lucide-react'
import { media } from './data'
import { ink, useInkReveal } from './useInkReveal'
import './brands.css'

export type Client = { id: string; name: string; logo: string; website?: string }

type NetworkProps = {
  clients: Client[]
  onUnavailable: (id: string) => void
  completed: RefObject<boolean>
}

function BrandLogo({ client, onUnavailable }: { client: Client; onUnavailable: NetworkProps['onUnavailable'] }) {
  const logo = (
    <img
      alt={client.name}
      loading="lazy"
      src={media(client.logo) + '?format=png'}
      onError={() => onUnavailable(client.id)}
    />
  )
  if (!client.website) return <div>{logo}</div>
  return (
    <a href={client.website} target="_blank" rel="noopener noreferrer">
      {logo}
      <ArrowUpRight size={15} aria-hidden="true" />
    </a>
  )
}

export function TrustedBrandsSection({ clients, onUnavailable, completed }: NetworkProps) {
  const section = useRef<HTMLElement>(null)
  const grid = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  useInkReveal(section, grid, canvas, completed, clients)
  return (
    <section className="clientNetwork" id="work" ref={section} aria-labelledby="client-title">
      <div className="wrap">
        <div className="networkTitle">
          <p>Our client network</p>
          <h2 id="client-title">Trusted by Brands &amp; Organisations.</h2>
        </div>
        <div className="brandCanvas">
          <div className="clientGrid" ref={grid}
            style={{'--desktop':ink.columns.desktop, '--tablet':ink.columns.tablet, '--mobile':ink.columns.mobile} as CSSProperties}>
            {clients.map(client => (
              <BrandLogo key={client.id} client={client} onUnavailable={onUnavailable} />
            ))}
          </div>
          <canvas ref={canvas} aria-hidden="true" />
        </div>
      </div>
    </section>
  )
}
