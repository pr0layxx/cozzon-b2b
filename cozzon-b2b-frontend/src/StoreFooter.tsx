import { useEffect, useState, type ReactNode } from 'react'
import { ArrowRight, ArrowUp, ArrowUpRight, ChevronRight, Globe, Mail, Phone, Plus, Share2 } from 'lucide-react'
import { SiFacebook, SiInstagram, SiPinterest, SiYoutube, SiWhatsapp, SiX, SiThreads } from 'react-icons/si'
import { profileUrl, platformFor } from "../../cozzon-theme/social"
import { FaLinkedinIn, FaStore } from 'react-icons/fa6'
import type { Row } from './data'
import './footer.css'

const titles = {
  '/gallery': 'Gallery',
  '/faq': 'Frequently asked questions',
  '/about-us': 'About us',
  '/terms-and-conditions': 'Terms & Conditions',
  '/terms-of-service': 'Terms of Service',
}

type Page = keyof typeof titles
const currentPage = () => {
  const path = window.location.pathname.replace(/\/$/, '')
  return Object.hasOwn(titles, path) ? path as Page : null
}

export function useStorePages(brand: string, close: () => void) {
  const [page, setPage] = useState(currentPage)
  useEffect(() => {
    document.title = brand + ' | ' + (page ? titles[page] : 'Bulk apparel')
  }, [brand, page])
  useEffect(() => {
    const back = () => {
      close()
      setPage(currentPage())
    }
    window.addEventListener('popstate', back)
    return () => window.removeEventListener('popstate', back)
  }, [close])
  function home() {
    close()
    if (page) {
      history.pushState(null, '', '/')
      setPage(null)
    }
  }
  return { page, home }
}

const icons = {
  Instagram: SiInstagram,
  IndiaMART: FaStore,
  WhatsApp: SiWhatsapp,
  Facebook: SiFacebook,
  LinkedIn: FaLinkedinIn,
  YouTube: SiYoutube,
  Pinterest: SiPinterest,
}
const otherNetworks = { 'threads.net': SiThreads, 'threads.com': SiThreads, 'twitter.com': SiX, 'x.com': SiX }

function SocialLinks({ config, callback, email }: Props) {
  const [feedback, setFeedback] = useState('')
  const profiles = Object.entries(config.socialLinks || {}).flatMap(([name, value]) => {
    const url = profileUrl(value)
    if (!url || !name.trim()) return []
    const host = url.hostname
    const platform = platformFor(host)
    const Icon = platform ? icons[platform.name as keyof typeof icons] :
      Object.entries(otherNetworks).find(([site]) => host === site || host.endsWith('.' + site))?.[1]
    return [{ name, url: url.href, Icon: Icon || Globe, platform: platform?.name }]
  })
  async function share() {
    const url = location.origin + '/'
    try {
      if (navigator.share) await navigator.share({ title: config.brand, url })
      else {
        await navigator.clipboard.writeText(url)
        setFeedback('Store link copied')
      }
    } catch (err) {
      if ((err as Error).name !== 'AbortError') setFeedback(url)
    }
  }
  return (
    <>
      <div className="socialRow" role="group" aria-label={profiles.length ? "Social profiles" : "Contact and share"}>
        {profiles.map(({name,url,Icon,platform}) => (
          <a key={name} aria-label={platform || name} title={platform || name} href={url} target="_blank" rel="noopener noreferrer">
            <Icon aria-hidden="true" />
            {Icon === FaStore && <span>IndiaMART</span>}
            {Icon === Globe && <span>{name}</span>}
          </a>
        ))}
        <button onClick={callback} aria-label="Request a call" title="Request a call"><Phone /></button>
        {!profiles.length && <>
          {email && <a href={'mailto:' + email} aria-label="Email us"><Mail /></a>}
          <button onClick={share} aria-label="Share store" title="Share store"><Share2 /></button>
        </>}
      </div>
      {feedback && <small role="status">{feedback}</small>}
    </>
  )
}

type Props = {
  config: Row
  callback: () => void
  email: string
  browse: () => void
  samples: () => void
  quote: () => void
  contact: () => void
  orders: () => void
}

export function StoreFooter({logo, ...props}: Props & {logo: ReactNode}) {
  const {config, browse, samples, quote, contact, orders} = props
  return (
    <footer className="siteFoot" aria-label="Store links">
      <div className="wrap">
        <div className="footGrid">
          <div className="footIdentity">
            <a className="footBrand" href="/" aria-label={config.brand + ' home'}>{logo}</a>
            <p>Bulk apparel and custom printing for brands, teams and events.</p>
            <SocialLinks {...props} />
          </div>
          <div className="footLinks">
            <h3>Quick access</h3>
            <a href="/about-us">About us</a>
            <button onClick={contact}>Contact us</button>
            <button onClick={orders}>My orders</button>
          </div>
          <div className="footLinks">
            <h3>Help &amp; policies</h3>
            <a href="/faq">FAQ</a>
            <a href="/terms-and-conditions">Terms &amp; Conditions</a>
            <a href="/terms-of-service">Terms of Service</a>
          </div>
          <div className="footLinks">
            <h3>Products</h3>
            <button onClick={browse}>All products</button>
            <button onClick={samples}>Order a sample</button>
            <button onClick={quote}>Get a custom quote <ArrowUpRight size={15} /></button>
          </div>
        </div>
        <div className="businessIdentity">
          <div>
            <strong>{config.registeredName || config.brand}</strong>
            {config.gstin && <span>GSTIN {config.gstin}</span>}
            {config.companyAddress && <address>{config.companyAddress}</address>}
          </div>
          <button onClick={props.callback}>Request a call <ArrowUpRight size={17}/></button>
        </div>
        <div className="footBottom">
          <span>© {new Date().getFullYear()} {config.brand}</span>
          <button onClick={() => window.scrollTo(0,0)}>Back to top <ArrowUp size={15} /></button>
        </div>
      </div>
    </footer>
  )
}

export function StorePage({page, actions}: {page: Page; actions: Props}) {
  const {config, browse, samples, quote, orders, contact} = actions
  const [query, search] = useState('')
  const answers: [string, string, string, () => void][] = [
    ['How many pieces do I need to order?', 'Each product has its own minimum. Open the product and choose a colour to see the minimum and the available quantity discounts.', 'Check product minimums', browse],
    ['Can I mix colours and sizes?', 'Yes. Split the quantity across sizes to keep the volume discount for one colour. Mixing colours can change the price. The product total updates as you enter quantities.', 'Choose a garment', browse],
    ['Can I buy a sample first?', 'Yes. The sample section shows which garments are available and the price for one piece. Pick the colour and size there to check the fit before a larger order.', 'Order a sample', samples],
    ['How do I get a custom print quote?', 'Upload your artwork and choose the garment, print type and quantities. You can use one design on several garments or add another design. Leave your name and phone number so our team can confirm the details.', 'Get a custom quote', quote],
    ['Where can I see my payments and order status?', 'Sign in to My orders to check your order status, payments and balance. For orders arranged by phone, give the team your account email so they can link your order.', 'My orders', orders],
    ['How can I change or cancel an order?', config.cancellationPolicy || 'Contact us with your order number and the change you need. Our team will check the current production stage and confirm what is possible.', 'Contact us', contact],
    ['What if items arrive damaged, missing or misprinted?',config.issuePolicy || config.returnPolicy || 'Send us your order number, affected quantities and photos of the items and package. Our team will review the issue and confirm the next steps.', 'Contact us', contact],
    ['How do I request a return?', config.returnPolicy || 'Have your order number, the affected sizes and quantities, and photos of the issue ready. Contact the team for return instructions.', 'Contact us', contact],
  ]
  const matches = answers.filter(([q,a]) => (q+' '+a).toLowerCase().includes(query.trim().toLowerCase()))
  const sales = page === '/terms-and-conditions'
  const sections = sales ? [
    ['Quantities and pricing', 'Check the minimum, size breakdown and colour mix on the product page. The final amount depends on the quantities you select. Review the item prices, shipping and taxes at checkout before you pay.'],
    ['Custom print approval', 'A custom print request starts a conversation with our team. Confirm the artwork, print method, colours, sizes, quantities, price and delivery details with us before approving production.'],
    ['Payment and delivery', 'For online purchases, use the payment options at checkout. For a phone order, agree the amount and payment schedule with our team. Check My orders for payments recorded against your account and any balance due.'],
    ['Cancellations', config.cancellationPolicy || 'Contact us with your order number to request a cancellation. We will check the order status and confirm the options available to you.'],
    ['Returns', config.returnPolicy || 'Contact us with your order number and details of the issue so we can review your request and confirm the next steps.'],
  ] : [
    ['Using the storefront', 'Use the catalogue, sample orders and custom printing service for your own purchases or on behalf of an organisation you represent. Give us accurate contact details so we can follow up on your requests.'],
    ['Your account', 'Keep your sign-in details private. If you see an order or account change you do not recognise, contact our team with your account email.'],
    ['Artwork and permissions', 'Upload designs you own or have permission to reproduce. By sending artwork, you authorise ' + config.brand + ' to review it, prepare your quote and produce the items you approve.'],
    ['Website content', 'Ask permission before using our photographs, customer logos or reviews in your own marketing. Links to social profiles open on platforms that have their own terms.'],
    ['Purchases', 'Our Terms & Conditions cover quantities, custom print approvals, payment, delivery, cancellations and returns.'],
  ]
  return (
    <article className="wrap storePage">
      <a href="/" className="pageHome">Home <ChevronRight size={15} /></a>
      <h1>{titles[page]}</h1>
      {page === '/about-us' ? (
        <div className="aboutStory">
          <div>
            <p>{config.companyInformation?.trim() || config.brand + ' supplies blank and custom-printed apparel for businesses, teams and events.'}</p>
            <h2>From a sample to a full run</h2>
            <p>Start with one sample to check the weight, cut and stitching. When you’re ready to order in bulk, split your quantities by size and colour to see your price.</p>
            <p>For a custom print, send us your artwork and quantities. Our design and production team will call you to confirm the print and garment details.</p>
            <div className="buttons">
              <button className="primary" onClick={samples}>Order a sample</button>
              <button className="outline" onClick={quote}>Get a custom quote</button>
            </div>
          </div>
          <img src="/images/folded.webp" alt="Folded garments and fabric swatches" />
        </div>
      ) : page === '/faq' ? (
        <div className="buyerQuestions">
          <input type="search" placeholder="Search by topic, e.g. sizes or returns" aria-label="Search FAQ"
            value={query} onChange={e => search(e.target.value)} />
          {matches.map(([question,answer,label,action]) => (
            <details key={question}>
              <summary>{question} <Plus size={20} /></summary>
              <p>{answer}</p>
              <button onClick={action}>{label} <ArrowRight size={16} /></button>
            </details>
          ))}
          {!matches.length && <p role="status">No matching questions. <button onClick={() => search('')}>Show all questions</button></p>}
        </div>
      ) : (
        <div className="policyLayout">
          <div className="policyIndex">
            {sections.map(([heading],i) => <a href={'#topic-'+i} key={heading}>{heading}</a>)}
          </div>
          <div>
            {sections.map(([heading,body],i) => (
              <section id={'topic-'+i} key={heading}>
                <h2>{heading}</h2>
                <p>{body}</p>
              </section>
            ))}
            <a className="pageHome" href={sales ? '/terms-of-service' : '/terms-and-conditions'}>
              {sales ? titles['/terms-of-service'] : titles['/terms-and-conditions']} <ArrowRight size={17} />
            </a>
          </div>
        </div>
      )}
      <div className="pageContact">
        <h2>Still have a question?</h2>
        <button onClick={contact}>Contact us <ArrowUpRight size={19} /></button>
      </div>
    </article>
  )
}
