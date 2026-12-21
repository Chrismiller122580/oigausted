import crypto from 'crypto'
import { logAuditEvent } from '@/lib/audit'
import { DEFAULT_META_PIXEL_ID, normalizeMetaPixelId } from '@/lib/meta-pixel'

type ConversionInput = {
  eventName: 'CompleteRegistration' | 'Purchase'
  eventId: string
  email?: string | null
  value?: number
  currency?: string
  userId?: string | null
}

function sha256(value: string): string {
  return crypto.createHash('sha256').update(value.trim().toLowerCase()).digest('hex')
}

/** Always records the conversion in our audit log. Sends to Meta CAPI when the token is set. */
export async function recordConversion(input: ConversionInput): Promise<void> {
  await logAuditEvent({
    performedById: input.userId || null,
    action: input.eventName === 'Purchase' ? 'CONVERSION_PURCHASE' : 'CONVERSION_SIGNUP',
    targetType: input.eventName === 'Purchase' ? 'Order' : 'User',
    targetId: input.eventId,
    details: {
      eventName: input.eventName,
      value: input.value ?? null,
      currency: input.currency || 'COP',
    },
  }).catch(() => {})

  const token = process.env.META_CAPI_ACCESS_TOKEN?.trim()
  const pixel = normalizeMetaPixelId(process.env.NEXT_PUBLIC_META_PIXEL_ID) || DEFAULT_META_PIXEL_ID
  if (!token || !pixel) return

  const userData: Record<string, string[]> = {}
  if (input.email) userData.em = [sha256(input.email)]

  const payload = {
    data: [
      {
        event_name: input.eventName,
        event_time: Math.floor(Date.now() / 1000),
        event_id: input.eventId,
        action_source: 'website',
        user_data: userData,
        custom_data:
          input.eventName === 'Purchase'
            ? { currency: input.currency || 'COP', value: input.value || 0 }
            : undefined,
      },
    ],
    access_token: token,
  }

  try {
    await fetch(`https://graph.facebook.com/v21.0/${pixel}/events`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
  } catch {
    // Non-fatal.
  }
}
