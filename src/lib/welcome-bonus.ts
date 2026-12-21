import { prisma } from '@/lib/prisma'

export const WELCOME_BONUS_COP = 5000
export const WELCOME_BONUS_MIN_ORDER = 45000
export const WELCOME_BONUS_CAP = 200
export const WELCOME_BONUS_DAYS = 30
export const WELCOME_BONUS_ACTION = 'WELCOME_BONUS_APPLIED'

export type WelcomeBonusResult = {
  amount: number
  reason?: string
}

/** First-purchase discount. Platform covers it. One per account, 30 days, cap 200. */
export async function getWelcomeBonus(userId: string, price: number): Promise<WelcomeBonusResult> {
  if (!Number.isFinite(price) || price < WELCOME_BONUS_MIN_ORDER) {
    return { amount: 0, reason: 'below_minimum' }
  }

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { createdAt: true },
  })
  if (!user) return { amount: 0, reason: 'no_user' }

  const ageMs = Date.now() - new Date(user.createdAt).getTime()
  if (ageMs > WELCOME_BONUS_DAYS * 24 * 60 * 60 * 1000) {
    return { amount: 0, reason: 'expired' }
  }

  const used = await prisma.auditLog.count({
    where: { performedById: userId, action: WELCOME_BONUS_ACTION },
  })
  if (used > 0) return { amount: 0, reason: 'already_used' }

  const total = await prisma.auditLog.count({
    where: { action: WELCOME_BONUS_ACTION },
  })
  if (total >= WELCOME_BONUS_CAP) return { amount: 0, reason: 'cap_reached' }

  return { amount: WELCOME_BONUS_COP }
}
