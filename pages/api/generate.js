import { upsertPatient, getFichePatient, saveSeance, ensurePraticien } from '../../lib/supabase'
import supabase from '../../lib/supabase'

const MISTRAL_URL = 'https://api.mistral.ai/v1/chat/completions'
const MODEL = process.env.MISTRAL_MODEL || 'mistral-small-latest'

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).end()

  // ── Vérification JWT ──────────────────────────────────────────────────────────
  const token = req.headers.authorization?.replace('Bearer ', '')
  if (!token) return res.status(401).json({ error: 'Non authentifié' })

  const { data: { user }, error: authError } = await supabase.auth.getUser(token)
  if (authError || !user) return res.status(401).json({ error: 'Token invalide' })

  const praticienId = user.id

  const {
    prenom,
    email,
    notesLibres,
    ecole = 'MTC classique',
    praticienNom = 'votre praticien',
    signature = 'votre praticien',
    tutoiement = false,
    lienReservation = ''
  } = req.body

  if (!prenom || !email || !notesLibres) {
    return res.status(400).json({ error: 'Champs manquants' })
  }

  try {
    // Garantit que la ligne praticien existe (sécurité si le trigger DB n'a pas tourné)
    await ensurePraticien(praticienId)

    // ── Patient ───────────────────────────────────────────────────────────────
    const patient = await upsertPatient({ praticienId, prenom, email })
    const { fiche_cumulative, nombre_seances } = await getFichePatient(patient.id)
    const numSeance = (nombre_seances || 0) + 1
    const estPremiereSeance = numSeance === 1

    // ── Contexte historique ───────────────────────────────────────────────────
    const contexteHistorique = fiche_cumulative
      ? `FICHE PATIENT CUMULATIVE (${nombre_seances} séance(s) précédente(s)) :\n${fiche_cumulative}`
      : `Première séance — aucun historique disponible.`

    // ── Paramètres de ton ─────────────────────────────────────────────────────
    const tonEmail = tutoiement
      ? `Tutoie le patient dans tout l'email (utilise "tu", "toi", "ta", "tes").`
      : `Vouvoie le patient dans tout l'email (utilise "vous", "votre", "vos").`

    const sectionRDV = lienReservation
      ? `5. Invitation chaleureuse à reprendre rendez-vous avec le lien : ${lienReservation}`
      : `5. Clôture avec mention du prochain rendez-vous`

    // ── Prompt génération ─────────────────────────────────────────────────────
    const promptGeneration = `Tu es l'assistant d'un acupuncteur qui pratique la ${ecole}.
Praticien : ${praticienNom}

${contexteHistorique}

---
NOTES BRUTES DE LA SÉANCE N°${numSeance} :
${notesLibres}

---
Génère exactement deux documents. Sépare-les par : ===SEP===

DOCUMENT 1 — NOTE CLINIQUE STRUCTURÉE (usage interne praticien)
Style : professionnel, vocabulaire MTC précis, comparatif avec l'historique si disponible.

Structure OBLIGATOIRE :
## Bilan de séance
- Terrain énergétique observé (pouls, langue, signes)
- Points traités et logique thérapeutique (${ecole})

## Évolution par rapport aux séances précédentes
${estPremiereSeance
  ? '- Première séance : établir le tableau de base'
  : "- Ce qui s'est amélioré depuis la dernière séance\n- Ce qui stagne ou nécessite une attention particulière\n- Points/méridiens qui ont bien répondu"}

## Points d'attention pour la prochaine séance
- Axes thérapeutiques à privilégier
- Points à tester ou à renforcer
- Signes à surveiller

## Objectif thérapeutique à moyen terme
- Reformulation de l'objectif global du suivi (mis à jour si nécessaire)

---
DOCUMENT 2 — EMAIL PATIENT
Destinataire : ${prenom}
Expéditeur : ${signature}
Ton : chaleureux, rassurant, sans jargon MTC. Comme un message d'un médecin attentionné.
${tonEmail}

Structure :
1. Ce qui a été travaillé aujourd'hui (en langage courant)
2. Ce que ${prenom} peut ressentir dans les 24-48h et pourquoi c'est normal
3. Les conseils concrets pour la semaine (issus des notes)
4. Mot d'encouragement sincère sur l'évolution${estPremiereSeance ? '' : ' et les progrès observés'}
${sectionRDV}
6. Signature : ${signature}

---
Aucun titre avant le Document 1. Aucun commentaire après le Document 2.`

    // ── Prompt fiche cumulative ───────────────────────────────────────────────
    const promptFiche = `Tu es l'assistant d'un acupuncteur (${ecole}).

FICHE ACTUELLE DU PATIENT ${prenom} :
${fiche_cumulative || 'Aucune — première séance.'}

NOTES DE LA SÉANCE N°${numSeance} :
${notesLibres}

---
Mets à jour la fiche patient cumulative. Cette fiche est la "mémoire vivante" du suivi.
Elle doit contenir :
- Terrain énergétique de base du patient (mis à jour si nécessaire)
- Motif(s) principal(aux) de consultation
- Historique des réponses aux traitements (ce qui marche, ce qui ne marche pas)
- Points/méridiens les plus efficaces pour ce patient
- Tendances observées sur l'ensemble du suivi
- Objectif thérapeutique en cours

Maximum 300 mots. Style télégraphique et factuel. Vocabulaire MTC.
Réponds UNIQUEMENT avec la fiche mise à jour, aucun commentaire.`

    // ── Appels Mistral en parallèle ───────────────────────────────────────────
    const [resGeneration, resFiche] = await Promise.all([
      callMistral(promptGeneration),
      callMistral(promptFiche)
    ])

    const parts = resGeneration.split('===SEP===')
    const notePraticien = parts[0]?.trim() || resGeneration
    const emailPatient = parts[1]?.trim() || ''
    const ficheMiseAJour = resFiche.trim()

    // ── Sauvegarde ────────────────────────────────────────────────────────────
    await saveSeance({
      patientId: patient.id,
      notePraticien,
      emailPatient,
      ficheMiseAJour
    })

    return res.status(200).json({
      notePraticien,
      emailPatient,
      numSeance,
      patientId: patient.id
    })

  } catch (err) {
    console.error('generate error:', err)
    return res.status(500).json({ error: err.message || 'Erreur serveur' })
  }
}

async function callMistral(prompt) {
  const r = await fetch(MISTRAL_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${process.env.MISTRAL_API_KEY}`
    },
    body: JSON.stringify({
      model: MODEL,
      messages: [{ role: 'user', content: prompt }],
      max_tokens: 1200,
      temperature: 0.3
    })
  })

  if (!r.ok) {
    const err = await r.text()
    throw new Error(`Mistral API error: ${err}`)
  }

  const data = await r.json()
  return data.choices?.[0]?.message?.content || ''
}
