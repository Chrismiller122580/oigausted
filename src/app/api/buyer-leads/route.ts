import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { sendAdminEmail } from '@/lib/admin-notifications'

const NEEDS = new Set([
  'Plomería y Fontanería',
  'Limpieza de Hogar y Oficinas',
  'Belleza y Maquillaje a Domicilio',
  'Reparaciones y Mantenimiento del Hogar',
  'Transporte y Mudanzas',
  'Reparación de Computadores y Electrónica',
])

export async function POST(request: Request) {
  const body = await request.json().catch(() => null)
  const need = String(body?.need || '').trim()
  const city = String(body?.city || '').trim().slice(0, 80)
  const contact = String(body?.contact || '').trim().slice(0, 120)

  if (!NEEDS.has(need) || city.length < 2 || contact.length < 6) {
    return NextResponse.json({ error: 'Datos incompletos' }, { status: 400 })
  }

  await prisma.auditLog.create({
    data: {
      action: 'buyer_lead',
      targetType: 'BuyerLead',
      details: { need, city, contact },
      ipAddress: request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || null,
      userAgent: request.headers.get('user-agent') || null,
    },
  })

  await sendAdminEmail({
    subject: `Nuevo comprador: ${need} en ${city}`,
    html: `<p>Un visitante pidió contacto desde la página de compradores.</p>
      <p><strong>Servicio:</strong> ${need}</p>
      <p><strong>Ciudad:</strong> ${city}</p>
      <p><strong>Contacto:</strong> ${contact}</p>`,
  }).catch(() => null)

  return NextResponse.json({ ok: true })
}
