// Lo llaman los crons de vercel.json varias veces al día para que Supabase no
// pause el proyecto gratuito por inactividad. Solo lee y no devuelve datos.
const QUERIES = 5

export default async function handler(req, res) {
  const url = process.env.VITE_SUPABASE_URL
  const key = process.env.VITE_SUPABASE_ANON_KEY
  if (!url || !key) return res.status(500).json({ ok: false, error: 'Faltan las variables de Supabase' })

  try {
    for (let i = 0; i < QUERIES; i++) {
      const r = await fetch(`${url}/rest/v1/events?select=id&limit=1`, {
        headers: { apikey: key },
        signal: AbortSignal.timeout(8000),
      })
      if (!r.ok) throw new Error(`Supabase respondió ${r.status}`)
    }
    res.setHeader('Cache-Control', 'no-store')
    return res.status(200).json({ ok: true, queries: QUERIES })
  } catch (err) {
    console.error('keepalive:', err)
    return res.status(502).json({ ok: false, error: 'Supabase no respondió' })
  }
}
