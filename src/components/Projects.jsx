import { useState } from 'react'
import { projects } from '../data.js'

export default function Projects() {
  const allTags = ['全部', ...new Set(projects.flatMap((p) => p.tags))]
  const [active, setActive] = useState('全部')
  const shown = active === '全部' ? projects : projects.filter((p) => p.tags.includes(active))

  return (
    <section id="projects" className="section">
      <h2>作品</h2>
      <div className="filters">
        {allTags.map((tag) => (
          <button
            key={tag}
            className={tag === active ? 'filter active' : 'filter'}
            onClick={() => setActive(tag)}
          >
            {tag}
          </button>
        ))}
      </div>
      <div className="grid">
        {shown.map((p) => (
          <a key={p.title} href={p.link} className="card" target="_blank" rel="noreferrer">
            <img src={p.image} alt={p.title} loading="lazy" />
            <div className="card-body">
              <h3>{p.title}</h3>
              <p>{p.description}</p>
              <div className="card-meta">
                <span>{p.tags.map((t) => `#${t}`).join(' ')}</span>
                <span>{p.author}</span>
              </div>
            </div>
          </a>
        ))}
      </div>
    </section>
  )
}
