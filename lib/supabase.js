import { createClient } from '@supabase/supabase-js'

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_KEY
)

export async function upsertPatient({ praticienId, prenom, email }) {
  const { data, error } = await supabase
    .from('patients')
    .upsert(
      { praticien_id: praticienId, prenom, email },
      { onConflict: 'praticien_id,email', ignoreDuplicates: false }
    )
    .select()
    .single()

  if (error) throw error
  return data
}

export async function getFichePatient(patientId) {
  const { data } = await supabase
    .from('patients')
    .select('fiche_cumulative, nombre_seances')
    .eq('id', patientId)
    .single()
  return data
}

export async function saveSeance({ patientId, notePraticien, emailPatient, ficheMiseAJour }) {
  await supabase.from('seances').insert({
    patient_id: patientId,
    note_praticien: notePraticien,
    email_patient: emailPatient,
    created_at: new Date().toISOString()
  })

  // Récupère le compteur actuel puis incrémente (évite le supabase.rpc bugué)
  const { data: current } = await supabase
    .from('patients')
    .select('nombre_seances')
    .eq('id', patientId)
    .single()

  await supabase
    .from('patients')
    .update({
      fiche_cumulative: ficheMiseAJour,
      nombre_seances: (current?.nombre_seances || 0) + 1,
      updated_at: new Date().toISOString()
    })
    .eq('id', patientId)
}

export async function getDernieresSeances(patientId, limit = 3) {
  const { data } = await supabase
    .from('seances')
    .select('note_praticien, created_at')
    .eq('patient_id', patientId)
    .order('created_at', { ascending: false })
    .limit(limit)
  return data || []
}

export async function ensurePraticien(praticienId) {
  await supabase
    .from('praticiens')
    .upsert({ id: praticienId }, { ignoreDuplicates: true })
}

export default supabase
