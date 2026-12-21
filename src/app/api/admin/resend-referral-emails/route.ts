import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { notifications } from '@/lib/notifications'
import { devLog } from '@/lib/utils'

/**
 * One-off: send referral program reminder to all active users with email.
 * Auth: CRON_SECRET bearer or admin session.
 * ?dryRun=true to preview without sending.
 */
export async function GET(req: NextRequest) {
  return POST(req)
}

export async function POST(req: NextRequest) {
  const cronSecret = process.env.CRON_SECRET?.trim()
  const authHeader = req.headers.get('authorization')
  const isCronAuth = !!cronSecret && authHeader === `Bearer ${cronSecret}`

  if (!isCronAuth) {
    const { requireAdminFromDb } = await import('@/lib/admin-auth')
    const session = await requireAdminFromDb()
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
  }

  const url = new URL(req.url)
  const dryRun = url.searchParams.get('dryRun') === 'true'
  const offset = Math.max(0, Number(url.searchParams.get('offset') || 0) || 0)
  const limit = Math.min(80, Math.max(1, Number(url.searchParams.get('limit') || 40) || 40))
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://oigagig.com'

  try {
    const config = await prisma.platformConfig.findUnique({
      where: { id: 'singleton' },
      select: { referralCommissionRate: true, referralsEnabled: true },
    })

    if (!config?.referralsEnabled) {
      return NextResponse.json({ ok: false, error: 'Referrals are disabled' }, { status: 400 })
    }

    const rate = config.referralCommissionRate ?? 0.05
    const ratePct = Math.round(rate * 100)

    const allUsers = await prisma.user.findMany({
      where: { email: { not: null }, isActive: true },
      select: { id: true, name: true, email: true, referralCode: true, role: true },
      orderBy: { createdAt: 'asc' },
    })
    const users = allUsers.slice(offset, offset + limit)
    const nextOffset = offset + users.length < allUsers.length ? offset + users.length : null

    const results: Array<{
      userId: string
      email: string | null
      role: string
      hasCode: boolean
      sent: boolean
    }> = []

    for (const user of users) {
      if (!user.email) continue
      const code = user.referralCode
      const link = code ? `${appUrl}/signup?ref=${code}` : `${appUrl}/referrals`
      const title = 'Nuevo: gana trayendo clientes a OigaGIG'
      const message = code
        ? `El programa de referidos ahora premia a los compradores.\n\n` +
          `Comparte tu enlace. Tu cliente tiene COP 5.000 de descuento en su primera compra desde COP 45.000. ` +
          `Cuando esa persona pague un pedido, tú recibes COP 3.000 en crédito.\n\n` +
          `Si invitas vendedores, sigues ganando el ${ratePct}% de sus ventas de por vida.\n\n` +
          `Tu enlace: ${link}`
        : `El programa de referidos ahora premia a los compradores. ` +
          `Tu cliente tiene COP 5.000 de descuento en su primera compra y tú ganas COP 3.000 en crédito cuando pague. ` +
          `Entra a Referidos para activar tu enlace.`

      if (!dryRun) {
        try {
          await notifications.sendInApp(
            user.id,
            'marketing',
            title,
            message,
            '/referrals',
            { referralCode: code || '', referralLink: link, ratePct, recipientRole: user.role },
            { priority: 'high' },
          )
        } catch (e) {
          devLog(`[referral-email] send failed for ${user.id}`, e)
        }
      }

      results.push({
        userId: user.id,
        email: user.email,
        role: user.role,
        hasCode: !!code,
        sent: !dryRun,
      })
    }

    return NextResponse.json({
      ok: true,
      dryRun,
      ratePct,
      total: allUsers.length,
      offset,
      limit,
      nextOffset,
      count: results.length,
      results,
    })
  } catch (error) {
    console.error('[referral-email]', error)
    return NextResponse.json({ error: 'Failed to send referral emails' }, { status: 500 })
  }
}
