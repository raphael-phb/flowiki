import { useState, useEffect } from 'react'
import Head from 'next/head'
import { useRouter } from 'next/router'
import supabaseClient from '../lib/supabaseClient'

const CLAY = '#B8623A'
const INK = '#1E1C18'
const INK_3 = '#9B9790'
const PARCH = '#FAF8F4'
const WHITE = '#FFFFFF'
const LINE = 'rgba(184,98,58,0.15)'

export default function Login() {
  const router = useRouter()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    supabaseClient.auth.getSession().then(({ data: { session } }) => {
      if (session) router.push('/')
    })
  }, [])

  async function handleLogin(e) {
    e.preventDefault()
    setLoading(true)
    setError('')
    const { error: authError } = await supabaseClient.auth.signInWithPassword({ email, password })
    if (authError) {
      setError(authError.message === 'Invalid login credentials'
        ? 'Email ou mot de passe incorrect.'
        : authError.message)
      setLoading(false)
    } else {
      router.push('/')
    }
  }

  return (
    <>
      <Head>
        <title>Flowiki — Connexion</title>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,400;0,500;1,400&family=DM+Sans:opsz,wght@9..40,300;9..40,400;9..40,500&display=swap" rel="stylesheet" />
        <style>{`* { box-sizing: border-box; }`}</style>
      </Head>

      <div style={{
        fontFamily: "'DM Sans', sans-serif",
        background: PARCH,
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '20px'
      }}>
        <div style={{ width: '100%', maxWidth: 420 }}>

          {/* Logo */}
          <div style={{ textAlign: 'center', marginBottom: 36 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10, marginBottom: 8 }}>
              <div style={{
                width: 38, height: 38, background: CLAY, borderRadius: 10,
                display: 'flex', alignItems: 'center', justifyContent: 'center'
              }}>
                <svg width="18" height="18" viewBox="0 0 16 16" fill="none">
                  <path d="M8 2C8 2 5 4.5 5 8C5 11.5 8 14 8 14C8 14 11 11.5 11 8C11 4.5 8 2 8 2Z" stroke="white" strokeWidth="1.1" fill="none"/>
                  <line x1="8" y1="4.5" x2="8" y2="11.5" stroke="white" strokeWidth="1"/>
                  <line x1="6" y1="8" x2="10" y2="8" stroke="white" strokeWidth="1"/>
                </svg>
              </div>
              <span style={{
                fontFamily: "'Cormorant Garamond', serif",
                fontSize: 28, fontWeight: 500, color: INK
              }}>Flowiki</span>
            </div>
            <p style={{ fontSize: 13, color: INK_3, margin: 0 }}>Notes cliniques & emails patients</p>
          </div>

          {/* Carte formulaire */}
          <div style={{
            background: WHITE,
            border: `0.5px solid ${LINE}`,
            borderRadius: 14, padding: '28px 26px'
          }}>
            <h2 style={{
              fontFamily: "'Cormorant Garamond', serif",
              fontSize: 21, fontWeight: 500, color: INK,
              margin: '0 0 22px'
            }}>Connexion</h2>

            <form onSubmit={handleLogin}>
              <div style={{ marginBottom: 14 }}>
                <label style={lStyle}>Email</label>
                <input
                  type="email"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  required
                  style={iStyle}
                  placeholder="sophie@cabinet.fr"
                  autoComplete="email"
                />
              </div>

              <div style={{ marginBottom: 20 }}>
                <label style={lStyle}>Mot de passe</label>
                <input
                  type="password"
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  required
                  style={iStyle}
                  placeholder="••••••••"
                  autoComplete="current-password"
                />
              </div>

              {error && (
                <div style={{
                  padding: '10px 13px',
                  background: '#FCEBEB',
                  border: '0.5px solid #F7C1C1',
                  borderRadius: 7, color: '#791F1F',
                  fontSize: 13, marginBottom: 16
                }}>{error}</div>
              )}

              <button
                type="submit"
                disabled={loading}
                style={{
                  width: '100%', padding: '13px',
                  background: CLAY, color: WHITE,
                  border: 'none', borderRadius: 8,
                  fontFamily: "'DM Sans', sans-serif",
                  fontSize: 14, fontWeight: 500,
                  cursor: loading ? 'not-allowed' : 'pointer',
                  opacity: loading ? 0.7 : 1,
                  minHeight: 48
                }}
              >
                {loading ? 'Connexion en cours...' : 'Se connecter'}
              </button>
            </form>
          </div>

          <p style={{ textAlign: 'center', marginTop: 18, fontSize: 13, color: INK_3 }}>
            Pas encore de compte ?{' '}
            <a href="/register" style={{ color: CLAY, textDecoration: 'none', fontWeight: 500 }}>
              Créer un compte
            </a>
          </p>
        </div>
      </div>
    </>
  )
}

const lStyle = {
  display: 'block', fontSize: 11,
  textTransform: 'uppercase',
  letterSpacing: '0.05em',
  color: INK_3, marginBottom: 5, fontWeight: 500
}

const iStyle = {
  width: '100%',
  background: PARCH,
  border: `0.5px solid rgba(184,98,58,0.2)`,
  borderRadius: 7, padding: '10px 12px',
  fontFamily: "'DM Sans', sans-serif",
  fontSize: 14, color: INK, outline: 'none'
}
