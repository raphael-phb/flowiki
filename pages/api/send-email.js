export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).end()

  const { to, subject, body } = req.body

  if (!to || !body) return res.status(400).json({ error: 'Champs manquants' })

  try {
    const fromEmail = process.env.RESEND_FROM_EMAIL || 'noreply@flowiki.fr'

    const htmlBody = `
      <div style="font-family: Georgia, serif; max-width: 600px; margin: 0 auto; padding: 32px 24px; color: #1E1C18; line-height: 1.8;">
        ${body
          .split('\n\n')
          .map(para => `<p style="margin: 0 0 16px;">${para.replace(/\n/g, '<br>')}</p>`)
          .join('')}
        <hr style="border: none; border-top: 1px solid #E8E4DC; margin: 28px 0;">
        <p style="font-size: 12px; color: #9B9790; margin: 0;">
          Ce message vous a été envoyé par votre praticien en acupuncture via Flowiki.<br>
          Pour toute question, répondez directement à cet email.
        </p>
      </div>
    `

    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${process.env.RESEND_API_KEY}`
      },
      body: JSON.stringify({
        from: fromEmail,
        to: [to],
        subject: subject || 'Un mot de votre praticien en acupuncture',
        html: htmlBody,
        text: body
      })
    })

    if (!r.ok) {
      const err = await r.text()
      throw new Error(`Resend error: ${err}`)
    }

    const data = await r.json()
    return res.status(200).json({ success: true, id: data.id })

  } catch (err) {
    console.error('send-email error:', err)
    return res.status(500).json({ error: err.message })
  }
}
