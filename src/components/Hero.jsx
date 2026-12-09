import { site } from '../data.js'

export default function Hero() {
  return (
    <section id="top" className="hero">
      <h1>{site.tagline}</h1>
      <p>{site.intro}</p>
      <a href="#projects" className="btn">查看作品 ↓</a>
    </section>
  )
}
