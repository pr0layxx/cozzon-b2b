import { StrictMode, useEffect, useState, useRef, useCallback, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import {
  ArrowUpRight,
  ArrowRight,
  ArrowLeft,
  ChevronDown,
  UserRound,
  Search,
  ShoppingBag,
  PhoneCall,
  Phone,
  Heart,
  Menu,
  X,
  Truck,
  Layers,
  Shirt,
  Headset,
  SlidersHorizontal,
  ChevronRight,
  RefreshCw,
  ClipboardList,
  Minus,
  Plus,
  Check,
} from 'lucide-react'
import {
  api,
  active,
  restore,
  signOut,
  media,
  photo,
  samples,
  palette,
  colours,
  read,
  write,
  loadProducts,
  type Row,
  type Entry,
} from './data'
import { currency, cheapest, range, size, colour, quote } from './pricing'
import { Account, OrderHistory, Checkout, SignIn } from './workflows'

import '@fontsource-variable/inter/index.css'
import '@fontsource-variable/manrope/index.css'
import '../../cozzon-theme/theme.css'
import '../../cozzon-theme/browser'
import './style.css'
import { PrintQuote } from './PrintQuote'

const types = ['T-shirts', 'Polo shirts', 'Hoodies', 'Sweatshirts']
const topic = (p: Row) =>
  /polo/i.test(p.name) ? 1 : /hood/i.test(p.name) ? 2 : /sweat/i.test(p.name) ? 3 : 0
const stock = (p: Row) => p.madeToOrder || p.variants.some((v: Row) => v.available >= v.moq)
const fallback = {
  brand: 'CozzoN',
  headline: 'Bulk apparel.',
  headlineAccent: 'Your brand.',
  heroText: 'Premium blank and custom apparel for businesses, teams and events.',
  secondHeadline: 'Custom orders.',
  secondAccent: 'Made for you.',
  secondCopy: 'Choose your garments, then call us to plan your prints, sizes and delivery.',
  catalogueTitle: 'Shop by category',
  storeNotice: 'Wholesale apparel for businesses across India',
  registrationEnabled: true,
}
const brandImage = (s: Row) =>
  s.logoMediaId ? (
    <img src={media(s.logoMediaId)} alt={s.brand} />
  ) : s.brand === 'CozzoN' ? (
    <img src="/images/logo.png" alt={s.brand} />
  ) : (
    <>
      <img src="/images/icon.png" alt="" />
      {s.brand}
    </>
  )
function Modal({
  title,
  close,
  children,
  wide,
  print,
}: {
  title: string
  close: () => void
  children: ReactNode
  print?: boolean
  wide?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const box = ref.current!
    box.showModal()
    document.body.style.overflow = 'hidden'
    return () => {
      box.close()
      document.body.style.overflow = ''
    }
  }, [])
  return (
    <dialog
      ref={ref}
      aria-label={title}
      className={print ? 'printDialog' : wide ? 'wide' : ''}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <div className="inside">
        <div className="modalhead">
          <h2>{title}</h2>
          <button aria-label="Close" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}
function fabricWeight(attributes?: Row) {
  const raw = attributes?.gsm ?? attributes?.GSM ?? attributes?.Gsm
  if (typeof raw !== 'string' && typeof raw !== 'number') return ''
  const value = String(raw)
    .replace(/\s*gsm$/i, '')
    .trim()
  return value && Number(value) !== 0 ? 'GSM: ' + value : ''
}
function dialNumber(phone?: string) {
  const number = String(phone || '').replace(/[^0-9+]/g, '')
  return /^\+?\d{7,15}$/.test(number) ? number : ''
}
function OrderCall({ phone, open, label = 'Call us', icon: CallIcon = PhoneCall, className = 'outline orderCall' }: any) {
  const number = dialNumber(phone)
  const content = (
    <>
      <CallIcon aria-hidden="true" />
      {label}
    </>
  )
  return number ? (
    <a className={className} href={'tel:' + number} title={phone}>
      {content}
    </a>
  ) : (
    <button className={className} onClick={() => open('phone')}>
      {content}
    </button>
  )
}
function Product({ p, initial, buy, call, prices, liked, toggleSaved }: any) {
  const [counts, set] = useState<Record<string, number>>(initial || {}),
    [chosen, choose] = useState(colours(p)[0] || 'Standard'),
    [image, setImage] = useState(0)
  const calc = quote(p, counts)
  const tier = range(p, calc.total)
  const show = prices && Boolean(p.slabs?.length)
  const selected = p.variants.filter((v: Row) => colour(v) === chosen)
  const pics = p.media?.length ? p.media.map(media) : [photo(p)]
  const rule = p.attributes || {}
  const minimumFor = (v: Row) => {
    const floor = Math.max(p.moq, v.moq, Number(rule.minPerColour || 0))
    return p.moq + Math.ceil((floor - p.moq) / (p.increment || 1)) * (p.increment || 1)
  }
  const update = (id: string, n: number) =>
    set((x) => ({ ...x, [id]: Math.min(100000, Math.max(0, Math.floor(n) || 0)) }))
  return (
    <div className="details">
      <section>
        <img className="heroProduct" src={pics[image]} alt={p.name} />
        {pics.length > 1 && (
          <div className="thumbs">
            {pics.map((u: string, i: number) => (
              <button key={u} className={i === image ? 'selected' : ''} onClick={() => setImage(i)}>
                <img src={u} alt={'View ' + (i + 1)} />
              </button>
            ))}
          </div>
        )}
        <p>{p.description}</p>
        {fabricWeight(rule) && <strong>{fabricWeight(rule)}</strong>}
        <p>
          {Object.entries(rule)
            .filter(
              ([k]) =>
                k.trim().toLowerCase() !== 'gsm' &&
                !['samplePrice', 'mixedExtra', 'minPerColour'].includes(k),
            )
            .map(([k, x]) => k + ': ' + String(x))
            .join(' · ')}
        </p>
      </section>
      <section>
        <strong>Minimum order (MOQ): {p.moq} pieces</strong>
        {rule.minPerColour > 0 && <span> · {rule.minPerColour} per colour</span>}
        <p>
          Mix sizes freely within one colour.
          {p.aggregation !== 'PRODUCT' &&
            ' Pricing and minimums are grouped by ' + p.aggregation.toLowerCase() + '.'}
        </p>
        {show ? (
          <div className="tiers">
            <div>
              <b>Pieces</b>
              <b>One colour</b>
              <b>Mixed</b>
            </div>
            {p.slabs.map((s: Row) => (
              <div
                key={s.minimum}
                className={tier === s && p.aggregation === 'PRODUCT' ? 'current' : ''}
              >
                <span>
                  {s.minimum}
                  {s.maximum ? '–' + s.maximum : '+'}
                </span>
                <span>{currency(s.unitPrice)}</span>
                <span>{currency(s.unitPrice + Number(rule.mixedExtra || 0))}</span>
              </div>
            ))}
          </div>
        ) : (
          <p>Call us to place this order.</p>
        )}
        <h3>
          Colour <small>{chosen}</small>
        </h3>
        <div className="options">
          {colours(p).map((c) => (
            <button key={c} aria-pressed={c === chosen} onClick={() => choose(c)}>
              <i style={{ background: palette[c.toLowerCase()] }} />
              {c}
            </button>
          ))}
        </div>
        <h3>Quantities by size</h3>
        {calc.total === 0 && (
          <p className="fine">
            Choose Use the minimum for a single size, or split the quantity across sizes.
          </p>
        )}
        {selected.map((v: Row) => (
          <div className="qty" key={v.id}>
            <b>{size(v)}</b>
            <small>
              {calc.total === 0 &&
                (p.madeToOrder || v.available >= minimumFor(v)) &&
                minimumFor(v) <= (p.maxQty ?? 100000) && (
                  <button
                    type="button"
                    className="link minChoice"
                    aria-label={'Use MOQ for ' + chosen + ' ' + size(v)}
                    onClick={() => update(v.id, minimumFor(v))}
                  >
                    Use MOQ
                  </button>
                )}
              {p.madeToOrder ? 'Made to order' : v.available + ' available'}
              {v.moq > 1 ? ' · Min ' + v.moq : ''}
            </small>
            <div>
              <button
                aria-label={'Reduce ' + size(v)}
                onClick={() => update(v.id, (counts[v.id] || 0) - 1)}
              >
                <Minus />
              </button>
              <input
                type="number"
                min={0}
                aria-label={chosen + ' ' + size(v)}
                value={counts[v.id] || ''}
                placeholder="0"
                onChange={(e) => update(v.id, +e.target.value)}
              />
              <button
                aria-label={'Increase ' + size(v)}
                onClick={() => update(v.id, (counts[v.id] || 0) + 1)}
              >
                <Plus />
              </button>
            </div>
          </div>
        ))}
        {calc.lines.length > 0 && (
          <div className="chips">
            {calc.lines.map((l) => (
              <button key={l.variantId} onClick={() => update(l.variantId, 0)}>
                {colour(l.variant)} {size(l.variant)} × {l.quantity} <X size={13} />
              </button>
            ))}
          </div>
        )}
        <div className="sum">
          <b>{calc.total} pieces</b>
          <strong>{show ? currency(calc.subtotal) : 'Call us'}</strong>
        </div>
        <small>
          {calc.issue ||
            calc.info ||
            (calc.extra ? 'Mixed-colour rate applied' : 'Single-colour rate applied')}
          {p.leadDays ? ' · Dispatch in approx. ' + p.leadDays + ' days' : ''}
        </small>
        {show && (
          <p className="fine">
            Estimated merchandise price. Checkout confirms stock, discounts, tax and delivery.
          </p>
        )}
        <div className="buttons purchase">
          {show && (
            <button
              className="primary"
              disabled={p.preview || !!calc.issue}
              title={p.preview ? 'Online ordering unavailable' : calc.issue || 'Continue to checkout'}
              onClick={() => buy(counts)}
            >
              Buy now <ArrowRight />
            </button>
          )}
          {call}
        </div>
        <p className="fine">
          For phone orders, give us your account email and pay our team directly. We’ll add the order and
          your payment to My orders.
        </p>
      </section>
    </div>
  )
}
function SamplePicker({ item, buy, call }: any) {
  const choices = item.variants.filter((v: Row) => item.madeToOrder || v.available > 0)
  const [id, choose] = useState(choices[0]?.id || '')
  return (
    <div className="samplePicker">
      <img src={photo(item)} alt={item.name} />
      <h3>{item.name}</h3>
      <p>One blank piece · {currency(item.attributes.samplePrice)}</p>
      <label>
        Colour and size
        <select value={id} onChange={(e) => choose(e.target.value)} required>
          {choices.map((v: Row) => (
            <option key={v.id} value={v.id}>
              {colour(v)} / {size(v)}
            </option>
          ))}
        </select>
      </label>
      <div className="buttons purchase">
        <button
          className="primary"
          disabled={item.preview || !id}
          onClick={() => buy([{ p: item, counts: { [id]: 1 } }], true)}
        >
          Buy sample <ArrowRight />
        </button>
        {call}
      </div>
    </div>
  )
}
function clientLink(value: unknown) {
  if (typeof value !== 'string') return
  try {
    const u = new URL(value)
    if (['https:', 'http:'].includes(u.protocol)) return u.href
  } catch {
    return
  }
}
const initialSession = restore().catch(() => {})

function Shop() {
  const [config, setConfig] = useState<Row>(fallback),
    [list, products] = useState<Row[]>([]),
    [cats, categories] = useState<Row[]>([]),
    [loaded, resolve] = useState(false),
    [online, status] = useState(false)
  const [portfolio, work] = useState<Row[]>([]),
    [reviews, feedback] = useState<Row[]>([])
  const [slide, change] = useState(0),
    [panel, setPanel] = useState(''),
    [menu, toggle] = useState(false),
    [search, searchFor] = useState(''),
    [sort, sortBy] = useState('Featured'),
    [filter, select] = useState('All'),
    [p, selectProduct] = useState<Row>(),
    [bag, setBag] = useState<Entry[]>(() => read('bag')),
    [saved, save] = useState<string[]>(() => read('saved')),
    [favorites, only] = useState(false),
    [signed, auth] = useState(false),
    [after, next] = useState('account'),
    [message, alert] = useState('')
  const open = useCallback((view: string) => {
    toggle(false)
    setPanel(view)
  }, [])
  const [direct, quick] = useState<Entry[]>([])
  const [sampleOrder, isSample] = useState(false)
  const beginCheckout = (selection: Entry[], sample = false) => {
    quick(selection)
    isSample(sample)
    account('checkout')
  }
  const close = () => open('')
  const account = async (target = 'account') => {
    await initialSession
    next(target)
    open(active() ? target : 'login')
  }
  function load() {
    Promise.all([api('/settings/public'), loadProducts(), api('/categories?limit=100')])
      .then(([s, ps, cs]) => {
        setConfig({ ...fallback, ...s })
        products(ps)
        categories(cs)
        const current = new Map<string, Row>(ps.map((item: Row) => [item.id, item]))
        setBag((previous) =>
          previous.map((entry) => ({ ...entry, p: current.get(entry.p.id) ?? entry.p })),
        )
        status(true)
        document.title = s.brand + ' | Bulk apparel'
        if (s.faviconMediaId)
          document.querySelector<HTMLLinkElement>('link[rel=icon]')!.href = media(s.faviconMediaId)
      })
      .catch(() => status(false))
      .finally(() => resolve(true))
    api('/content/PORTFOLIO')
      .then(work)
      .catch(() => {})
    api('/content/TESTIMONIAL')
      .then(feedback)
      .catch(() => {})
  }
  useEffect(() => {
    void initialSession.then(() => auth(active()))
    load()
    const end = () => {
      auth(false)
      open('login')
    }
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') toggle(false)
    }
    window.addEventListener('sessionend', end)
    window.addEventListener('keydown', key)
    return () => {
      window.removeEventListener('sessionend', end)
      window.removeEventListener('keydown', key)
    }
  }, [open])
  useEffect(() => write('bag', bag), [bag])
  useEffect(() => write('saved', saved), [saved])
  useEffect(() => {
    if (!message) return
    const t = setTimeout(() => alert(''), 3300)
    return () => clearTimeout(t)
  }, [message])
  const qty = bag.reduce((a, e) => a + quote(e.p, e.counts).total, 0)
  const browse = (key = 'All', liked = false, q = '') => {
    open('')
    select(key)
    only(liked)
    searchFor(q)
    setTimeout(() => document.getElementById('shop')?.scrollIntoView(), 20)
  }
  const view = (item: Row) => {
    selectProduct(item)
    open('product')
  }
  const canOrder =
    online &&
    config.showPrices !== false &&
    bag.every(
      (e) =>
        list.includes(e.p) &&
        e.p.slabs?.length &&
        Object.keys(e.counts).every((id) => !e.counts[id] || e.p.variants.some((v: Row) => v.id === id)),
    )
  const entry = bag.find((e) => e.p.id === p?.id)
  const preview = !list.length && (online ? config.previewWhenEmpty !== false : import.meta.env.DEV)
  const all = preview ? samples : list
  const groups = preview
    ? types.map((name, i) => ({ name, id: 'c' + i }))
    : cats.filter((c) => list.some((p) => p.categoryId === c.id))
  const shown = all.filter(
    (r) =>
      (filter === 'All' || r.categoryId === filter) &&
      (!favorites || saved.includes(r.id)) &&
      [r.name, r.sku, r.description].join(' ').toLowerCase().includes(search.trim().toLowerCase()),
  )
  if (sort === 'Featured') shown.sort((a, b) => Number(b.featured) - Number(a.featured))
  if (sort === 'Lowest price')
    shown.sort((a, b) => (cheapest(a)?.price ?? Infinity) - (cheapest(b)?.price ?? Infinity))
  if (sort === 'Lowest minimum') shown.sort((a, b) => a.moq - b.moq)
  const brand = (
    <button
      className="brand"
      aria-label="Home"
      onClick={() => {
        close()
        window.scrollTo(0, 0)
      }}
    >
      <span className="fullBrand">{brandImage(config)}</span>
      <img className="mobile" src="/images/icon.png" alt="" />
    </button>
  )
  const callButton = <OrderCall className="primary phoneOrder" phone={config.contactPhone} open={open} />
  const orderCall = <OrderCall phone={config.contactPhone} open={open} />
  const jump = (id: string) => {
    toggle(false)
    document.getElementById(id)?.scrollIntoView()
  }
  const menuItems = (
    <>
      <button onClick={() => browse()}>All products</button>
      {groups.map((g) => (
        <button key={g.id} onClick={() => browse(g.id)}>
          {g.name}
        </button>
      ))}
    </>
  )
  const title = slide ? config.secondHeadline : config.headline,
    accent = slide ? config.secondAccent : config.headlineAccent
  const cover = slide ? config.secondPhoto : config.heroPhoto
  const availableSamples = all.filter(
    (item) =>
      Number.isSafeInteger(item.attributes?.samplePrice) &&
      item.attributes.samplePrice > 0 &&
      !!item.variants.some((v: Row) => item.madeToOrder || v.available > 0),
  )
  const custom = () => jump('custom')
  return (
    <>
      {config.storeNotice && (
        <div className="announcement">
          <Truck size={15} />
          {config.storeNotice}
        </div>
      )}
      <header>
        <div className="wrap bar">
          <button className="mobile" aria-label="Menu" aria-expanded={menu} onClick={() => toggle(!menu)}>
            {menu ? <X /> : <Menu />}
          </button>
          {brand}
          <nav>
            <button onClick={() => toggle(!menu)} aria-expanded={menu}>
              Products <ChevronDown size={15} />
            </button>
            <button onClick={() => jump('custom')}>Custom orders</button>
            <button onClick={() => jump('samples')}>Samples</button>

            {config.portfolioVisible !== false && portfolio.length > 0 && (
              <button onClick={() => jump('work')}>Clients</button>
            )}
            {config.testimonialsVisible !== false && reviews.length > 0 && (
              <button onClick={() => jump('reviews')}>Reviews</button>
            )}
          </nav>
          <div className="actions">
            <button aria-label="Search products" onClick={() => open('search')}>
              <Search />
            </button>
            <button className="heart" aria-label="Wishlist" onClick={() => browse('All', true)}>
              <Heart fill={saved.length ? 'currentColor' : 'none'} />
            </button>
            <button className="accountIcon" aria-label="My account" onClick={() => account()}>
              <UserRound />
            </button>
            <button aria-label={'Shopping bag, ' + qty + ' pieces'} onClick={() => open('bag')}>
              <ShoppingBag />
              {qty > 0 && <em>{qty}</em>}
            </button>
            {callButton}
          </div>
        </div>
        {menu && (
          <>
            <button className="shade" aria-label="Dismiss menu" onClick={() => toggle(false)} />
            <div className="drop">
              <button className="mobile" onClick={() => account()}>
                My account <UserRound size={19} />
              </button>
              <button className="mobile" onClick={() => browse('All', true)}>
                Wishlist <Heart size={19} fill={saved.length ? 'currentColor' : 'none'} />
              </button>
              {menuItems}
              <button onClick={() => jump('custom')}>Custom orders</button>
              <button onClick={() => jump('samples')}>Samples</button>

              {config.portfolioVisible !== false && portfolio.length > 0 && (
                <button onClick={() => jump('work')}>Clients</button>
              )}
              {config.testimonialsVisible !== false && reviews.length > 0 && (
                <button onClick={() => jump('reviews')}>Reviews</button>
              )}
              <button onClick={() => account('orders')}>My orders</button>
            </div>
          </>
        )}
      </header>
      <main>
        <section className="hero" aria-label="Featured collections">
          <img
            key={slide}
            src={cover ? media(cover) : slide ? '/images/folded.webp' : '/images/campaign.webp'}
            className="cover"
            alt={
              slide
                ? 'Folded cotton garments and fabric swatches'
                : 'Burgundy and cream oversized T-shirts'
            }
            fetchPriority="high"
          />
          <div className="wrap stage">
            <div className="copy" key={'copy' + slide}>
              <h1>
                {title}
                <br />
                <span>{accent}</span>
              </h1>
              <p>
                {slide
                  ? /quot(?:e|ation)|callback/i.test(config.secondCopy)
                    ? fallback.secondCopy
                    : config.secondCopy
                  : config.heroText}
              </p>
              <div className="buttons">
                <button className="primary" onClick={() => (slide ? custom() : browse())}>
                  {slide ? 'Custom orders' : 'Shop products'} <ArrowRight />
                </button>
                <button className="outline" onClick={() => (slide ? browse() : custom())}>
                  {slide ? 'Shop products' : 'Custom orders'} <ArrowUpRight />
                </button>
              </div>
            </div>
            <div className="slides">
              <button aria-label="Previous banner" onClick={() => change(1 - slide)}>
                <ArrowLeft />
              </button>
              <button aria-label="Next banner" onClick={() => change(1 - slide)}>
                <ArrowRight />
              </button>
            </div>
            <div className="counter">
              <b>0{slide + 1}</b>
              <div>
                <span style={{ left: slide * 50 + '%' }} />
              </div>
              02
            </div>
          </div>
        </section>
        <section id="shop" className="wrap catalogue">
          <div className="sectiontitle">
            <h2>{favorites ? 'Wishlist' : search ? 'Search results' : config.catalogueTitle}</h2>
            {/* <div className="tools">
              <button onClick={() => open('filter')}>
                <SlidersHorizontal /> Filters
              </button>
              <label className="sort">
                {sort}
                <ChevronDown size={16} />
                <select aria-label="Sort by" value={sort} onChange={(e) => sortBy(e.target.value)}>
                  {['Featured', 'Lowest price', 'Lowest minimum'].map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
              </label>
            </div> */}
          </div>
          <div className="tabs">
            <button className={filter === 'All' && !favorites ? 'on' : ''} onClick={() => browse()}>
              All products
            </button>
            {groups.map((g) => (
              <button key={g.id} className={filter === g.id ? 'on' : ''} onClick={() => browse(g.id)}>
                {g.name}
              </button>
            ))}
          </div>
          {search && (
            <button className="clear" onClick={() => searchFor('')}>
              {search} <X size={14} />
            </button>
          )}
          <div className="products">
            {shown.map((r) => {
              const info = cheapest(r),
                gsm = fabricWeight(r.attributes)
              return (
                <article key={r.id}>
                  <button className="product" onClick={() => view(r)}>
                    <div className="picture">
                      <img loading="lazy" src={photo(r)} alt={r.name} />
                    </div>
                    <div className="pname">{r.name}</div>
                    <div className="price">
                      {gsm && <span>{gsm}</span>}
                      {info && config.showPrices !== false ? (
                        <b>{currency(info.price)}/pc</b>
                      ) : (
                        <small>Order by phone</small>
                      )}
                    </div>
                  </button>
                </article>
              )
            })}
          </div>
          {shown.length === 0 && (
            <div className="empty">
              <h3>
                {favorites ? 'Open a product to save it to your wishlist.' : 'No matching products'}
              </h3>
              <button className="outline" onClick={() => browse()}>
                Show all products
              </button>
            </div>
          )}
          {loaded && !preview && !list.length && (
            <p className="notice">
              {online ? 'Contact our team to discuss availability.' : 'Catalogue unavailable.'}{' '}
              <button className="link" onClick={load}>
                Refresh
              </button>
            </p>
          )}
        </section>
        <section className="planning" id="custom" aria-labelledby="print-title">
          <div className="printCopy">
            <div className="printLabel">Bulk order service</div>
            <h2 id="print-title">Custom Design Print for Bulk Orders</h2>
            <p>
              Get your designs printed on premium apparel with flexible quantity, colour and size options.
            </p>
          </div>
          <img
            src={config.planningPhoto ? media(config.planningPhoto) : '/images/bulk-print.jpg'}
            alt="Custom apparel printing"
          />
          <div className="buttons">
            <button className="primary" aria-haspopup="dialog" onClick={() => open('bulkPrint')}>
              <SlidersHorizontal aria-hidden="true" /> Get a Custom Quote
            </button>
            <OrderCall phone={config.contactPhone} open={open} label="Talk to Us" icon={Phone} />
          </div>
        </section>
        <section className="wrap proof" id="samples">
          <h2>Order a sample</h2>
          <p>Check the fabric, fit and finish before placing a bulk order.</p>
          {availableSamples.length && config.showPrices !== false ? (
            <div className="sampleGrid">
              {availableSamples.map((item) => (
                <article key={item.id}>
                  <img loading="lazy" src={photo(item)} alt={item.name} />
                  <h3>{item.name}</h3>
                  <p>{currency(item.attributes.samplePrice)} / sample</p>
                  <button
                    className="outline"
                    onClick={() => {
                      selectProduct(item)
                      open('sample')
                    }}
                  >
                    Choose sample <ArrowUpRight />
                  </button>
                </article>
              ))}
            </div>
          ) : (
            <div className="buttons">{orderCall}</div>
          )}
        </section>
        {config.portfolioVisible !== false && portfolio.length > 0 && (
          <section className="wrap proof" id="work">
            <h2>Who we’ve worked with</h2>
            <div className="clientGrid">
              {portfolio.map((r) => {
                const url = clientLink(r.body.website || r.body.url)
                const logo = r.body.imageId || r.body.logoId
                const card = (
                  <>
                    {logo && <img loading="lazy" alt="" src={media(logo)} />}
                    <strong>
                      {r.title} {url && <ArrowUpRight size={16} />}
                    </strong>
                  </>
                )
                return (
                  <article key={r.id}>
                    {url ? (
                      <a href={url} target="_blank" rel="noopener noreferrer">
                        {card}
                      </a>
                    ) : (
                      <div>{card}</div>
                    )}
                    {r.body.description && <p>{r.body.description}</p>}
                    {r.body.videoId && <video controls preload="none" src={media(r.body.videoId)} />}
                  </article>
                )
              })}
            </div>
          </section>
        )}
        {config.testimonialsVisible !== false && reviews.length > 0 && (
          <section className="wrap proof" id="reviews">
            <h2>Buyer reviews</h2>
            <div className="reviewGrid">
              {reviews.map((r) => {
                const id = r.body.screenshotId || r.body.imageId
                return (
                  <figure key={r.id}>
                    {id && (
                      <a href={media(id)} target="_blank" rel="noopener noreferrer">
                        <img src={media(id)} loading="lazy" alt={'View full review from ' + r.title} />
                      </a>
                    )}
                    <figcaption>
                      {r.body.quote || r.body.text}
                      <strong>{r.title}</strong>
                    </figcaption>
                  </figure>
                )
              })}
            </div>
          </section>
        )}
      </main>
      <footer>
        <div className="wrap">
          <img src="/images/white.png" alt={config.brand} />
          <div>
            <b>{config.brand}</b>
            <div>{config.companyInformation}</div>
          </div>
          <button onClick={() => account('orders')}>My orders</button>
          <button onClick={() => open('help')}>Policies & contact</button>
          <button onClick={() => window.scrollTo(0, 0)}>Back to top ↑</button>
        </div>
      </footer>
      <div className="mobilebar">{callButton}</div>
      {message && (
        <div className="toast" role="status">
          {message}
        </div>
      )}
      {panel && (
        <Modal
          key={panel}
          title={
            (
              {
                product: p?.name,
                filter: 'Filter products',
                account: 'My account',
                login: 'Buyer sign in',
                bag: 'Shopping bag',
                sample: 'Order a sample',
                bulkPrint: 'Get a Custom Print Quote',
                phone: 'Order by phone',
                orders: 'My orders',
                checkout: 'Checkout',
                search: 'Search products',
                help: 'Contact & policies',
              } as Row
            )[panel]
          }
          close={close}
          print={panel === 'bulkPrint'}
          wide={panel === 'product'}
        >
          {panel === 'bulkPrint' && (
            <PrintQuote
              items={list}
              methods={Array.from(new Set<string>([...(config.printTypes || ['DTF']), ...(config.customServices || [])]))}
              close={close}
            />
          )}
          {panel === 'sample' && p && <SamplePicker item={p} buy={beginCheckout} call={orderCall} />}
          {panel === 'product' && !!p && (
            <Product
              p={p}
              liked={saved.includes(p.id)}
              toggleSaved={() =>
                save(saved.includes(p.id) ? saved.filter((id) => id !== p.id) : [...saved, p.id])
              }
              initial={entry?.counts}
              prices={config.showPrices !== false}
              buy={(counts: Record<string, number>) => beginCheckout([{ p, counts }])}
              call={orderCall}
            />
          )}
          {panel === 'filter' && <Filter groups={groups} filter={filter} browse={browse} />}
          {panel === 'search' && (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                browse('All', false, search)
              }}
            >
              <input
                placeholder="Search products or SKU"
                aria-label="Search catalogue"
                autoFocus
                value={search}
                onChange={(e) => searchFor(e.target.value)}
              />
              <button className="primary">
                Search <Search />
              </button>
            </form>
          )}
          {panel === 'help' && (
            <>
              <p>
                {config.contactPhone} {config.supportEmail}
              </p>
              <h3>Returns</h3>
              <p>{config.returnPolicy || 'Contact us to discuss returns.'}</p>
              <h3>Cancellations</h3>
              <p>{config.cancellationPolicy || 'Please contact the team regarding cancellations.'}</p>
              {callButton}
            </>
          )}
          {panel === 'phone' && (
            <>
              <p>Phone ordering is unavailable until our team publishes its number.</p>
              <p>
                Call with your account email, garment and quantity. After you pay our team directly,
                we'll add the order to your account.
              </p>
              {config.supportEmail && <p>Contact: {config.supportEmail}</p>}
              <button className="primary" onClick={() => account('orders')}>
                My orders
              </button>
            </>
          )}
          {panel === 'bag' && (
            <>
              {bag.length ? (
                <>
                  {bag.map(({ p, counts }) => {
                    const q = quote(p, counts)
                    return (
                      <section className="cartline" key={p.id}>
                        <img src={photo(p)} alt="" />
                        <div>
                          <b>{p.name}</b>
                          <p>
                            {q.total} pieces · {canOrder ? currency(q.subtotal) : 'Price unavailable'}
                          </p>
                          {canOrder && (
                            <button className="link" onClick={() => view(p)}>
                              Edit quantities
                            </button>
                          )}
                        </div>
                        <button
                          aria-label={'Remove ' + p.name}
                          onClick={() => setBag(bag.filter((v) => v.p.id !== p.id))}
                        >
                          <X />
                        </button>
                      </section>
                    )
                  })}
                  {canOrder ? (
                    <button className="primary full" onClick={() => beginCheckout([])}>
                      Checkout <ArrowRight />
                    </button>
                  ) : (
                    <>
                      <p>We need to confirm current prices and availability for your bag.</p>
                      {callButton}
                    </>
                  )}
                </>
              ) : (
                <>
                  <p>Your bag is empty.</p>
                  <button className="primary" onClick={() => browse()}>
                    Shop products
                  </button>
                </>
              )}
            </>
          )}
          {panel === 'login' && (
            <SignIn
              config={config}
              done={() => {
                auth(true)
                open(after)
              }}
            />
          )}
          {panel === 'account' && (
            <Account
              open={open}
              logout={async () => {
                try {
                  await signOut()
                } catch {
                  window.alert('Sign out failed. Check your connection and try again.')
                  return
                }
                auth(false)
                setBag([])
                close()
              }}
            />
          )}
          {panel === 'checkout' && (direct.length > 0 || canOrder) && (
            <Checkout
              entries={direct.length ? direct : bag}
              sample={sampleOrder}
              settings={config}
              done={() => {
                if (!direct.length) setBag([])
                quick([])
                open('orders')
              }}
            />
          )}
          {panel === 'orders' && (
            <OrderHistory
              config={config}
              reorder={(items: Row[]) => {
                const entries = all
                  .map((p) => ({
                    p,
                    counts: Object.fromEntries(
                      items
                        .filter((i) => p.variants.some((v: Row) => v.id === i.variantId))
                        .map((i) => [i.variantId, i.quantity - i.cancelled])
                        .filter(([, n]) => n > 0),
                    ),
                  }))
                  .filter((e) => Object.keys(e.counts).length)
                if (
                  !entries.length ||
                  entries.flatMap((e) => Object.keys(e.counts)).length !==
                    items.filter((i) => i.quantity > i.cancelled).length
                ) {
                  alert('Some variants have changed. Contact us to reorder.')
                  return
                }
                const merged = new Map(bag.map((e) => [e.p.id, e]))
                for (const e of entries) merged.set(e.p.id, e)
                setBag([...merged.values()])
                open('bag')
              }}
            />
          )}
        </Modal>
      )}
    </>
  )
}
function Filter({ groups, filter, browse }: any) {
  const [key, choose] = useState(filter)
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        browse(key)
      }}
    >
      <label>
        Category
        <select value={key} onChange={(e) => choose(e.target.value)}>
          <option value="All">All products</option>
          {groups.map((c: Row) => (
            <option value={c.id} key={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </label>
      <button className="primary">Apply filters</button>
    </form>
  )
}
createRoot(document.querySelector('#root')!).render(<Shop />)
