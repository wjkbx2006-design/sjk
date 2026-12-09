import { site } from '../data.js'

export default function Contact() {
  return (
    <section id="contact" className="section contact">
      <h2>联系我们</h2>
      <p>有合作想法或者只是想打个招呼？欢迎来信。</p>
      <a href={`mailto:${site.email}`} className="btn">{site.email}</a>
      <footer>© {new Date().getFullYear()} {site.title}</footer>
    </section>
  )
}
