/** Shared ranking so the first listings a buyer sees are real services, not junk. */

export const PREFERRED_BUYER_CATEGORIES = new Set([
  'Limpieza de Hogar y Oficinas',
  'Plomería y Fontanería',
  'Belleza y Maquillaje a Domicilio',
  'Diseño Gráfico y Logos',
  'Fotografía y Video',
  'Reparaciones y Mantenimiento del Hogar',
  'Cocina Casera y Catering',
  'Transporte y Mudanzas',
  'Clases Particulares',
  'Asistente Virtual y Soporte Administrativo',
])

const ENGLISH_HINT =
  /\b(the|and|seeking|project|business|owners|teams|collection|commercial|video|egocentric)\b/i

export function isEnglishTitle(title: string | null | undefined): boolean {
  const t = (title || '').trim()
  if (!t) return false
  const hasSpanishMark = /[áéíóúñüÁÉÍÓÚÑÜ¿¡]/.test(t)
  if (hasSpanishMark) return false
  return ENGLISH_HINT.test(t)
}

export function buyerListingScore(gig: {
  title?: string | null
  category?: string | null
  price?: number | null
  imageUrl?: string | null
}): number {
  let score = 0
  const title = (gig.title || '').trim()
  if (title.length < 10) score -= 40
  if (isEnglishTitle(title)) score -= 50
  const price = gig.price || 0
  if (price >= 45000) score += 20
  else if (price >= 15000) score += 12
  else if (price > 0 && price < 10000) score -= 18
  if (gig.category && PREFERRED_BUYER_CATEGORIES.has(gig.category)) score += 16
  if (gig.imageUrl) score += 6
  return score
}

export function compareBuyerListing<T extends { title?: string | null; category?: string | null; price?: number | null; imageUrl?: string | null; createdAt?: string | Date | null }>(
  a: T,
  b: T,
): number {
  const diff = buyerListingScore(b) - buyerListingScore(a)
  if (diff !== 0) return diff
  const ta = a.createdAt ? new Date(a.createdAt).getTime() : 0
  const tb = b.createdAt ? new Date(b.createdAt).getTime() : 0
  return tb - ta
}
