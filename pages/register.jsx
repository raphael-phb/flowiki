import { useState, useEffect } from 'react'
import Head from 'next/head'
import { useRouter } from 'next/router'
import supabaseClient from '../lib/supabaseClient'

const CLAY = '#B8623A'
const SAGE = '#6B8F68'
const SAGE_SOFT = '#E8F0E7'
const INK = '#1E1C18'
const INK_3 = '#9B9790'
const PARCH = '#FAF8F4'
const WHITE = '#FFFFFF'
const LINE = 'rgba(184,98,58,0.15)'

export default function Register() {
  const router = useRouter()
  const [prenom, setPrenom] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [passwordConfirm, setPasswordConfirm] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  useEffect(() => {
    supabaseClient.auth.getSession().then(({ data: { session } }) => {
      if (session) router.push('/')
    })
  }, [])

  async function handleRegister(e) {
    e.preventDefault()
    setError('')

    if (password !== passwordConfirm) {
      return setError('Les mots de passe ne correspondent pas.')
    }
    if (password.length < 6) {
      return setError('Le mot de passe doit contenir au moins 6 caractères.')
    }

    setLoading(true)

    const { data, error: authError } = await supabaseClient.auth.signUp({
      email,
      password,
      options: { data: { prenom } }
    })

    if (authError) {
      setError(authError.message)
      setLoading(false)
      return
    }

    if (data.session) {
      // Connexion immédiate (pas de confirmation email)
      router.push('/')
    } else {
      // Email de confirmation envoyé
      setSuccess('Compte créé ! Vérifiez votre email pour confirmer votre inscription, puis connectez-vous.')
      setLoading(false)
    }
  }

  return (
    <>
      <Head>
        <title>Flowiki — Créer un compte</title>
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

          {success ? (
            <div style={{
              background: SAGE_SOFT,
              border: `0.5px solid rgba(107,143,104,0.35)`,
              borderRadius: 12, padding: '24px',
              textAlign: 'center'
            }}>
              <div style={{ fontSize: 28, marginBottom: 12 }}>✓</div>
              <p style={{ color: '#3A5E38', fontSize: 14, lineHeight: 1.6, margin: '0 0 16px' }}>{success}</p>
              <a href="/login" style={{
                display: 'inline-block',
                padding: '10px 22px',
                background: SAGE, color: WHITE,
                borderRadius: 7, textDecoration: 'none',
                fontFamily: "'DM Sans', sans-serif",
                fontSize: 13, fontWeight: 500
              }}>Se connecter</a>
            </div>
          ) : (
            <div style={{
              background: WHITE,
              border: `0.5px solid ${LINE}`,
              borderRadius: 14, padding: '28px 26px'
            }}>
              <h2 style={{
                fontFamily: "'Cormorant Garamond', serif",
                fontSize: 21, fontWeight: 500, color: INK,
                margin: '0 0 22px'
              }}>Créer un compte</h2>

              <form onSubmit={handleRegister}>
                <div style={{ marginBottom: 14 }}>
                  <label style={lStyle}>Prénom</label>
                  <input
                    type="text"
                    value={prenom}
                    onChange={e => setPrenom(e.target.value)}
                    required
                    style={iStyle}
                    placeholder="Sophie"
                    autoComplete="given-name"
                  />
                </div>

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

                <div style={{ marginBottom: 14 }}>
                  <label style={lStyle}>Mot de passe</label>
                  <input
                    type="password"
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    required
                    style={iStyle}
                    placeholder="Minimum 6 caractères"
                    autoComplete="new-password"
                  />
                </div>

                <div style={{ marginBottom: 20 }}>
                  <label style={lStyle}>Confirmer le mot de passe</label>
                  <input
                    type="password"
                    value={passwordConfirm}
                    onChange={e => setPasswordConfirm(e.target.value)}
                    required
                    style={iStyle}
                    placeholder="••••••••"
                    autoComplete="new-password"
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
                  {loading ? 'Création en cours...' : 'Créer mon compte'}
                </button>
              </form>
            </div>
          )}

          <p style={{ textAlign: 'center', marginTop: 18, fontSize: 13, color: INK_3 }}>
            Déjà un compte ?{' '}
            <a href="/login" style={{ color: CLAY, textDecoration: 'none', fontWeight: 500 }}>
              Se connecter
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
