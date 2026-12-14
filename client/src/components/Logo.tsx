import logoUrl from '../assets/logo-chifoumi.png'
import './Logo.css'

export function Logo() {
  return (
    <h1 className="logo">
      <img src={logoUrl} alt="Chifoumi" className="logo-img" draggable={false} />
    </h1>
  )
}
