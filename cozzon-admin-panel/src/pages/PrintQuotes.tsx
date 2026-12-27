import { useEffect, useState } from 'react'
import { api, rows, text, date, errorMessage, type RecordData } from '../api'
import { useQuery } from '../hooks'
import { useApp } from '../context'
import { useDialogs } from '../components/dialogs'
import { PageHeading, ResourceList, RowButton, Section, Loading, ErrorState, col, statusCol, dateCol } from '../components/ui'

const path = '/admin/print-quotes'
const stages = ['NEW', 'REVIEWING', 'CONTACTED', 'CONFIRMED', 'CLOSED'].map(value => ({
  value, label: value[0] + value.slice(1).toLowerCase()
}))

export function PrintQuotesPage() {
  const dialogs = useDialogs()
  const open = (row: RecordData) => dialogs.open('Custom print quote',
    <QuoteDetails id={text(row.id)} />, {wide:true,subtitle:text(row.name)+' · '+text(row.phone)})
  return <>
    <PageHeading title="Custom print quotes" description="Review artwork and quantities, then contact the buyer to confirm specifications."/>
    <ResourceList path={path} title="Print requests" search="Search name or phone"
      filters={[{key:'status',label:'All statuses',options:stages}]}
      columns={[col('Name','name'),col('Phone','phone'),col('Pieces','total'),statusCol(),dateCol('Received','createdAt',true)]}
      onRow={open} actions={row=><RowButton onClick={()=>open(row)}>Review</RowButton>} />
  </>
}

function QuoteDetails({id}:{id:string}) {
  const result = useQuery<RecordData>(path+'/'+id)
  if (result.error) return <ErrorState message={result.error} onRetry={result.reload}/>
  if (!result.data) return <Loading/>
  return <RequestDetails quote={result.data}/>
}

function QuoteArtwork({url, index}:{url:string;index:number}) {
  const [link, setLink] = useState('')
  const [error, setError] = useState('')
  useEffect(()=>{
    const controller = new AbortController()
    let objectUrl = ''
    api.blob(url,controller.signal).then(blob=>{
      if (controller.signal.aborted) return
      objectUrl = URL.createObjectURL(blob)
      setLink(objectUrl)
    }).catch(e=>{if (!controller.signal.aborted) setError(errorMessage(e))})
    return ()=>{
      controller.abort()
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  },[url])
  if (error) return <div role="alert">{error}</div>
  if (!link) return <Loading/>
  return <a className="printArtwork" href={link} download={'design-'+index} >
    <img src={link} alt={'Design '+index} />
    Download artwork
  </a>
}

function RequestDetails({quote}:{quote:RecordData}) {
  const {notify,invalidate}=useApp()
  const [status,setStatus]=useState(text(quote.status))
  const [notes,setNotes]=useState(text(quote.notes))
  const [saving,setSaving]=useState(false)
  const base=path+'/'+text(quote.id)
  async function save() {
    setSaving(true)
    try {
      await api.mutate('PATCH',base,{status,notes})
      notify('Quote updated')
      invalidate()
    } catch (e) {
      notify(errorMessage(e),'error')
    } finally {
      setSaving(false)
    }
  }
  return <>
    <div className="detail-toolbar">
      <strong>{text(quote.name)}</strong>
      <a className="text-button" href={'tel:'+text(quote.phone)}>{text(quote.phone)}</a>
      <b>{text(quote.total)} pcs</b>
      <small>{date(quote.createdAt,true)}</small>
    </div>
    {rows(quote.designs).map((design,i)=>{
      const products=rows(design.products)
      const subtotal=products.flatMap(p=>rows(p.colours)).flatMap(c=>rows(c.sizes))
        .reduce((sum,s)=>sum+Number(s.quantity),0)
      return <Section key={text(design.artworkId)} title={'Design '+(i+1)+' · '+subtotal+' pcs'}>
        <div className="printRecord">
          <QuoteArtwork url={base+'/artwork/'+text(design.artworkId)+'/download'} index={i+1}/>
          <div>
            {products.map((p,j)=><article key={j}>
              <h3>{text(p.name)} · {text(p.printType)}</h3>
              {!!p.sku && <small>SKU {text(p.sku)}</small>}
              <div className="table-scroll">
                <table>
                  <thead><tr><th>Colour</th><th>Size × quantity</th><th>Pieces</th></tr></thead>
                  <tbody>{rows(p.colours).map(c=>{
                    const sizes=rows(c.sizes)
                    return <tr key={text(c.colour)}>
                      <td>{text(c.colour)}</td>
                      <td>{sizes.map(s=>text(s.size)+' × '+text(s.quantity)).join(', ')}</td>
                      <td>{sizes.reduce((sum,s)=>sum+Number(s.quantity),0)}</td>
                    </tr>
                  })}</tbody>
                </table>
              </div>
            </article>)}
          </div>
        </div>
      </Section>
    })}
    <Section title="Follow-up">
      <form className="action-form" onSubmit={e=>{e.preventDefault();void save()}}>
        <label className="field">Status<select value={status} onChange={e=>setStatus(e.target.value)}>
          {stages.map(s=><option key={s.value} value={s.value}>{s.label}</option>)}
        </select></label>
        <label className="field">Internal notes<textarea maxLength={5000} value={notes} onChange={e=>setNotes(e.target.value)}/></label>
        <button className="button primary" disabled={saving}>{saving?'Saving…':'Save changes'}</button>
      </form>
    </Section>
  </>
}
