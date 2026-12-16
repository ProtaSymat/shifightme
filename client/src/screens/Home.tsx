import { useState, type FormEvent } from 'react'
import type { RoomMode } from '../../../shared/protocol'
import { Logo } from '../components/Logo'
import './screens.css'
import { t, tServer } from '../i18n'
import { Rich } from '../i18n/Rich'
import { Fit } from '../components/Fit'

interface Props {
  connected: boolean
  error: string | null
  onCreate: (name: string, mode: RoomMode) => void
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
      <Fit>
        <main className="home">
          <Logo />
          <p className="tagline home-enter" style={{ animationDelay: '0.15s' }}>
            {t('home.tagline')}
          </p>

          <section className="label-card home-card home-enter" style={{ animationDelay: '0.25s' }}>
            <label className="name-row">
              <span>{t('home.name')}</span>
              <input className="field" value={name} maxLength={16} onChange={(e) => setName(e.target.value)} placeholder={t('home.namePlaceholder')} />
            </label>

            <div className="home-actions">
              <div className="create-col">
                <button
                  className="btn btn-yellow"
                  disabled={!connected}
                  onClick={() => {
                    rememberName()
                    onCreate(name, 'duel')
                  }}
                >
                  {t('home.create')}
                </button>
                <button
                  className="btn btn-pink btn-small"
                  disabled={!connected}
                  onClick={() => {
                    rememberName()
                    onCreate(name, 'tournament')
                  }}
                >
                  {t('home.createTournament')}
                </button>
              </div>

              <span className="home-or">{t('home.or')}</span>

              <form className="join-row" onSubmit={join}>
                <input
                  className="code-input"
                  value={code}
                  maxLength={4}
                  onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                  placeholder="CODE"
                  aria-label={t('home.code')}
                />
                <button type="submit" className="btn btn-teal" disabled={!connected || code.trim().length !== 4}>
                  {t('home.join')}
                </button>
              </form>
            </div>

            {(!connected || error) && (
              <div className="home-status">
                {!connected && <p className="muted">{t('home.connecting')}</p>}
                {error && <p className="error">{tServer(error)}</p>}
              </div>
            )}
          </section>

          <ol className="home-steps home-enter" style={{ animationDelay: '0.35s' }} aria-label={t('home.how')}>
            <li>
              <span>
                <Rich k="home.step1" />
              </span>
            </li>
            <li>
              <span>
                <Rich k="home.step2" />
              </span>
            </li>
            <li>
              <span>
                <Rich k="home.step3" />
              </span>
            </li>
          </ol>
        </main>
      </Fit>
    </div>
  )
}
