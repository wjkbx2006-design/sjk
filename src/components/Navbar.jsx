import { site } from '../data.js'

export default function Navbar() {
  return (
    <header className="navbar">
      <a href="#top" className="logo">{site.title}</a>
      <nav>
        <a href="/boan/">泊岸工作台</a>
        <a href="#projects">作品</a>
        <a href="#about">关于我们</a>
        <a href="#contact">联系</a>
      </nav>
    </header>
  )
}
