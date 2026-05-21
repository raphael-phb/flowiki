import formidable from 'formidable'
import fs from 'fs'
import FormData from 'form-data'
import fetch from 'node-fetch'

export const config = {
  api: { bodyParser: false }
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).end()

  const form = formidable({ maxFileSize: 25 * 1024 * 1024 })

  let files
  try {
    ;[, files] = await form.parse(req)
  } catch {
    return res.status(400).json({ error: 'Erreur de parsing du fichier audio' })
  }

  const audioFile = files.audio?.[0]
  if (!audioFile) return res.status(400).json({ error: 'Fichier audio manquant' })

  try {
    const fd = new FormData()
    fd.append('file', fs.createReadStream(audioFile.filepath), {
      filename: 'recording.webm',
      contentType: audioFile.mimetype || 'audio/webm'
    })
    fd.append('model', 'mistral-small-latest')
    fd.append('language', 'fr')

    const response = await fetch('https://api.mistral.ai/v1/audio/transcriptions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${process.env.MISTRAL_API_KEY}`,
        ...fd.getHeaders()
      },
      body: fd
    })

    const data = await response.json()
    if (!response.ok) throw new Error(data.message || 'Erreur Mistral Audio')

    res.json({ text: data.text })
  } catch (e) {
    res.status(500).json({ error: e.message })
  } finally {
    if (audioFile?.filepath) fs.unlink(audioFile.filepath, () => {})
  }
}
