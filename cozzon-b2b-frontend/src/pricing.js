export const currency = (value) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(value / 100)
export function range(p, qty) {
  return p.slabs?.find((s) => qty >= s.minimum && (s.maximum == null || qty <= s.maximum))
}
export function colour(v) {
  return v.colour?.trim() || 'Standard'
}
export function size(v) {
  return v.attributes?.Size || v.attributes?.size || v.sku
}
export function cheapest(p) {
  const slab = p.slabs?.at(-1)
  const variants = p.variants.filter((v) => p.madeToOrder || v.available >= v.moq)
  const floor = Math.max(p.moq, Number(p.attributes?.minPerColour || 0), slab?.minimum || 0, Math.min(...variants.map(v => v.moq)))
  const quantity = p.moq + Math.ceil((floor - p.moq) / (p.increment || 1)) * (p.increment || 1)
  return slab && variants.length && quantity <= (p.maxQty ?? Infinity) && quantity <= (slab.maximum ?? Infinity)
    ? {
        quantity,
        price: slab.unitPrice + Math.min(...variants.map((v) => v.adjustment || 0)),
      }
    : null
}
export function quote(p, counts) {
  /** @type {Array<Record<string, any>>} */
  const picked = p.variants.filter((v) => counts[v.id] > 0)
  const attrs = p.attributes || {}
  const colours = new Map()
  const total = picked.reduce((acc, v) => {
    const key = colour(v).toLowerCase()
    colours.set(key, (colours.get(key) || 0) + counts[v.id])
    return acc + counts[v.id]
  }, 0)
  const mixed = colours.size > 1
  const extra = mixed ? Number(attrs.mixedExtra || 0) : 0
  const min = Number(attrs.minPerColour || 0)
  let issue = total ? '' : 'Choose your quantities'
  for (const [name, q] of colours) if (q < min) issue = 'Minimum ' + min + ' pieces in ' + name
  const lines = picked.map((v) => {
    const n = counts[v.id]
    const qty =
      p.aggregation === 'COLOUR'
        ? colours.get(colour(v).toLowerCase())
        : p.aggregation === 'VARIANT'
          ? n
          : total
    if (qty < p.moq)
      issue =
        'Add ' +
        (p.moq - qty) +
        ' more to reach the minimum' +
        (p.aggregation === 'PRODUCT' ? '' : ' for ' + colour(v))
    else if (p.maxQty && qty > p.maxQty) issue = 'Maximum ' + p.maxQty + ' pieces per group'
    else if ((qty - p.moq) % p.increment)
      issue = 'Use increments of ' + p.increment + ' above the minimum'
    if (n < v.moq || !Number.isInteger(n) || n > 100000)
      issue = 'Enter a whole quantity of at least ' + v.moq + ' per selected size'
    if (!p.madeToOrder && n > v.available)
      issue = 'Only ' + v.available + ' available in ' + colour(v) + ' / ' + size(v)
    const rate = range(p, qty)
    return {
      variantId: v.id,
      quantity: n,
      unitPrice: rate ? rate.unitPrice + (v.adjustment || 0) + extra : undefined,
      variant: v,
    }
  })
  const subtotal = lines.reduce((a, b) => a + (b.unitPrice ?? 0) * b.quantity, 0)
  const next = p.aggregation === 'PRODUCT' && p.slabs?.find((s) => s.minimum > total)
  const saving = next && total >= p.moq ? range(p, total)?.unitPrice - next.unitPrice : 0
  return {
    total,
    mixed,
    extra,
    lines,
    subtotal,
    issue,
    info:
      saving > 0
        ? 'Add ' + (next.minimum - total) + ' more to save ' + currency(saving) + ' per piece.'
        : '',
  }
}
export function summary(o) {
  const net = o.total - o.cancelledAmount,
    paid = o.paid - o.refunded
  return {
    net,
    paid,
    due: Math.max(0, net - paid),
    assisted: ['PHONE', 'WHATSAPP', 'MANUAL'].includes(o.source),
    label:
      paid >= net && net > 0
        ? 'Paid in full'
        : paid > 0
          ? 'Partially paid'
          : o.paymentStatus || 'Unpaid',
  }
}
