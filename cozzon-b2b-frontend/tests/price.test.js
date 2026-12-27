import test from 'node:test'
import assert from 'node:assert/strict'
import { quote, cheapest, summary } from '../src/pricing.js'
const product = {
  moq: 50,
  increment: 1,
  aggregation: 'PRODUCT',
  madeToOrder: true,
  attributes: { minPerColour: 10, mixedExtra: 1500 },
  slabs: [
    { minimum: 50, maximum: 99, unitPrice: 22000 },
    { minimum: 100, maximum: null, unitPrice: 18000 },
  ],
  variants: [
    { id: 'a', colour: 'Black', moq: 1 },
    { id: 'b', colour: 'Black', moq: 1 },
    { id: 'c', colour: 'White', moq: 1 },
  ],
}
test('The card shows the best volume price and threshold', () =>
  assert.deepEqual(cheapest(product), { quantity: 100, price: 18000 }))
test('Multiple sizes in one colour get the full bulk discount', () => {
  const q = quote(product, { a: 60, b: 40 })
  assert.equal(q.subtotal, 1800000)
  assert.equal(q.issue, '')
})
test('Mixed colours count together and apply the configured difference', () => {
  const q = quote(product, { a: 30, b: 30, c: 40 })
  assert.equal(q.subtotal, 1950000)
  assert.equal(q.issue, '')
  assert.equal(quote({ ...product, attributes: {} }, { a: 60, c: 40 }).subtotal, 1800000)
})
test('Minimums and stock apply to each selection', () => {
  assert.match(quote(product, { a: 95, c: 5 }).issue, /10/)
  assert.match(quote(product, { a: 45 }).issue, /5 more/)
  assert(
    quote({ ...product, madeToOrder: false, variants: [{ id: 'a', available: 80, moq: 1 }] }, { a: 81 })
      .issue,
  )
})
test('Advance and settlement on phone orders are view only', () => {
  const record = { source: 'PHONE', total: 10000000, paid: 3000000, cancelledAmount: 0, refunded: 0 }
  assert.equal(summary(record).due, 7000000)
  assert.equal(summary(record).assisted, true)
  assert.equal(summary({ ...record, paid: record.total }).due, 0)
  assert.equal(summary({ ...record, source: 'ONLINE' }).assisted, false)
})
