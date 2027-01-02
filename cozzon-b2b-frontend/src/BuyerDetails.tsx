import { Layers, Package, Truck, ShieldCheck, Ruler } from 'lucide-react'
import type { Row } from './data'
import { colour, currency } from './pricing'
import './buyer.css'

const unit = (n: number) => n === 1 ? 'piece' : 'pieces'
const group = (p: Row) => p.aggregation === 'VARIANT' ? 'size and colour' : p.aggregation === 'COLOUR' ? 'colour' : 'style'
const eligible = (p: Row) => p.variants.filter((v: Row) => p.madeToOrder || v.available >= v.moq)
export function BuyerHighlights({ config }: { config: Row }) {
  const highlights = [
    { icon: Truck, label: config.coverageLabel || '7 Days Delivery' },
    { icon: Layers, label: config.mixCaption || 'Mixed Size & Color' },
    { icon: Package, label: config.minimumCaption || 'Low MOQ Sample' },
  ]
  return (
    <section className="buyerBand" aria-label="Bulk ordering and delivery">
      <ul className="wrap">
        {highlights.map(({ icon: Icon, label }) => (
          <li key={label}>
            <Icon aria-hidden="true" />
            <strong>{label}</strong>
          </li>
        ))}
      </ul>
    </section>
  )
}

const deliveryStates = [
  '35 Andaman and Nicobar Islands', '37 Andhra Pradesh', '12 Arunachal Pradesh', '18 Assam', '10 Bihar',
  '04 Chandigarh', '22 Chhattisgarh', '26 Dadra and Nagar Haveli and Daman and Diu', '07 Delhi', '30 Goa',
  '24 Gujarat', '06 Haryana', '02 Himachal Pradesh', '01 Jammu and Kashmir', '20 Jharkhand', '29 Karnataka',
  '32 Kerala', '38 Ladakh', '31 Lakshadweep', '23 Madhya Pradesh', '27 Maharashtra', '14 Manipur', '17 Meghalaya',
  '15 Mizoram', '13 Nagaland', '21 Odisha', '34 Puducherry', '03 Punjab', '08 Rajasthan', '11 Sikkim',
  '33 Tamil Nadu', '36 Telangana', '16 Tripura', '09 Uttar Pradesh', '05 Uttarakhand', '19 West Bengal'
]
export function DestinationState({ disabled = false }: { disabled?: boolean }) {
  return <label>Delivery state or union territory
    <select name="stateCode" required defaultValue="" disabled={disabled}>
      <option disabled value="">Select state</option>
      {deliveryStates.map(item => <option key={item} value={item.slice(0, 2)}>{item.slice(3)} ({item.slice(0, 2)})</option>)}
    </select>
  </label>
}

export function ProductFacts({ p, show }: { p: Row, show: boolean }) {
  const extra = Number(p.attributes?.mixedExtra || 0)
  const tier = p.slabs?.at(-1)
  const variants = eligible(p)
  const start = tier && Math.max(tier.minimum, p.moq, Math.min(...variants.map((v: Row) => v.moq)), Number(p.attributes?.minPerColour || 0))
  const threshold = tier && p.moq + Math.ceil((start - p.moq) / (p.increment || 1)) * (p.increment || 1)
  const sizes = Array.from(new Set<string>(p.variants.map((v: Row) => v.attributes?.size || v.attributes?.Size).filter(Boolean)))
  return <>
    <div className="buyFacts">
      <strong>{p.moq} {unit(p.moq)} minimum per {group(p)}</strong>
      {p.attributes?.minPerColour > 0 && <span> · {p.attributes.minPerColour} per colour</span>}
      <p>{p.aggregation === 'PRODUCT' ? 'Sizes and colours count together for this style.' : p.aggregation === 'COLOUR' ? 'Mix sizes within a colour. Each colour has its own minimum and price tier.' : 'Each size and colour combination has its own minimum and price tier.'}</p>
      {show && tier && variants.length > 0 && threshold <= (p.maxQty ?? Infinity) && threshold <= (tier.maximum ?? Infinity) &&
        <p>Best base rate <b>{currency(tier.unitPrice)}/pc</b> from <b>{threshold} {unit(threshold)}</b> per {group(p)}.</p>}
      {show && new Set(p.variants.map((v: Row) => colour(v))).size > 1 && <p>{extra ? 'Mixing colours adds ' + currency(extra) + ' to every piece.' : 'No mixing fee. Each group still follows its own price tier.'}</p>}
      {show && variants.some((v: Row) => v.adjustment) && <small>Some sizes or colours have a price adjustment. See your selection total below.</small>}
    </div>
    {(p.attributes?.sizeChart || sizes.length > 0) && <details className="sizeNotes">
      <summary><Ruler size={18} /> Size guide</summary>
      <p>{p.attributes?.sizeChart || 'Available sizes: ' + sizes.join(', ')}</p>
    </details>}
  </>
}

export function OrderSupport({ config }: { config: Row }) {
  return <details className="issueNotes">
    <summary><ShieldCheck size={18} /> Damaged, missing or misprinted items?</summary>
    <p>{config.issuePolicy || config.returnPolicy || 'Contact us with your order number, affected sizes and quantities, and photos of the package and items. Our team will review the issue and confirm the next steps.'}</p>
  </details>
}

export function Arrival({ price, config }: { price: Row, config: Row }) {
  const lead = Number(price.leadDays)
  const transit = Number(config.transitDays)
  const dispatch = lead > 0 ? lead + ' days' : config.dispatchWindow
  return <div className="arrival">
    <Truck size={21} />
    <div><strong>{price.quantity} {unit(price.quantity)} · {dispatch ? 'Dispatch in approx. ' + dispatch : 'Dispatch to be confirmed'}</strong>
      {transit > 0 && <p>{lead > 0 ? 'Estimated arrival by ' + new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(Date.now() + (lead + transit) * 86400000)) + ' if paid today.' : 'Allow about ' + transit + ' days in transit after dispatch.'}</p>}
      {!lead && <small>{config.dispatchTerms}</small>}</div>
  </div>
}
