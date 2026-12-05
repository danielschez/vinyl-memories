import crypto from 'node:crypto'
import { v2 as cloudinary } from 'cloudinary'

function samePin(a, b) {
  const ha = crypto.createHash('sha256').update(String(a)).digest()
  const hb = crypto.createHash('sha256').update(String(b)).digest()
  return crypto.timingSafeEqual(ha, hb)
}

function loadMemories() {
  const raw = process.env.MEMORIES_JSON
  if (!raw) throw new Error('Falta configurar MEMORIES_JSON')
  let list
  try {
    list = JSON.parse(raw)
  } catch {
    throw new Error('MEMORIES_JSON no es un JSON válido')
  }
  if (!Array.isArray(list) || list.length === 0) {
    throw new Error('MEMORIES_JSON debe ser una lista con al menos 1 recuerdo')
  }
  return list
}

function readBody(req) {
  const b = req.body
  if (!b) return {}
  if (typeof b === 'string') {
    try {
      return JSON.parse(b)
    } catch {
      return {}
    }
  }
  return b
}

export default async function handler(req, res) {
  try {
    if (req.method !== 'POST') {
      return res.status(405).json({ error: 'Método no permitido' })
    }

    const expected = process.env.GIFT_PIN
    if (!expected) {
      return res.status(500).json({ error: 'Falta configurar GIFT_PIN' })
    }

    const { pin } = readBody(req)
    if (!pin || !samePin(pin, expected)) {
      await new Promise((r) => setTimeout(r, 800))
      return res.status(401).json({ error: 'PIN incorrecto' })
    }

    const memories = loadMemories()

    if (process.env.CLOUDINARY_CLOUD_NAME) {
      cloudinary.config({
        cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
        api_key: process.env.CLOUDINARY_API_KEY,
        api_secret: process.env.CLOUDINARY_API_SECRET,
        secure: true,
      })
    }

    const items = memories.map((m, i) => ({
      id: i + 1,
      title: m.title || '',
      song: m.song || '',
      dedication: m.dedication || '',
      youtubeId: m.youtubeId,
      start: m.start || 0,
      photo: m.publicId
        ? cloudinary.url(m.publicId, {
            type: 'authenticated',
            sign_url: true,
            secure: true,
            width: 900,
            height: 900,
            crop: 'fill',
            quality: 'auto',
            fetch_format: 'auto',
          })
        : m.photo,
    }))

    return res.status(200).json({
      to: process.env.GIFT_TO || 'Para ti',
      items,
    })
  } catch (err) {
    console.error('unlock error:', err)
    return res.status(500).json({ error: err.message || 'Error interno' })
  }
}