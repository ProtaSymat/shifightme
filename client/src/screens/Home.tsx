import { useState, type FormEvent } from 'react'
import { Logo } from '../components/Logo'
import './screens.css'

interface Props {
  connected: boolean
  error: string | null
  onCreate: (name: string) => void
  onJoin: (code: string, name: string) => void
}

const NAME_KEY = 'shifightme:name'

export function Home({ connected, error, onCreate, onJoin }: Props) {
  const [name, setName] = useState(() => localStorage.getItem(NAME_KEY) ?? '')
  const [code, setCode] = useState(() => new URLSearchParams(location.search).get('room')?.toUpperCase() ?? '')

  const rememberName = () => localStorage.setItem(NAME_KEY, name.trim())

  const join = (e: FormEvent) => {
    e.preventDefault()
    if (code.trim().length !== 4) return
    rememberName()
    onJoin(code.trim(), name)
  }

  return (
    <div className="notebook">
      <main className="home">
        <Logo />
        <p className="tagline">Pierre, feuille, ciseaux… puis bagarre dans la marge !</p>

        <div className="home-grid">
          <section className="label-card home-card">
            <label className="name-row">
              <span>Nom :</span>
              <input
                className="field"
                value={name}
                maxLength={16}
                onChange={(e) => setName(e.target.value)}
                placeholder="ton prénom"
              />
            </label>

            <div className="home-actions">
              <button
                className="btn btn-yellow"
                disabled={!connected}
                onClick={() => {
                  rememberName()
                  onCreate(name)
                }}
              >
                Créer une salle
              </button>

              <span className="home-or">ou</span>

              <form className="join-row" onSubmit={join}>
                <input
                  className="code-input"
                  value={code}
                  maxLength={4}
                  onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                  placeholder="CODE"
                  aria-label="Code de la salle"
                />
                <button type="submit" className="btn btn-teal" disabled={!connected || code.trim().length !== 4}>
                  Rejoindre
                </button>
              </form>
            </div>

            {!connected && <p className="muted">Connexion au serveur…</p>}
            {error && <p className="error">{error}</p>}
          </section>

          <aside className="sticky home-rules">
            <strong>Comment on joue ?</strong>
            <ol>
              <li>Chifoumi : le premier à 2 manches gagne.</li>
              <li>Le gagnant reçoit un <em>bon point</em> : une ult en plus.</li>
              <li>Combat sur la feuille : pousse l’autre hors des crayons !</li>
            </ol>
          </aside>
        </div>
      </main>
    </div>
  )
}
