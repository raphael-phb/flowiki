import { useState, useRef, useEffect } from 'react'
import Head from 'next/head'
import { useRouter } from 'next/router'
import supabaseClient from '../lib/supabaseClient'

export default function Home() {
  const router = useRouter()

  // Auth
  const [user, setUser] = useState(null)
  const [authLoading, setAuthLoading] = useState(true)

  // Settings
  const [settings, setSettings] = useState({
    praticienNom: '', ecole: 'MTC classique',
    emailFrom: '', signature: '',
    tutoiement: false, lienReservation: ''
  })
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [settingsSaved, setSettingsSaved] = useState(false)

  // Form
  const [prenom, setPrenom] = useState('')
  const [email, setEmail] = useState('')
  const [notes, setNotes] = useState('')
  const [mode, setMode] = useState('text')

  // Autocomplete patients
  const [suggestions, setSuggestions] = useState([])
  const [showSuggestions, setShowSuggestions] = useState(false)

  // Dictée vocale (Mistral Audio)
  const [isRecording, setIsRecording] = useState(false)
  const [transcript, setTranscript] = useState('')
  const [transcribing, setTranscribing] = useState(false)
  const [recStatus, setRecStatus] = useState('Clique pour dicter — parle naturellement')
  const mediaRecorderRef = useRef(null)
  const audioChunksRef = useRef([])

  // Generation
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  // Results
  const [results, setResults] = useState(null)
  const [copied, setCopied] = useState({})

  // Send
  const [sending, setSending] = useState(false)
  const [sent, setSent] = useState(false)

  // ── Auth ──────────────────────────────────────────────────────────────────────
  useEffect(() => {
    supabaseClient.auth.getSession().then(({ data: { session } }) => {
      if (!session) {
        router.push('/login')
      } else {
        setUser(session.user)
        setAuthLoading(false)
      }
    })

    const { data: { subscription } } = supabaseClient.auth.onAuthStateChange((_, session) => {
      if (!session) {
        router.push('/login')
      } else {
        setUser(session.user)
      }
    })

    return () => subscription.unsubscribe()
  }, [])

  // ── Chargement settings ───────────────────────────────────────────────────────
  useEffect(() => {
    const s = localStorage.getItem('flowiki_settings')
    if (s) setSettings(JSON.parse(s))
    else setSettingsOpen(true)
  }, [])

  // ── Autocomplétion patients (debounce 300ms) ──────────────────────────────────
  useEffect(() => {
    if (prenom.length < 2 || !user) {
      setSuggestions([])
      return
    }
    const timer = setTimeout(async () => {
      const { data } = await supabaseClient
        .from('patients')
        .select('prenom, email')
        .ilike('prenom', `${prenom}%`)
        .limit(5)
      setSuggestions(data || [])
      if (data && data.length > 0) setShowSuggestions(true)
    }, 300)
    return () => clearTimeout(timer)
  }, [prenom, user])

  // ── Handlers ─────────────────────────────────────────────────────────────────
  function saveSettings() {
    localStorage.setItem('flowiki_settings', JSON.stringify(settings))
    setSettingsSaved(true)
    setTimeout(() => { setSettingsSaved(false); setSettingsOpen(false) }, 1400)
  }

  async function logout() {
    await supabaseClient.auth.signOut()
    router.push('/login')
  }

  function selectSuggestion(s) {
    setPrenom(s.prenom)
    setEmail(s.email)
    setShowSuggestions(false)
    setSuggestions([])
  }

  // ── Dictée vocale Mistral Audio ──────────────────────────────────────────────
  async function toggleRecording() {
    if (isRecording) {
      mediaRecorderRef.current?.stop()
      return
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const mediaRecorder = new MediaRecorder(stream)
      audioChunksRef.current = []

      mediaRecorder.ondataavailable = (e) => {
        if (e.data.size > 0) audioChunksRef.current.push(e.data)
      }

      mediaRecorder.onstart = () => {
        setIsRecording(true)
        setRecStatus('Enregistrement en cours — parle naturellement...')
        setError('')
      }

      mediaRecorder.onstop = async () => {
        setIsRecording(false)
        stream.getTracks().forEach(t => t.stop())

        const blob = new Blob(audioChunksRef.current, { type: 'audio/webm' })
        setTranscribing(true)
        setRecStatus('Transcription en cours...')

        try {
          const formData = new FormData()
          formData.append('audio', blob, 'recording.webm')

          const r = await fetch('/api/transcribe', { method: 'POST', body: formData })
          const d = await r.json()
          if (!r.ok) throw new Error(d.error || 'Erreur de transcription')
          setTranscript(d.text)
          setRecStatus('Dictée terminée — clique pour recommencer')
        } catch (e) {
          setError(`Transcription échouée : ${e.message}`)
          setRecStatus('Clique pour dicter — parle naturellement')
        } finally {
          setTranscribing(false)
        }
      }

      mediaRecorderRef.current = mediaRecorder
      setTranscript('')
      mediaRecorder.start()
    } catch {
      setError("Impossible d'accéder au microphone. Vérifiez les permissions.")
    }
  }

  // ── Sujet email dynamique ─────────────────────────────────────────────────────
  function getEmailSubject() {
    const dateStr = new Intl.DateTimeFormat('fr-FR', {
      day: 'numeric', month: 'long', year: 'numeric'
    }).format(new Date())
    return settings.tutoiement
      ? `${prenom}, un mot suite à ta séance du ${dateStr}`
      : `${prenom}, un mot suite à votre séance du ${dateStr}`
  }

  // ── Génération ────────────────────────────────────────────────────────────────
  async function generate() {
    const finalNotes = mode === 'voice' ? transcript : notes
    if (!prenom.trim()) return setError('Prénom du patient requis.')
    if (!email.trim() || !email.includes('@')) return setError('Email patient invalide.')
    if (!finalNotes.trim() || finalNotes.length < 20) return setError('Décris la séance — quelques lignes suffisent.')

    setLoading(true)
    setError('')

    try {
      const { data: { session } } = await supabaseClient.auth.getSession()
      const token = session?.access_token

      const r = await fetch('/api/generate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          prenom: prenom.trim(),
          email: email.trim(),
          notesLibres: finalNotes.trim(),
          ecole: settings.ecole,
          praticienNom: settings.praticienNom,
          signature: settings.signature || settings.praticienNom,
          tutoiement: settings.tutoiement || false,
          lienReservation: settings.lienReservation || ''
        })
      })

      const d = await r.json()
      if (!r.ok) throw new Error(d.error || 'Erreur serveur')
      setResults(d)
    } catch (e) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }

  // ── Envoi email ───────────────────────────────────────────────────────────────
  async function sendEmail() {
    const { data: { session } } = await supabaseClient.auth.getSession()
    const token = session?.access_token
    setSending(true)
    try {
      const r = await fetch('/api/send-email', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          to: email,
          subject: getEmailSubject(),
          body: results.emailPatient
        })
      })
      if (!r.ok) throw new Error()
      setSent(true)
    } catch {
      setError("Erreur d'envoi. Vérifie ta clé Resend dans .env")
    } finally {
      setSending(false)
    }
  }

  function copyText(key, text) {
    navigator.clipboard.writeText(text).then(() => {
      setCopied(c => ({ ...c, [key]: true }))
      setTimeout(() => setCopied(c => ({ ...c, [key]: false })), 1800)
    })
  }

  function reset() {
    setResults(null)
    setPrenom('')
    setEmail('')
    setNotes('')
    setTranscript('')
    setRecStatus('Clique pour dicter — parle naturellement')
    setError('')
    setSent(false)
  }

  // ── Écran de chargement auth ──────────────────────────────────────────────────
  if (authLoading) {
    return (
      <div style={{
        fontFamily: "'DM Sans', sans-serif",
        background: PARCH, minHeight: '100vh',
        display: 'flex', alignItems: 'center', justifyContent: 'center'
      }}>
        <div style={{ color: INK_3, fontSize: 14 }}>Chargement…</div>
      </div>
    )
  }

  // ── Rendu principal ───────────────────────────────────────────────────────────
  return (
    <>
      <Head>
        <title>Flowiki</title>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,400;0,500;1,400&family=DM+Sans:opsz,wght@9..40,300;9..40,400;9..40,500&display=swap" rel="stylesheet" />
        <style>{`
          * { box-sizing: border-box; }
          @keyframes spin { to { transform: rotate(360deg); } }
          @media (max-width: 640px) {
            .settings-grid { grid-template-columns: 1fr !important; }
            .patient-row { grid-template-columns: 1fr !important; }
            .btn-row { flex-direction: column !important; }
            .btn-row button { width: 100% !important; }
          }
        `}</style>
      </Head>

      <div style={s.page}>
        {/* HEADER */}
        <div style={s.header}>
          <div style={s.brand}>
            <div style={s.brandMark}>
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
                <path d="M8 2C8 2 5 4.5 5 8C5 11.5 8 14 8 14C8 14 11 11.5 11 8C11 4.5 8 2 8 2Z" stroke="white" strokeWidth="1.1" fill="none"/>
                <line x1="8" y1="4.5" x2="8" y2="11.5" stroke="white" strokeWidth="1"/>
                <line x1="6" y1="8" x2="10" y2="8" stroke="white" strokeWidth="1"/>
              </svg>
            </div>
            <span style={s.brandName}>Flowiki</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <button style={s.settingsBtn} onClick={() => setSettingsOpen(o => !o)} title="Paramètres">
              <svg width="15" height="15" viewBox="0 0 16 16" fill="none">
                <circle cx="8" cy="8" r="2.5" stroke="#9B9790" strokeWidth="1.1"/>
                <path d="M8 1.5V3M8 13V14.5M1.5 8H3M13 8H14.5M3.4 3.4L4.5 4.5M11.5 11.5L12.6 12.6M3.4 12.6L4.5 11.5M11.5 4.5L12.6 3.4" stroke="#9B9790" strokeWidth="1.1" strokeLinecap="round"/>
              </svg>
            </button>
            <button style={s.logoutBtn} onClick={logout} title="Se déconnecter">
              <svg width="14" height="14" viewBox="0 0 16 16" fill="none">
                <path d="M6 2H3C2.4 2 2 2.4 2 3V13C2 13.6 2.4 14 3 14H6" stroke="#9B9790" strokeWidth="1.1" strokeLinecap="round"/>
                <path d="M11 5L14 8L11 11M14 8H6" stroke="#9B9790" strokeWidth="1.1" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
            </button>
          </div>
        </div>

        <div style={s.wrap}>

          {/* SETTINGS PANEL */}
          {settingsOpen && (
            <div style={s.settingsPanel}>
              <div style={s.settingsTitle}>Paramètres du cabinet — à remplir une seule fois</div>
              <div className="settings-grid" style={s.settingsGrid}>
                <div>
                  <label style={s.slabel}>Votre nom / prénom</label>
                  <input style={s.sinput} value={settings.praticienNom}
                    onChange={e => setSettings(p => ({...p, praticienNom: e.target.value}))}
                    placeholder="Dr. Sophie Martin" />
                </div>
                <div>
                  <label style={s.slabel}>École de pratique</label>
                  <select style={s.sinput} value={settings.ecole}
                    onChange={e => setSettings(p => ({...p, ecole: e.target.value}))}>
                    <option value="MTC classique">MTC classique (TCM)</option>
                    <option value="MTC japonaise">MTC japonaise</option>
                    <option value="Worsley 5 éléments">Worsley — 5 éléments</option>
                    <option value="Auriculothérapie">Auriculothérapie</option>
                  </select>
                </div>
                <div>
                  <label style={s.slabel}>Signature email</label>
                  <input style={s.sinput} value={settings.signature}
                    onChange={e => setSettings(p => ({...p, signature: e.target.value}))}
                    placeholder="Sophie Martin, acupunctrice" />
                </div>
                <div>
                  <label style={s.slabel}>Tutoiement / Vouvoiement</label>
                  <select style={s.sinput} value={settings.tutoiement ? 'tu' : 'vous'}
                    onChange={e => setSettings(p => ({...p, tutoiement: e.target.value === 'tu'}))}>
                    <option value="vous">Vouvoiement (Vous)</option>
                    <option value="tu">Tutoiement (Tu)</option>
                  </select>
                </div>
                <div style={{ gridColumn: '1 / -1' }}>
                  <label style={s.slabel}>Lien de réservation</label>
                  <input style={s.sinput} value={settings.lienReservation}
                    onChange={e => setSettings(p => ({...p, lienReservation: e.target.value}))}
                    placeholder="https://www.doctolib.fr/... ou numéro de téléphone" />
                </div>
              </div>
              <div style={{display:'flex', alignItems:'center', gap:12, marginTop:16}}>
                <button style={s.sSave} onClick={saveSettings}>Enregistrer</button>
                {settingsSaved && <span style={{fontSize:12, color:'#6B8F68'}}>Paramètres sauvegardés</span>}
              </div>
            </div>
          )}

          {/* FORM */}
          {!results && (
            <div>
              {/* Ligne patient avec autocomplétion */}
              <div className="patient-row" style={s.patientRow}>
                <div style={{ position: 'relative' }}>
                  <label style={s.label}>Prénom du patient</label>
                  <input
                    style={s.input}
                    value={prenom}
                    onChange={e => { setPrenom(e.target.value); setShowSuggestions(true) }}
                    onBlur={() => setTimeout(() => setShowSuggestions(false), 160)}
                    placeholder="Marie"
                    autoComplete="off"
                  />
                  {showSuggestions && suggestions.length > 0 && (
                    <div style={s.autocompleteBox}>
                      {suggestions.map((sug, i) => (
                        <div
                          key={i}
                          style={s.autocompleteItem}
                          onMouseDown={() => selectSuggestion(sug)}
                        >
                          <span style={{ fontWeight: 500 }}>{sug.prenom}</span>
                          <span style={{ fontSize: 12, color: INK_3, marginLeft: 8 }}>{sug.email}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
                <div>
                  <label style={s.label}>Email du patient</label>
                  <input style={s.input} type="email" value={email}
                    onChange={e => setEmail(e.target.value)} placeholder="marie@email.com" />
                </div>
              </div>

              {/* Zone notes / dictée */}
              <div style={s.inputZone}>
                <div style={s.modeBar}>
                  <button style={{...s.modeBtn, ...(mode==='text' ? s.modeBtnActive : {})}}
                    onClick={() => setMode('text')}>
                    Notes libres
                  </button>
                  <button style={{...s.modeBtn, ...(mode==='voice' ? s.modeBtnActive : {})}}
                    onClick={() => setMode('voice')}>
                    Dictée vocale
                  </button>
                </div>

                {mode === 'text' && (
                  <textarea style={s.mainArea} value={notes}
                    onChange={e => setNotes(e.target.value)}
                    placeholder={`Décris librement la séance : ce que tu as observé (pouls, langue, terrain…), les points choisis et pourquoi, l'évolution du patient, tes conseils…\n\nExemple : Marie, suite lombalgies chroniques. Nette amélioration depuis la dernière fois. Fatigue toujours présente. Pouls en corde à gauche, langue pâle bords rouges. Piqué Rn3, V23, VG4 pour tonifier Rein-Yang, Foie 3 pour détendre. Conseillé repos avant 23h, tisane gingembre. Prochain RDV dans 3 semaines.`}
                    rows={7} />
                )}

                {mode === 'voice' && (
                  <div style={s.voiceArea}>
                    <button
                      style={{...s.micBtn, ...(isRecording ? s.micBtnRec : {}), ...(transcribing ? {opacity:0.5, cursor:'not-allowed'} : {})}}
                      onClick={transcribing ? undefined : toggleRecording}
                      title={isRecording ? 'Arrêter' : 'Dicter'}
                    >
                      <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
                        <rect x="9" y="2" width="6" height="12" rx="3" stroke={isRecording ? '#A32D2D' : '#B8623A'} strokeWidth="1.5"/>
                        <path d="M4 12C4 16.4 7.6 20 12 20C16.4 20 20 16.4 20 12" stroke={isRecording ? '#A32D2D' : '#B8623A'} strokeWidth="1.5" strokeLinecap="round"/>
                        <line x1="12" y1="20" x2="12" y2="23" stroke={isRecording ? '#A32D2D' : '#B8623A'} strokeWidth="1.5" strokeLinecap="round"/>
                      </svg>
                    </button>
                    <div style={{...s.micStatus, ...(isRecording ? {color:'#A32D2D'} : {})}}>
                      {recStatus}
                    </div>
                    {transcript && (
                      <div style={s.transcriptBox}>{transcript}</div>
                    )}
                  </div>
                )}

                <div style={s.inputFooter}>
                  <span style={{fontSize:11, color:'#9B9790'}}>
                    {mode === 'text'
                      ? `${notes.length} caractères — l'IA structure automatiquement`
                      : (isRecording ? 'Parle — enregistrement en cours' : transcribing ? 'Transcription Mistral en cours…' : "L'IA structure ta dictée automatiquement")}
                  </span>
                </div>
              </div>

              <button
                style={{...s.genBtn, ...(loading ? {opacity:0.55, cursor:'not-allowed'} : {})}}
                onClick={generate}
                disabled={loading}
              >
                {loading
                  ? <><div style={s.spin} /> Génération en cours…</>
                  : <>
                      <svg width="15" height="15" viewBox="0 0 16 16" fill="none">
                        <path d="M8 1.5L9.8 6H14.5L10.8 8.8L12.2 13.5L8 10.8L3.8 13.5L5.2 8.8L1.5 6H6.2L8 1.5Z" fill="white"/>
                      </svg>
                      Générer les documents
                    </>
                }
              </button>

              {error && <div style={s.err}>{error}</div>}
            </div>
          )}

          {/* RESULTS */}
          {results && (
            <div>
              {sent && (
                <div style={s.successBanner}>
                  <svg width="15" height="15" viewBox="0 0 16 16" fill="none">
                    <circle cx="8" cy="8" r="6.5" stroke="#3A5E38" strokeWidth="1.1"/>
                    <path d="M5 8L7 10L11 6" stroke="#3A5E38" strokeWidth="1.3" strokeLinecap="round"/>
                  </svg>
                  Email envoyé à <em style={{marginLeft:4}}>{email}</em>
                </div>
              )}

              <div style={s.numBadge}>
                Séance n°{results.numSeance} · {prenom}
              </div>

              {/* Note praticien */}
              <div style={s.rCard}>
                <div style={s.rHead}>
                  <div style={s.rTag}>
                    <div style={{...s.dot, background:'#6B8F68'}} />
                    Note clinique — pour toi
                  </div>
                  <button
                    style={{...s.cpBtn, ...(copied.note ? {color:'#6B8F68', borderColor:'#6B8F68'} : {})}}
                    onClick={() => copyText('note', results.notePraticien)}
                  >
                    {copied.note ? 'Copié' : 'Copier'}
                  </button>
                </div>
                <div style={s.rBody}>{results.notePraticien}</div>
              </div>

              {/* Email patient */}
              <div style={s.rCard}>
                <div style={s.rHead}>
                  <div style={s.rTag}>
                    <div style={{...s.dot, background:'#B8623A'}} />
                    Email — pour {prenom}
                  </div>
                  <button
                    style={{...s.cpBtn, ...(copied.mail ? {color:'#6B8F68', borderColor:'#6B8F68'} : {})}}
                    onClick={() => copyText('mail', results.emailPatient)}
                  >
                    {copied.mail ? 'Copié' : 'Copier'}
                  </button>
                </div>
                <div style={s.rBody}>{results.emailPatient}</div>
              </div>

              {/* Envoi */}
              {!sent && (
                <div style={s.sendCard}>
                  <div style={s.sendTo}>
                    <svg width="13" height="13" viewBox="0 0 14 14" fill="none">
                      <rect x="1" y="2.5" width="12" height="9" rx="1.5" stroke="#B8623A" strokeWidth="1"/>
                      <path d="M1 5L7 8.5L13 5" stroke="#B8623A" strokeWidth="1"/>
                    </svg>
                    Envoi à : <strong style={{marginLeft:5, fontStyle:'italic'}}>{email}</strong>
                  </div>
                  <div className="btn-row" style={s.btnRow}>
                    <button
                      style={{...s.btnSend, ...(sending||sent ? {opacity:0.5,cursor:'not-allowed'} : {})}}
                      onClick={sendEmail}
                      disabled={sending||sent}
                    >
                      {sending
                        ? <><div style={s.spin} /> Envoi…</>
                        : <>
                            <svg width="13" height="13" viewBox="0 0 14 14" fill="none">
                              <path d="M13 1L1 6L5.5 8L7.5 13L13 1Z" stroke="white" strokeWidth="1.1" strokeLinejoin="round"/>
                            </svg>
                            Confirmer et envoyer
                          </>
                      }
                    </button>
                    <button style={s.btnNew} onClick={reset}>Nouvelle séance</button>
                  </div>
                </div>
              )}

              {sent && (
                <div style={{textAlign:'center', marginTop:8}}>
                  <button style={s.btnNew} onClick={reset}>Nouvelle séance</button>
                </div>
              )}

              {error && <div style={s.err}>{error}</div>}
            </div>
          )}
        </div>
      </div>
    </>
  )
}

// ─── Couleurs ─────────────────────────────────────────────────────────────────
const CLAY = '#B8623A'
const CLAY_SOFT = '#F3E8E0'
const SAGE = '#6B8F68'
const SAGE_SOFT = '#E8F0E7'
const INK = '#1E1C18'
const INK_2 = '#5A574F'
const INK_3 = '#9B9790'
const PARCH = '#FAF8F4'
const LINE = 'rgba(184,98,58,0.15)'
const WHITE = '#FFFFFF'

// ─── Styles ───────────────────────────────────────────────────────────────────
const s = {
  page: {
    fontFamily: "'DM Sans', sans-serif",
    background: PARCH,
    minHeight: '100vh',
    color: INK
  },
  header: {
    padding: '16px 20px',
    borderBottom: `0.5px solid ${LINE}`,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    background: PARCH,
    position: 'sticky',
    top: 0,
    zIndex: 10
  },
  brand: { display: 'flex', alignItems: 'center', gap: 10 },
  brandMark: {
    width: 32, height: 32,
    background: CLAY,
    borderRadius: 8,
    display: 'flex', alignItems: 'center', justifyContent: 'center'
  },
  brandName: {
    fontFamily: "'Cormorant Garamond', serif",
    fontSize: 20, fontWeight: 500,
    color: INK, letterSpacing: '0.01em'
  },
  settingsBtn: {
    width: 32, height: 32,
    border: `0.5px solid ${LINE}`,
    borderRadius: 8, background: 'none',
    cursor: 'pointer',
    display: 'flex', alignItems: 'center', justifyContent: 'center'
  },
  logoutBtn: {
    width: 32, height: 32,
    border: `0.5px solid ${LINE}`,
    borderRadius: 8, background: 'none',
    cursor: 'pointer',
    display: 'flex', alignItems: 'center', justifyContent: 'center'
  },
  wrap: { maxWidth: 700, margin: '0 auto', padding: '24px 16px 60px' },

  // Settings
  settingsPanel: {
    background: WHITE,
    border: `0.5px solid ${LINE}`,
    borderRadius: 10,
    padding: '20px 22px',
    marginBottom: 20
  },
  settingsTitle: {
    fontSize: 11, textTransform: 'uppercase',
    letterSpacing: '0.06em', color: INK_3,
    marginBottom: 14, fontWeight: 500
  },
  settingsGrid: {
    display: 'grid',
    gridTemplateColumns: '1fr 1fr',
    gap: 12
  },
  slabel: {
    display: 'block', fontSize: 11,
    textTransform: 'uppercase',
    letterSpacing: '0.05em',
    color: INK_3, marginBottom: 5, fontWeight: 500
  },
  sinput: {
    width: '100%',
    background: PARCH,
    border: `0.5px solid rgba(184,98,58,0.2)`,
    borderRadius: 7, padding: '8px 12px',
    fontFamily: "'DM Sans', sans-serif",
    fontSize: 13, color: INK, outline: 'none'
  },
  sSave: {
    padding: '9px 20px',
    background: CLAY, color: WHITE,
    border: 'none', borderRadius: 7,
    fontFamily: "'DM Sans', sans-serif",
    fontSize: 13, fontWeight: 500, cursor: 'pointer',
    minHeight: 38
  },

  // Patient
  patientRow: {
    display: 'grid',
    gridTemplateColumns: '1fr 1fr',
    gap: 12, marginBottom: 16
  },
  label: {
    display: 'block', fontSize: 11,
    textTransform: 'uppercase',
    letterSpacing: '0.05em',
    color: INK_3, marginBottom: 5, fontWeight: 500
  },
  input: {
    width: '100%', background: WHITE,
    border: `0.5px solid ${LINE}`,
    borderRadius: 8, padding: '10px 13px',
    fontFamily: "'DM Sans', sans-serif",
    fontSize: 14, color: INK, outline: 'none',
    minHeight: 42
  },
  autocompleteBox: {
    position: 'absolute', top: '100%', left: 0, right: 0,
    background: WHITE, border: `0.5px solid ${LINE}`,
    borderRadius: 8, zIndex: 100,
    boxShadow: '0 4px 14px rgba(0,0,0,0.08)',
    marginTop: 3, overflow: 'hidden'
  },
  autocompleteItem: {
    padding: '9px 13px', cursor: 'pointer',
    fontSize: 14, color: INK,
    borderBottom: `0.5px solid ${LINE}`
  },

  // Input zone
  inputZone: {
    background: WHITE,
    border: `0.5px solid ${LINE}`,
    borderRadius: 10, overflow: 'hidden',
    marginBottom: 14
  },
  modeBar: {
    display: 'flex',
    borderBottom: `0.5px solid ${LINE}`
  },
  modeBtn: {
    flex: 1, padding: '10px',
    background: 'none', border: 'none',
    cursor: 'pointer',
    fontFamily: "'DM Sans', sans-serif",
    fontSize: 12, fontWeight: 500,
    color: INK_3,
    letterSpacing: '0.04em',
    textTransform: 'uppercase',
    minHeight: 40
  },
  modeBtnActive: {
    color: CLAY, background: CLAY_SOFT
  },
  mainArea: {
    width: '100%', display: 'block',
    background: 'none', border: 'none', outline: 'none',
    fontFamily: "'DM Sans', sans-serif",
    fontSize: 15, color: INK,
    lineHeight: 1.7, resize: 'none',
    padding: '16px',
    minHeight: 140
  },
  voiceArea: {
    padding: '24px 20px',
    textAlign: 'center'
  },
  micBtn: {
    width: 64, height: 64,
    borderRadius: '50%',
    background: CLAY_SOFT,
    border: `0.5px solid rgba(184,98,58,0.3)`,
    cursor: 'pointer',
    display: 'flex', alignItems: 'center',
    justifyContent: 'center',
    margin: '0 auto 12px'
  },
  micBtnRec: {
    background: '#FDE8E8',
    borderColor: '#E24B4A',
    animation: 'spin 2s linear infinite'
  },
  micStatus: {
    fontSize: 13, color: INK_3, marginBottom: 10
  },
  transcriptBox: {
    textAlign: 'left',
    background: SAGE_SOFT,
    borderRadius: 8, padding: '12px 14px',
    fontSize: 13, color: INK,
    lineHeight: 1.65,
    marginTop: 10, minHeight: 50
  },
  inputFooter: {
    padding: '8px 14px',
    borderTop: `0.5px solid ${LINE}`,
    display: 'flex', alignItems: 'center',
    justifyContent: 'space-between'
  },

  // Generate
  genBtn: {
    width: '100%', padding: 15,
    background: CLAY, color: WHITE,
    border: 'none', borderRadius: 10,
    fontFamily: "'DM Sans', sans-serif",
    fontSize: 15, fontWeight: 500,
    cursor: 'pointer',
    display: 'flex', alignItems: 'center',
    justifyContent: 'center', gap: 9,
    letterSpacing: '0.01em',
    minHeight: 52
  },
  spin: {
    width: 15, height: 15,
    border: '2px solid rgba(255,255,255,0.3)',
    borderTopColor: WHITE,
    borderRadius: '50%',
    animation: 'spin 0.7s linear infinite',
    display: 'inline-block',
    flexShrink: 0
  },
  err: {
    padding: '11px 14px',
    background: '#FCEBEB',
    border: '0.5px solid #F7C1C1',
    borderRadius: 8, color: '#791F1F',
    fontSize: 13, marginTop: 10
  },

  // Results
  successBanner: {
    display: 'flex', alignItems: 'center', gap: 8,
    padding: '12px 16px',
    background: SAGE_SOFT,
    border: `0.5px solid rgba(107,143,104,0.35)`,
    borderRadius: 8, fontSize: 13,
    color: '#3A5E38', fontWeight: 500,
    marginBottom: 14
  },
  numBadge: {
    fontSize: 12,
    color: INK_3, marginBottom: 14,
    textTransform: 'uppercase',
    letterSpacing: '0.05em', fontWeight: 500
  },
  rCard: {
    background: WHITE,
    border: `0.5px solid ${LINE}`,
    borderRadius: 10, overflow: 'hidden',
    marginBottom: 12
  },
  rHead: {
    padding: '12px 18px',
    borderBottom: `0.5px solid ${LINE}`,
    display: 'flex', alignItems: 'center',
    justifyContent: 'space-between'
  },
  rTag: {
    display: 'flex', alignItems: 'center',
    gap: 7, fontSize: 11, fontWeight: 500,
    letterSpacing: '0.05em',
    textTransform: 'uppercase', color: INK_2
  },
  dot: { width: 6, height: 6, borderRadius: '50%' },
  cpBtn: {
    fontSize: 12, color: INK_3,
    background: 'none',
    border: `0.5px solid ${LINE}`,
    borderRadius: 6, padding: '4px 11px',
    cursor: 'pointer',
    fontFamily: "'DM Sans', sans-serif"
  },
  rBody: {
    padding: '18px',
    fontSize: 14, color: INK,
    lineHeight: 1.8,
    whiteSpace: 'pre-wrap',
    maxHeight: 340, overflowY: 'auto'
  },

  // Send
  sendCard: {
    background: WHITE,
    border: `0.5px solid ${LINE}`,
    borderRadius: 10, padding: '18px 20px',
    marginBottom: 12
  },
  sendTo: {
    display: 'flex', alignItems: 'center',
    gap: 8, padding: '10px 13px',
    background: CLAY_SOFT, borderRadius: 7,
    fontSize: 13, color: INK_2,
    marginBottom: 14
  },
  btnRow: { display: 'flex', gap: 10 },
  btnSend: {
    flex: 1, padding: 12,
    background: SAGE, color: WHITE,
    border: 'none', borderRadius: 8,
    fontFamily: "'DM Sans', sans-serif",
    fontSize: 14, fontWeight: 500,
    cursor: 'pointer',
    display: 'flex', alignItems: 'center',
    justifyContent: 'center', gap: 7,
    minHeight: 48
  },
  btnNew: {
    padding: '12px 18px',
    background: 'none',
    border: `0.5px solid ${LINE}`,
    borderRadius: 8,
    fontFamily: "'DM Sans', sans-serif",
    fontSize: 14, color: INK_3,
    cursor: 'pointer',
    minHeight: 48
  }
}
