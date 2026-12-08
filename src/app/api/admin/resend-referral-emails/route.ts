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

  const dryRun = new URL(req.url).searchParams.get('dryRun') === 'true'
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

    const users = await prisma.user.findMany({
      where: { email: { not: null }, isActive: true },
      select: { id: true, name: true, email: true, referralCode: true, role: true },
    })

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
      const title = 'Tu programa de referidos en OigaGIG'
      const message = code
        ? `Gana el ${ratePct}% de cada venta de por vida invitando vendedores. Tu enlace: ${link}`
        : `Activa tu programa de referidos y gana el ${ratePct}% de cada venta de tus referidos, de por vida.`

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

    return NextResponse.json({ ok: true, dryRun, ratePct, count: results.length, results })
  } catch (error) {
    console.error('[referral-email]', error)
    return NextResponse.json({ error: 'Failed to send referral emails' }, { status: 500 })
  }
}
