import { primaryColour } from '../../cozzon-theme/browser'
import { useState, useEffect, useRef, type FormEvent, type ReactNode } from 'react'
import {
  ArrowRight,
  Check,
  ClipboardList,
  LogOut,
  ArrowLeft,
  FileDown,
  Package,
  LockKeyhole,
  RefreshCcw,
} from 'lucide-react'
import { api, downloadBill, signIn, base, label, type Entry, type Row } from './data'
import { quote, currency, colour, size, summary } from './pricing'

function useAction() {
  const [busy, waiting] = useState(false),
    [error, fail] = useState('')
  const lock = useRef(false)
  async function run(fn: () => Promise<void>) {
    if (lock.current) return
    lock.current = true
    waiting(true)
    fail('')
    try {
      await fn()
    } catch (e) {
      fail(e instanceof Error ? e.message : 'Please try again.')
    } finally {
      waiting(false)
      lock.current = false
    }
  }
  return {
    run,
    busy,
    warning: error ? (
      <p role="alert" className="warning">
        {error}
      </p>
    ) : busy ? (
      <p role="status">Please wait…</p>
    ) : null,
    fail,
  }
}
function values(e: FormEvent<HTMLFormElement>) {
  e.preventDefault()
  return Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>
}
function Done({ title, children, close }: any) {
  return (
    <div className="done">
      <Check />
      <h3>{title}</h3>
      <p>{children}</p>
      <button className="outline full" onClick={close}>
        Continue shopping
      </button>
    </div>
  )
}
export function SignIn({ config, done }: any) {
  const [mode, set] = useState('login'),
    { warning, run, busy, fail } = useAction()
  const tabs: Row = {
    login: 'Sign in',
    register: 'Create account',
    verify: 'Verify email',
    forgot: 'Send reset link',
    reset: 'Reset password',
  }
  const go = (v: string) => {
    fail('')
    set(v)
  }
  function submit(e: FormEvent<HTMLFormElement>) {
    const d = values(e)
    void run(async () => {
      if (mode === 'login') {
        await signIn(d)
        done()
        return
      }
      const path =
        ({ forgot: 'forgot-password', reset: 'reset-password', verify: 'verify-email' } as Row)[mode] ||
        'register'
      if (!d.gstin) delete (d as Row).gstin
      await api('/auth/' + path, d)
      go(mode === 'register' ? 'registered' : mode === 'forgot' ? 'reset' : 'login')
    })
  }
  return (
    <>
      {mode === 'registered' ? (
        <p>
          Your account was created. Verify the email address before checkout if required by the store.
        </p>
      ) : (
        <form onSubmit={submit} key={mode}>
          {mode === 'register' && (
            <>
              <label>
                Full name
                <input name="name" required maxLength={100} />
              </label>
              <label>
                Business name
                <input name="business" required maxLength={150} />
              </label>
              <label>
                GSTIN (if applicable)
                <input name="gstin" maxLength={15} pattern="[A-Z0-9]{15}" />
              </label>
            </>
          )}
          {['verify', 'reset'].includes(mode) ? (
            <label>
              {mode === 'verify' ? 'Email verification token' : 'Password reset token'}
              <input name="token" required />
            </label>
          ) : (
            <label>
              Email address
              <input name="email" type="email" required autoComplete="username" />
            </label>
          )}
          {['login', 'register', 'reset'].includes(mode) && (
            <label>
              {mode === 'login' ? 'Password' : 'New password · 12+ characters'}
              <input
                type="password"
                name="password"
                required
                maxLength={128}
                minLength={mode === 'login' ? 1 : 12}
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              />
            </label>
          )}
          {warning}
          <button className="primary" disabled={busy}>
            {tabs[mode]}
            <ArrowRight />
          </button>
        </form>
      )}
      <div className="chips">
        {Object.keys(tabs)
          .filter((k) => k !== mode && (k !== 'register' || config.registrationEnabled) && k !== 'reset')
          .map((k) => (
            <button key={k} onClick={() => go(k)}>
              {k === 'forgot' ? 'Forgot password?' : tabs[k]}
            </button>
          ))}
      </div>
    </>
  )
}
export function Account({ open, logout }: any) {
  return (
    <div className="stack">
      <button className="primary" onClick={() => open('orders')}>
        <ClipboardList /> My orders
      </button>
      <button className="outline" onClick={() => open('bag')}>
        Shopping bag
      </button>
      <button onClick={logout}>
        <LogOut /> Sign out
      </button>
    </div>
  )
}
const outstanding = (order: Row) => order.total - order.cancelledAmount - order.paid + order.refunded
const paymentAttempts = new Map<string, string>()
async function pay(order: Row, advance: boolean, refresh: () => void) {
  if (summary(order).assisted) throw Error('Our team manages this payment.')
  const intent = order.id + '-' + order.paid + '-' + advance
  const key = paymentAttempts.get(intent) || crypto.randomUUID()
  paymentAttempts.set(intent, key)
  const data = await api('/payments/orders', { orderId: order.id, advance }, 'POST', key)
  return openGateway(data, refresh)
}
async function openGateway(data: Row, refresh: (id?: string) => void) {
  if (data.orderId) {
    refresh(data.orderId)
    return
  }
  if (!data.providerOrder) throw Error('Payment setup is incomplete. Please retry.')
  if (data.providerOrder.startsWith('dev_') && import.meta.env.MODE === 'test') {
    if (
      window.confirm(
        'Local payment simulation only. Record a test payment of ' + currency(data.amount) + '?',
      )
    ) {
      await api('/payments/development/capture', { paymentId: data.id })
      refresh((await api('/checkout/' + data.id + '/close', {})).orderId)
    }
    return
  }
  if (!data.key) throw Error('Razorpay is unavailable.')
  if (!(window as any).Razorpay)
    await new Promise<void>((ok, bad) => {
      const el = document.createElement('script')
      el.src = 'https://checkout.razorpay.com/v1/checkout.js'
      el.onload = () => ok()
      el.onerror = () => bad(Error('Payment provider unavailable.'))
      document.head.appendChild(el)
    })
  // Razorpay adds its iframe to document.body. A native modal makes that iframe inert.
  const parent = document.querySelector<HTMLDialogElement>('dialog[open]')
  const previousScroll = parent?.scrollTop
  parent?.close()
  try {
    await new Promise<void>((ok, bad) => {
      let verifying = false
      const checkout = new (window as any).Razorpay({
        key: data.key,
        theme: { color: primaryColour() },
        order_id: data.providerOrder,
        currency: data.currency,
        amount: data.amount,
        modal: {
          ondismiss: () => {
            if (!verifying) ok()
          },
          escape: true,
        },
        retry: { enabled: true },
        handler: async (r: Row) => {
          verifying = true
          try {
            const verified = await api('/payments/verify', {
              providerOrder: data.providerOrder,
              providerPayment: r.razorpay_payment_id,
              signature: r.razorpay_signature,
            })
            if (verified.status !== 'CAPTURED') throw Error("Payment hasn't been verified.")
            refresh(verified.orderId)
            ok()
          } catch (e) {
            bad(e)
          }
        },
      })
      checkout.open()
    })
  } finally {
    if (parent?.isConnected && !parent.open) {
      parent.showModal()
      parent.scrollTop = previousScroll || 0
    }
  }
}
function Breakdown({ o }: any) {
  return (
    <div className="bill">
      {[
        ['Products', o.subtotal],
        ['Tax', o.tax],
        ['Shipping', o.shipping],
        ['Order total', o.total],
      ].map(([label, n]) => (
        <div key={label}>
          <span>{label}</span>
          <b>{currency(n)}</b>
        </div>
      ))}
    </div>
  )
}
export function Checkout({ call, entries, settings, done, sample }: any) {
  const [addresses, set] = useState<Row[]>([]),
    [selected, pick] = useState(''),
    [form, edit] = useState(false),
    [price, review] = useState<Row>(),
    [advance, setAdvance] = useState(false)
  const { warning, busy, run, fail } = useAction()
  const key = useRef(crypto.randomUUID())
  const addr = addresses.find((a) => a.id === selected)
  const items = entries.flatMap((e: Entry) =>
    quote(e.p, e.counts).lines.map(({ variantId, quantity }) => ({ variantId, quantity })),
  )
  const spec = {
    items,
    ...(sample ? { sample: true } : {}),
    shippingMethod: 'DELIVERY',
    customisations: [],
  }
  function choose(a: Row) {
    pick(a.id)
    review(undefined)
    key.current = crypto.randomUUID()
  }
  useEffect(() => {
    void run(async () => {
      const list = await api('/businesses/addresses?limit=100')
      set(list)
      if (list.length) choose(list[0])
      else edit(true)
    })
  }, [])
  useEffect(() => {
    if (!addr || form) return
    let live = true
    api('/checkout/price', { ...spec, stateCode: addr.stateCode, postalCode: addr.postalCode })
      .then((r) => {
        if (live) {
          fail('')
          review(r)
        }
      })
      .catch((e) => {
        if (live) fail(e.message)
      })
    return () => {
      live = false
    }
  }, [addr, form])
  function save(e: FormEvent<HTMLFormElement>) {
    const b = values(e)
    void run(async () => {
      const a = await api('/businesses/addresses', b)
      set([...addresses, a])
      choose(a)
      edit(false)
    })
  }
  async function order() {
    if (!price || !addr) return
    const result = await api(
      '/checkout',
      { ...spec, billingId: selected, shippingId: selected, expectedTotal: price.total, advance },
      'POST',
      key.current,
    )

    let verified = false
    let orderId: string | undefined
    try {
      await openGateway(result, (id) => {
        orderId = id
        verified = true
      })
    } catch (error) {
      if ((error as Error).message.includes('provider unavailable')) {
        await api('/checkout/' + result.id + '/close', {})
        key.current = crypto.randomUUID()
      }
      throw Error(
        'We could not confirm the payment. If debited, check My orders before paying again. ' +
          (error as Error).message,
      )
    }
    if (verified) {
      done(orderId)
      return
    }
    const closed = await api('/checkout/' + result.id + '/close', {})
    if (closed.orderId) {
      done(closed.orderId)
      return
    }
    key.current = crypto.randomUUID()
    throw Error('Payment closed. No payment was confirmed. Your selection is still here.')
  }
  return (
    <>
      <div className="orderSummary">
        {entries.map((e: Entry) => (
          <div key={e.p.id}>
            <b>
              {e.p.name}
              {sample ? ' · Sample' : ''}
            </b>
            {e.p.variants
              .filter((v: Row) => e.counts[v.id])
              .map((v: Row) => (
                <p key={v.id}>
                  {v.colour} / {v.attributes?.size || v.attributes?.Size || v.sku} × {e.counts[v.id]}
                </p>
              ))}
          </div>
        ))}
      </div>
      <p>Use the same address for billing and delivery.</p>
      {form ? (
        <form onSubmit={save}>
          <label>
            Recipient
            <input required name="name" maxLength={100} />
          </label>
          <label>
            Street address
            <input required name="line1" maxLength={200} />
          </label>
          <label>
            City
            <input required name="city" />
          </label>
          <label>
            State code (two-digit GST code)
            <input name="stateCode" required pattern="[0-9]{2}" placeholder="19" />
          </label>
          <label>
            PIN code
            <input name="postalCode" inputMode="numeric" pattern="[0-9]{6}" required />
          </label>
          <button className="primary" disabled={busy}>
            Save & review total
          </button>
          {addresses.length > 0 && (
            <button type="button" onClick={() => edit(false)}>
              Use saved address
            </button>
          )}
        </form>
      ) : (
        <>
          <label>
            Delivery address
            <select
              value={selected}
              disabled={busy}
              onChange={(e) => choose(addresses.find((a) => a.id === e.target.value)!)}
            >
              {addresses.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}, {a.line1}, {a.city} {a.postalCode}
                </option>
              ))}
            </select>
          </label>
          <button className="link" disabled={busy} onClick={() => edit(true)}>
            + Add address
          </button>
          {price && (
            <>
              <Breakdown o={price} />
              <p>
                {price.quantity} pieces · Estimated lead time {price.leadDays} days
              </p>
              {settings.paymentMethods?.includes('ONLINE') &&
                settings.razorpayReady !== false &&
                settings.advanceBps < 10000 && (
                  <label className="check">
                    <input
                      type="checkbox"
                      checked={advance}
                      disabled={busy}
                      onChange={(e) => {
                        key.current = crypto.randomUUID()
                        setAdvance(e.target.checked)
                      }}
                    />{' '}
                    Pay the configured advance ({settings.advanceBps / 100}%)
                  </label>
                )}
              {settings.paymentMethods?.includes('ONLINE') && settings.razorpayReady !== false ? (
                <button className="primary full" disabled={busy} onClick={() => run(order)}>
                  Pay now <ArrowRight />
                </button>
              ) : (
                <><p>Online payment is unavailable. Request a call to place this order.</p>{call}</>
              )}
            </>
          )}
        </>
      )}
      {warning}
    </>
  )
}
export function OrderHistory({ config, reorder, initialId }: any) {
  const [orders, list] = useState<Row[]>([]),
    [detail, view] = useState<Row>(),
    [page, go] = useState(1)
  const { busy, warning, run } = useAction()
  const get = (id: string) => run(async () => {
    const order = await api('/orders/' + id)
    view(order)
  })
  const reload = () =>
    run(async () => {
      list(await api('/orders?limit=20&page=' + page))
      view(undefined)
    })
  useEffect(() => {
    if (initialId && page === 1 && !orders.length) void get(initialId)
    else void reload()
  }, [page])
  const o = detail
  useEffect(() => {
    if (!o || !o.paid || o.invoices.some((d: Row) => d.type === 'TAX_INVOICE')) return
    if (o.paymentStatus !== 'PAID' && o.invoices.some((d: Row) => d.type === 'PAYMENT_RECEIPT')) return
    let active = true
    let attempts = 0
    const refresh = async () => {
      try {
        const latest = await api('/orders/' + o.id)
        if (active && latest.invoices.length !== o.invoices.length) view(latest)
      } catch {
        // The manual refresh remains available if the worker is still preparing the file.
      }
      if (active && ++attempts < 5) timer = setTimeout(refresh, 3000)
    }
    let timer = setTimeout(refresh, 1800)
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [o])

  if (!o)
    return (
      <>
        <p>Online orders and purchases arranged by your account manager.</p>
        {warning}
        {!busy && !warning && !orders.length && <h3>No orders on this page</h3>}
        {orders.map((o) => {
          const s = summary(o)
          return (
            <button className="past" key={o.id} disabled={busy} onClick={() => get(o.id)}>
              <div>
                <b>{o.number}</b>
                <small>
                  {new Date(o.createdAt).toLocaleDateString('en-IN')} ·{' '}
                  {s.assisted ? 'Staff assisted' : 'Online'}
                </small>
              </div>
              <div>
                {currency(s.net)}
                <small>{s.label}</small>
              </div>
            </button>
          )
        })}
        <div className="buttons">
          <button disabled={busy || page === 1} onClick={() => go(page - 1)}>
            Previous
          </button>
          <button onClick={reload} disabled={busy}>
            Refresh
          </button>
          <button disabled={busy || orders.length < 20} onClick={() => go(page + 1)}>
            Next
          </button>
        </div>
      </>
    )
  const s = summary(o)
  return (
    <>
      <button className="link" onClick={reload}>
        ← All orders
      </button>
      <h3>{o.number}</h3>
      <section className="buyerBills" aria-label="Order documents">
        {!o.invoices.some((d: Row) => d.type === 'TAX_INVOICE') &&
          !['CANCELLED','RECONCILIATION'].includes(o.status) && (
          <>
            <button className="primary full" disabled={busy} onClick={() =>
              run(() => downloadBill('/orders/' + o.id + '/bill/download', 'invoice-' + o.number))}>
              <FileDown size={18}/> Download pro forma invoice
            </button>
            <small>Your tax invoice will appear here once issued.</small>
          </>
        )}
        {o.invoices.map((doc: Row) => (
          <button className={doc.type === 'TAX_INVOICE' ? 'primary full' : 'outline full'}
            key={doc.id} disabled={busy}
            onClick={() => run(() => downloadBill('/invoices/' + doc.id + '/download', doc.number))}>
            <FileDown size={18}/> Download {doc.type === 'TAX_INVOICE' ? 'invoice' : label(doc.type).toLowerCase()}
            <span>{doc.number}</span>
          </button>
        ))}
        <button className="link" disabled={busy} onClick={() => get(o.id)}>
          <RefreshCcw size={14}/> Refresh documents
        </button>
      </section>
      <p>
        {label(o.status)} · {label(o.fulfilmentStatus)} · {label(o.productionStatus)}
      </p>
      {o.items.map((i: Row) => (
        <div className="sum" key={i.id}>
          <div>
            <b>{i.snapshot.name}</b>
            <small>
              {i.snapshot.sku} × {i.quantity}
            </small>
          </div>
          {currency(i.unitPrice * i.quantity)}
        </div>
      ))}
      <div className="bill">
        <b>{s.label}</b>
        {[
          ['Agreed total', o.total],
          ['Cancelled', o.cancelledAmount],
          ['Payment received', o.paid],
          ['Refunded', o.refunded],
          ['Balance remaining', s.due],
        ].map(([k, v]) => (
          <div key={k}>
            <span>{k}</span>
            <b>{currency(v)}</b>
          </div>
        ))}
      </div>
      {o.shipments.map((v: Row) => (
        <p key={v.id}>
          {v.courier} · {v.awb} · {label(v.status)}
        </p>
      ))}
      {s.assisted ? (
        <p className="notice">
          Phone and staff orders are view only. Your payments and remaining balance update here when our
          team records them.
        </p>
      ) : (
        <>
          {s.due > 0 &&
            ['PENDING_PAYMENT', 'CONFIRMED'].includes(o.status) &&
            config.paymentMethods?.includes('ONLINE') &&
            config.razorpayReady !== false && (
              <button
                className="primary full"
                onClick={() =>
                  run(() =>
                    pay(o, false, () => {
                      void api('/orders/' + o.id).then(view)
                    }),
                  )
                }
              >
                Pay {currency(s.due)}
              </button>
            )}
          {!o.items.some((i: Row) => i.snapshot.priceSource === 'SAMPLE') && (
            <button className="outline full" onClick={() => reorder(o.items)}>
              Reorder
            </button>
          )}
        </>
      )}
      {warning}
    </>
  )
}
