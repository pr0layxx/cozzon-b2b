import { colour } from './pricing'
export type Row = Record<string, any>
export const base = '/api/v1'
let access = ''
let pending: Promise<void> | undefined
const browser = { portal: 'buyer' }
export const active = () => !!access
export function clear() {
  access = ''
  window.dispatchEvent(new Event('sessionend'))
}
async function call(path: string, body?: any, method?: string, key?: string) {
  const file = body instanceof FormData
  return fetch(base + path, {
    method: method || (body ? 'POST' : 'GET'),
    headers: {
      ...(access ? { Authorization: 'Bearer ' + access } : {}),
      ...(body && !file ? { 'Content-Type': 'application/json' } : {}),
      ...(key ? { 'Idempotency-Key': key } : {}),
    },
    body: file ? body : body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(20000),
  })
}
async function unwrap(res: Response) {
  const data = await res.json().catch(() => null)
  if (!res.ok || !data?.success)
    throw Error(data?.error?.message || 'Service unavailable. Check the local API.')
  return data.data
}
export async function restore() {
  const prior = access
  const result = await unwrap(await call('/auth/refresh', browser))
  if (access !== prior) return
  if (result?.accessToken) access = result.accessToken
  else if (prior) clear()
}
async function request(path: string, body?: any, method?: string, key?: string) {
  const prior = access
  let res = await call(path, body, method, key)
  if (res.status === 401 && prior && !path.startsWith('/auth/')) {
    if (prior === access) {
      pending ??= restore().finally(() => { pending = undefined })
      await pending
    }
    if (access) res = await call(path, body, method, key)
  }
  return res
}
export async function api(path: string, body?: any, method?: string, key?: string) {
  return unwrap(await request(path, body, method, key))
}
export async function downloadBill(path: string, name: string) {
  const res = await request(path)
  if (!res.ok) await unwrap(res)
  if (!res.headers.get('content-type')?.includes('application/pdf')) throw Error('Please refresh your order and try again.')
  const file = URL.createObjectURL(await res.blob())
  const link = document.createElement('a')
  link.href = file
  link.download = name.replace(/[^a-zA-Z0-9_-]/g, '-') + '.pdf'
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(file), 60000)

}
export async function signIn(data: Row) {
  access = (await api('/auth/login', { ...data, ...browser })).accessToken
}
export async function signOut() {
  await api('/auth/logout', browser)
  access = ''
}
export const media = (id: string) => base + '/media/' + id
export const samples: Row[] = [
  'Oversized T-shirt',
  'Classic Polo',
  'Pullover Hoodie',
  'Crewneck Sweatshirt',
].map((name, i) => {
  const unit = [180, 245, 490, 360][i]! * 100
  const colours = [
    ['Black', 'Ivory', 'Burgundy'],
    ['Burgundy', 'White', 'Navy'],
    ['Oatmeal', 'Black', 'Charcoal'],
    ['Sage', 'White', 'Black'],
  ][i]!
  const moq = [50, 50, 25, 30][i]!
  return {
    id: 'preview' + i,
    name,
    categoryId: 'c' + i,
    preview: true,
    image: '/images/style' + i + '.webp',
    madeToOrder: true,
    description: [
      'Relaxed unisex fit with a ribbed cotton neckline.',
      'A structured collar and button placket for workwear and team uniforms.',
      'Heavyweight fleece, a roomy hood and a front pocket.',
      'Soft brushed fabric and ribbed cuffs in a relaxed crew fit.',
    ][i],
    moq,
    increment: 1,
    attributes: {
      gsm: [240, 220, 340, 320][i],
      samplePrice: unit + 9000,
      minPerColour: 10,
      mixedExtra: 1500,
    },
    aggregation: 'PRODUCT',
    slabs: [
      { minimum: moq, maximum: 99, unitPrice: unit + 4000 },
      { minimum: 100, maximum: 499, unitPrice: unit + 2000 },
      { minimum: 500, maximum: null, unitPrice: unit },
    ],
    variants: colours.flatMap((colour) =>
      ['S', 'M', 'L', 'XL', 'XXL'].map((size) => ({
        id: i + colour + size,
        sku: colour + size,
        colour,
        attributes: { size },
        moq: 1,
        adjustment: 0,
      })),
    ),
  }
})
export function photo(p: Row) {
  return (
    p.image ||
    (p.media?.length && media(p.media[0])) ||
    '/images/style' +
      (/polo/i.test(p.name) ? 1 : /hood/i.test(p.name) ? 2 : /sweat/i.test(p.name) ? 3 : 0) +
      '.webp'
  )
}
export const palette: Record<string, string> = {
  black: '#191919',
  burgundy: '#57151e',
  maroon: '#57151e',
  white: '#fff',
  ivory: '#fcf6e9',
  oatmeal: '#ddd1bd',
  navy: '#20294b',
  charcoal: '#585858',
  sage: '#697760',
  green: '#264a3a',
  red: '#c42326',
  blue: '#285a95',
  pink: '#edb6c3',
  grey: '#989898',
  yellow: '#edbd58',
  olive: '#626637',
  beige: '#d7bd9e',
}
export const colours = (p: Row) => [...new Set<string>(p.variants.map(colour))]
export const label = (v: string) =>
  (v || '')
    .toLowerCase()
    .replaceAll('_', ' ')
    .replace(/^.| ./g, (x) => x.toUpperCase())
export type Entry = { p: Row; counts: Record<string, number> }
export const read = (k: string) => {
  try {
    return JSON.parse(localStorage.getItem('cz-' + k) || '[]')
  } catch {
    return []
  }
}
export function write(k: string, x: any) {
  try {
    localStorage.setItem('cz-' + k, JSON.stringify(x))
  } catch {}
}
export async function loadProducts() {
  const all: Row[] = []
  for (let page = 1; page <= 100; page++) {
    const list = await api('/products?limit=100&page=' + page)
    for (const product of list) product.slabs?.sort((a: Row, b: Row) => a.minimum - b.minimum)
    all.push(...list)
    if (list.length < 100) break
  }
  return all
}
