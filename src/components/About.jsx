import { members } from '../data.js'

export default function About() {
  return (
    <section id="about" className="section alt">
      <h2>关于我们</h2>
      <div className="members">
        {members.map((m) => (
          <div key={m.name} className="member">
            <div className="avatar">{m.avatar}</div>
            <h3>{m.name}</h3>
            <p className="role">{m.role}</p>
            <p>{m.bio}</p>
            <a href={m.github} target="_blank" rel="noreferrer">GitHub →</a>
          </div>
        ))}
      </div>
    </section>
  )
}
