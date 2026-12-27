import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, Check, Copy, Pencil, Plus, Trash2, Upload, X } from 'lucide-react'
import { api, palette, type Row } from './data'
import { colour } from './pricing'
import './printQuote.css'

type Line = { id: number; colour: string; quantities: Record<string, string> }
type Garment = {
  id: number
  productId: string
  name: string
  printType: string
  sizes: string[]
  colours: Line[]
}
type Design = { id: number; file?: File; products: Garment[] }

let sequence = 0
const newRow = (colour = ''): Line => ({ id: ++sequence, colour, quantities: {} })
const newProduct = (printType: string): Garment => ({
  id: ++sequence, productId: '', name: '', printType, sizes: ['S', 'M', 'L', 'XL'], colours: [newRow()],
})
const newDesign = (type: string): Design => ({ id: ++sequence, products: [newProduct(type)] })
const rowTotal = (row: Line) => Object.values(row.quantities).reduce((sum, n) => sum + Number(n), 0)
const designTotal = (d: Design) =>
  d.products.flatMap((p) => p.colours).reduce((sum, row) => sum + rowTotal(row), 0)
const serial = (i: number) => 'Design ' + String(i + 1).padStart(2, '0')
const steps = ['Add Designs', 'Contact Details', 'Submit']
const maxFile = 8 * 1024 * 1024

function Artwork({ file }: { file: File }) {
  const [src, setSrc] = useState('')
  useEffect(() => {
    const url = URL.createObjectURL(file)
    setSrc(url)
    return () => URL.revokeObjectURL(url)
  }, [file])
  return <img src={src || undefined} alt={file.name} />
}

function ProductFields({ line, items, methods, change, remove }: {
  line: Garment
  items: Row[]
  methods: string[]
  change: (value: Garment) => void
  remove?: () => void
}) {
  const current = items.find((item) => item.id === line.productId)
  const colours = [...new Set<string>(current?.variants.map(colour) || [])]
  const updateRow = (row: Line) =>
    change({ ...line, colours: line.colours.map((c) => c.id === row.id ? row : c) })

  function selectProduct(productId: string) {
    const product = items.find((item) => item.id === productId)
    const sizes = [...new Set<string>((product?.variants || []).map((v: Row) =>
      String(v.attributes?.Size ?? v.attributes?.size ?? '').trim()).filter(Boolean))]
    const order = ['XXS','XS','S','M','L','XL','XXL','2XL','3XL','4XL','5XL']
    const rank = (s: string) => order.indexOf(s.toUpperCase()) < 0 ? 100 : order.indexOf(s.toUpperCase())
    sizes.sort((a, b) => rank(a) - rank(b))
    change({
      ...line, productId, name: product?.name || '',
      sizes: sizes.length ? sizes : ['S','M','L','XL'],
      colours: [newRow(product?.variants.length ? colour(product.variants[0]) : '')],
    })
  }

  return (
    <div className="quoteProduct">
      <div className="quoteSelectors">
        <label>
          Product
          <select value={line.productId} required onChange={(e) => selectProduct(e.target.value)}>
            <option value="">Select product</option>
            {items.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            <option value="other">Other garment</option>
          </select>
        </label>
        <label>
          Print Type
          <select required value={line.printType} onChange={(e) => change({ ...line, printType: e.target.value })}>
            {methods.map((method) => <option key={method}>{method}</option>)}
          </select>
        </label>
      </div>
      {line.productId === 'other' && (
        <label>Garment name
          <input required maxLength={150} value={line.name} onChange={(e) => change({ ...line, name: e.target.value })} />
        </label>
      )}
      <div className="quoteTableTitle">
        Colour &amp; Size Quantity
        {remove && <button type="button" onClick={remove} aria-label="Remove product"><Trash2 /></button>}
      </div>
      <div className="quoteTable">
        <table>
          <thead>
            <tr><th>Colour</th>{line.sizes.map((s) => <th key={s}>{s}</th>)}<th>Total</th></tr>
          </thead>
          <tbody>
            {line.colours.map((row, i) => (
              <tr key={row.id}>
                <td>
                  <div className="quoteColour">
                    {palette[row.colour.trim().toLowerCase()] && (
                      <i aria-hidden="true" style={{ backgroundColor: palette[row.colour.trim().toLowerCase()] }} />
                    )}
                    <input aria-label={'Colour ' + (i + 1)} list={'colours-' + line.id}
                      placeholder="Colour" required maxLength={80} value={row.colour}
                      onChange={(e) => updateRow({ ...row, colour: e.target.value })} />
                    {line.colours.length > 1 && (
                      <button type="button" aria-label={'Remove colour ' + (i + 1)}
                        onClick={() => change({ ...line, colours: line.colours.filter((c) => c.id !== row.id) })}>
                        <X />
                      </button>
                    )}
                  </div>
                </td>
                {line.sizes.map((s) => (
                  <td key={s}>
                    <input aria-label={(row.colour || 'Colour ' + (i+1)) + ' size ' + s}
                      type="number" min="0" max="100000" step="1" inputMode="numeric" placeholder="0"
                      value={row.quantities[s] || ''}
                      onChange={(e) => updateRow({ ...row, quantities: {...row.quantities,[s]:e.target.value} })} />
                  </td>
                ))}
                <td>{rowTotal(row)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <datalist id={'colours-' + line.id}>
        {colours.map((c) => <option value={c} key={c} />)}
      </datalist>
      {line.colours.length < 20 && (
        <button className="quoteAddColour" type="button"
          onClick={() => change({ ...line, colours: [...line.colours, newRow()] })}>
          <Plus /> Add Colour
        </button>
      )}
    </div>
  )
}

function problem(designs: Design[]) {
  let bytes = 0
  for (const [i, d] of designs.entries()) {
    if (!d.file) return serial(i) + ' needs an image. Choose a PNG, JPEG or WebP up to 8 MB.'
    bytes += d.file.size
    for (const product of d.products) {
      if (!product.name.trim()) return serial(i) + ' needs a product name.'
      const used = new Set<string>()
      for (const row of product.colours) {
        const key = row.colour.trim().toLowerCase()
        if (!key || used.has(key)) return serial(i) + ' · Enter a different colour in each row.'
        used.add(key)
        if (!rowTotal(row)) return serial(i) + ' · Enter at least one piece for ' + row.colour + '.'
      }
    }
  }
  if (bytes > 2 * maxFile) return 'Use up to 16 MB of artwork in total.'
  return ''
}

export function PrintQuote({items, methods, close}: {items: Row[]; methods: string[]; close: () => void}) {
  const [designs, setDesigns] = useState(() => [newDesign(methods[0]!)])
  const [step, setStep] = useState(0)
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const key = useRef('')
  const body = useRef<HTMLDivElement>(null)
  const total = designs.reduce((sum, d) => sum + designTotal(d), 0)
  const update = (design: Design) => {
    setError('')
    key.current = ''
    setDesigns(designs.map(d => d.id === design.id ? design : d))
  }
  const go = (target: number) => {
    setError('')
    setStep(target)
    body.current?.scrollTo(0, 0)
    requestAnimationFrame(() => body.current?.querySelector<HTMLElement>('.quoteReview, [role=status], .stack input')?.focus({preventScroll:true}))
  }
  function addDesign(source?: Design) {
    const copy = source ? {
      id: ++sequence, file: source.file,
      products: source.products.map(p => ({...p, id: ++sequence, colours: p.colours.map(c => ({...c, id: ++sequence}))})),
    } : newDesign(methods[0]!)
    key.current = ''
    setError('')
    setDesigns([...designs,copy])
    requestAnimationFrame(() => document.getElementById('design-' + copy.id)?.scrollIntoView({block:'start'}))
  }

  async function advance() {
    if (busy) return
    if (step === 0) {
      const issue = problem(designs)
      if (issue) return setError(issue)
      if (total > 1000000) return setError('Request up to 1,000,000 pieces at a time.')
      return go(1)
    }
    if (step === 1) {
      if (!name.trim() || !/^\+?[\d ()-]+$/.test(phone.trim()) || !/^\d{7,15}$/.test(phone.replace(/\D/g,''))) return setError('Enter your name and a valid phone number.')
      return go(2)
    }
    setBusy(true)
    setError('')
    try {
      const form = new FormData()
      const details = designs.map(d => ({
        products: d.products.map(p => ({
          productId: p.productId === 'other' ? null : p.productId,
          name: p.name, printType: p.printType,
          colours: p.colours.map(c => ({
            colour: c.colour,
            sizes: p.sizes.filter(s => Number(c.quantities[s])>0).map(size => ({size,quantity:Number(c.quantities[size])})),
          })),
        })),
      }))
      form.append('details', JSON.stringify({name,phone,designs:details}))
      designs.forEach(d => form.append('artwork',d.file!))
      key.current ||= crypto.randomUUID()
      await api('/print-quotes',form,'POST',key.current)
      go(3)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Please try again.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <form className="printQuote" onChange={() => { setError(''); key.current = '' }}
      onSubmit={(e) => { e.preventDefault(); void advance() }}>
      {step === 0 && <p className="quoteIntro">Add your design, product, colours, sizes and quantity.</p>}
      <ol className="quoteSteps">
        {steps.map((title, i) => (
          <li key={title} aria-current={i === step ? 'step' : undefined} className={i <= step ? 'reached' : ''}>
            <span>{step > i ? <Check /> : i+1}</span>
            {i === 1 ? <><span className="longLabel">Contact </span>Details</> : title}
          </li>
        ))}
      </ol>
      <div className="quoteBody" ref={body}>
        {step === 0 && <>
          {designs.map((design, i) => {
            const tag = serial(i)
            return (
              <section className="quoteDesign" key={design.id} id={'design-' + design.id}>
                <div className="quoteDesignHead">
                  <h3>{tag}</h3>
                  {designs.length < 6 && (
                    <button type="button" aria-label={'Duplicate ' + tag} onClick={() => addDesign(design)}>
                      <Copy /><span className="longLabel">Duplicate</span>
                    </button>
                  )}
                  <button type="button" aria-label={'Delete ' + tag} onClick={() =>
                    setDesigns(designs.length > 1 ? designs.filter(d => d.id !== design.id) : [newDesign(methods[0]!)])
                  }><Trash2 /></button>
                </div>
                <label className="quoteArt" title="PNG, JPEG or WebP up to 8 MB">
                  {design.file ? <><Artwork file={design.file} /><Pencil /></> : <><Upload />Upload design<small>Max 8 MB</small></>}
                  <input type="file" accept="image/png,image/jpeg,image/webp"
                    aria-label={'Upload artwork for ' + tag}
                    onChange={(e) => {
                      const file = e.target.files?.[0]
                      e.target.value = ''
                      if (!file) return
                      if (file.size > maxFile || !['image/png','image/jpeg','image/webp'].includes(file.type)) {
                        setError('Choose a PNG, JPEG or WebP image up to 8 MB.')
                        return
                      }
                      update({...design,file})
                    }} />
                </label>
                {design.products.map((line,j) => (
                  <ProductFields key={line.id} items={items} line={line} methods={methods}
                    change={(value) => update({...design,products:design.products.map(p=>p.id===line.id?value:p)})}
                    remove={j ? () => update({...design,products:design.products.filter(p=>p.id!==line.id)}) : undefined} />
                ))}
                <div className="quoteSubtotal">{tag} Total: <b>{designTotal(design)} pcs</b></div>
                {design.products.length < 10 && (
                  <button type="button" className="quoteAdd" onClick={() =>
                    update({...design,products:[...design.products,newProduct(methods[0]!)]})}>
                    <Plus /> Add Another Product<span className="longLabel"> (same design)</span>
                  </button>
                )}
              </section>
            )
          })}
          {designs.length < 6 && (
            <button className="quoteAdd newDesign" type="button" onClick={() => addDesign()}>
              <Plus /> Add Another Design
            </button>
          )}
        </>}
        {step === 1 && <div className="stack">
          <label>Name
            <input required autoComplete="name" maxLength={100} value={name} onChange={e=>setName(e.target.value)} />
          </label>
          <label>Phone number
            <input required type="tel" autoComplete="tel" maxLength={30} value={phone} onChange={e=>setPhone(e.target.value)} />
          </label>
        </div>}
        {step === 2 && <div className="quoteReview" tabIndex={-1}>
          <p><strong>{name}</strong> · {phone}</p>
          {designs.map((design,i)=>(
            <section key={design.id}>
              <Artwork file={design.file!} />
              <h3>{serial(i)} · {designTotal(design)} pcs</h3>
              {design.products.map(p=><div key={p.id}>
                <b>{p.name} · {p.printType}</b>
                {p.colours.map(row=><p key={row.id}>{row.colour} · {p.sizes.filter(s=>Number(row.quantities[s])).map(s=>s+' × '+row.quantities[s]).join(', ')}</p>)}
              </div>)}
            </section>
          ))}
        </div>}
        {step === 3 && <div role="status" className="quoteSuccess" tabIndex={-1}>
          <Check />
          <h3>Request submitted</h3>
          <p>Our design and production team will review your requirements and contact you shortly to discuss the details, confirm specifications, and finalize your custom order.</p>
          <button className="primary" type="button" onClick={close}>Done</button>
        </div>}
      </div>
      {error && <p className="warning" role="alert">{error}</p>}
      {step < 3 && <div className="quoteFoot">
        {step > 0 && <button type="button" aria-label="Back" disabled={busy} onClick={()=>go(step-1)}><ArrowLeft /></button>}
        <span>Total<span className="longLabel"> Quantity</span> <b aria-live="polite">{total} pcs</b></span>
        <button className="primary" disabled={busy} type="submit">
          {step === 0 ? <>Next<span className="longLabel">: Contact Details</span></> :
            step === 1 ? 'Review' : busy ? 'Submitting…' : 'Submit'}
          <ArrowRight />
        </button>
      </div>}
    </form>
  )
}
