import { Panel } from '@/components/site/Panel'
import { useData } from '@/data/context'
import { dateParts, fmtDay } from '@/lib/format'
import { safeUrl } from '@/lib/game'
import { newsText } from '@/lib/news'
import { usePageTitle } from '@/lib/pageTitle'
import { NotFound } from './NotFound'

// A news item on this site: headline, image and the SHL's own intro, with the full article on shl.se
export function NyheterPage({ id }: { id: string }) {
  const { core } = useData()
  const news = (core.news || []).map(newsText)
  const n = news.find((x) => x.id === id)
  usePageTitle(n?.title, { phone: false })
  if (!n) return <NotFound msg="Nyheten finns inte längre bland de senaste nyheterna." />
  const url = safeUrl(n.url), others = news.filter((x) => x.id !== id)
  return (
    <div className="news-page">
      <article className="panel narticle">
        {n.img && <img className="narticle-img" src={n.img} alt="" />}
        <div className="narticle-body">
          <span className="mini-lbl">{n.label ? `${n.label} · ` : ''}{fmtDay(n.date)} {dateParts(n.date).y}</span>
          <h1 translate="no" lang={n.lang}>{n.title}</h1>
          <p className="narticle-intro" translate="no" lang={n.lang}>{n.intro}</p>
          {url && <a className="btn" href={url} target="_blank" rel="noopener">Läs på shl.se</a>}
        </div>
      </article>
      {others.length > 0 && (
        <Panel title="Fler nyheter">
          <div className="nlist">
            {others.map((o) => (
              <a key={o.id} className="nitem" href={`/nyheter/${encodeURIComponent(o.id)}`}>
                {o.img ? <img src={o.img} alt="" loading="lazy" /> : <span />}
                <span><span className="mini-lbl">{fmtDay(o.date)}</span><b translate="no" lang={o.lang}>{o.title}</b></span>
              </a>
            ))}
          </div>
        </Panel>
      )}
    </div>
  )
}
