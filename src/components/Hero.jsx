import { site } from '../data.js'

export default function Hero() {
  return (
    <section id="top" className="hero">
      <h1>{site.tagline}</h1>
      <p>{site.intro}</p>
      <div style={{ display: 'flex', gap: '0.8rem', flexWrap: 'wrap', justifyContent: 'center' }}>
        <a href="/boan/" className="btn">进入泊岸工作台 →</a>
        <a href="#projects" className="btn" style={{ background: 'transparent', border: '1px solid rgba(255,255,255,0.25)' }}>查看作品 ↓</a>
      </div>
    </section>
  )
}
