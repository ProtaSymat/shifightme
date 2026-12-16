import { useState, type FormEvent } from 'react'
import type { RoomMode } from '../../../shared/protocol'
import { Logo } from '../components/Logo'
import { DiceIcon } from '../components/DiceIcon'
import { Fit } from '../components/Fit'
import fightUrl from '../assets/home/fight.webp'
import sceneUrl from '../assets/home/scene-combat.webp'
import pierreUrl from '../assets/home/pierre.webp'
import ciseauxUrl from '../assets/home/ciseaux.webp'
import crayonUrl from '../assets/home/crayon.webp'
import handUrl from '../assets/hands/humain/pierre.webp'
import './screens.css'
import './home.css'
import { t, tServer } from '../i18n'

interface Props {
  connected: boolean
  error: string | null
  onCreate: (name: string, mode: RoomMode) => void
  onJoin: (code: string, name: string) => void
  onJoinRandom: (name: string) => void
}

const NAME_KEY = 'shifightme:name'

export function Home({ connected, error, onCreate, onJoin, onJoinRandom }: Props) {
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
    <div className="notebook home-page">
      <Fit>
        <main className="home">
          <section className="home-left">
            <div className="home-brand home-enter">
              <Logo />
            </div>
            <p className="tagline home-enter" style={{ animationDelay: '0.15s' }}>
              {t('home.tagline')}
            </p>

            <div className="home-duel" aria-hidden>
              <img src={pierreUrl} alt="" className="home-duel-me" loading="lazy" />
              <img src={ciseauxUrl} alt="" className="home-duel-them" loading="lazy" />
              <span className="home-duel-vs">VS</span>
              <img src={crayonUrl} alt="" className="home-duel-ground" loading="lazy" />
            </div>

            <section className="label-card home-card home-enter" style={{ animationDelay: '0.25s' }}>
              <label className="name-row">
                <span>{t('home.name')}</span>
                <input className="field" value={name} maxLength={16} onChange={(e) => setName(e.target.value)} placeholder={t('home.namePlaceholder')} />
              </label>

              <div className="home-create">
                <button
                  className="btn btn-yellow home-create-duel"
                  disabled={!connected}
                  onClick={() => {
                    rememberName()
                    onCreate(name, 'duel')
                  }}
                >
                  {t('home.create')}
                </button>
                <button
                  className="btn btn-pink home-create-tournament"
                  disabled={!connected}
                  onClick={() => {
                    rememberName()
                    onCreate(name, 'tournament')
                  }}
                >
                  {t('home.tournament')}
                  <small>{t('home.tournamentHint')}</small>
                </button>
              </div>

              <div className="home-or">
                <span>{t('home.orJoin')}</span>
              </div>

              <form className="join-row" onSubmit={join}>
                <input
                  className="code-input"
                  value={code}
                  maxLength={4}
                  onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                  placeholder="CODE"
                  aria-label={t('home.code')}
                />
                <button type="submit" className="btn btn-outline" disabled={!connected || code.trim().length !== 4}>
                  {t('home.join')}
                </button>
              </form>

              <button
                className="btn btn-teal home-random"
                disabled={!connected}
                onClick={() => {
                  rememberName()
                  onJoinRandom(name)
                }}
              >
                <DiceIcon className="home-random-dice" />
                <span className="home-random-long">{t('home.random')}</span>
                <span className="home-random-short">{t('home.randomShort')}</span>
              </button>

              {(!connected || error) && (
                <div className="home-status">
                  {!connected && <p className="muted">{t('home.connecting')}</p>}
                  {error && <p className="error">{tServer(error)}</p>}
                </div>
              )}
            </section>
          </section>

          <figure className="home-polaroid home-enter" style={{ animationDelay: '0.3s' }}>
            <span className="home-polaroid-tape" aria-hidden />
            <img src={fightUrl} alt={t('home.photoAlt')} loading="lazy" />
          </figure>

          <ol className="home-steps home-enter" style={{ animationDelay: '0.35s' }} aria-label={t('home.how')}>
            <li>
              <span className="home-step-art home-step-hand" aria-hidden style={{ backgroundImage: `url(${handUrl})` }} />
              <div>
                <h2>
                  <span>1.</span> {t('home.step1Title')}
                </h2>
                <p>{t('home.step1Text')}</p>
              </div>
            </li>
            <li>
              <span className="home-step-art" aria-hidden>
                <span className="home-step-star">{t('home.bonusTag')}</span>
              </span>
              <div>
                <h2>
                  <span>2.</span> {t('home.step2Title')}
                </h2>
                <p>{t('home.step2Text')}</p>
              </div>
            </li>
            <li>
              <img className="home-step-art home-step-scene" src={sceneUrl} alt="" loading="lazy" />
              <div>
                <h2>
                  <span>3.</span> {t('home.step3Title')}
                </h2>
                <p>{t('home.step3Text')}</p>
              </div>
            </li>
          </ol>
        </main>
      </Fit>
    </div>
  )
}
