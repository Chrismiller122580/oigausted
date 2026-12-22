import GoogleProvider from "next-auth/providers/google"
import CredentialsProvider from "next-auth/providers/credentials"
import { prisma } from "./prisma"
import bcrypt from "bcryptjs"
import { devLog } from './utils'
import { canActAsImpersonator, verifyImpersonationToken } from './impersonation'
import { verifyMobileAuthToken } from './mobile-auth-token'
import type { NextAuthOptions, Session } from 'next-auth'
import type { JWT } from 'next-auth/jwt'
import { getUserRole, isStaffRole, isUserRole, type UserRole } from './session'
import { logAuditEvent } from './audit'
import { checkRateLimit, RATE_LIMITS } from './rate-limit'

type AuthProvider = ReturnType<typeof CredentialsProvider> | ReturnType<typeof GoogleProvider>

/** Custom fields passed via session.update() from profile editors / impersonation UI */
type SessionUpdatePayload = Session & {
  role?: UserRole
  name?: string | null
  tagline?: string | null
  profilePicture?: string | null
  image?: string | null
  coverImageUrl?: string | null
  businessName?: string | null
  bio?: string | null
  phone?: string | null
  whatsapp?: string | null
  instagram?: string | null
  facebook?: string | null
  city?: string | null
  location?: string | null
  latitude?: number | null
  longitude?: number | null
  serviceRadiusKm?: number | null
  impersonationToken?: string
  stopImpersonation?: boolean
}

declare module 'next-auth/jwt' {
  interface JWT {
    tagline?: string | null
    coverImageUrl?: string | null
    businessName?: string | null
    bio?: string | null
    phone?: string | null
    whatsapp?: string | null
    instagram?: string | null
    facebook?: string | null
    city?: string | null
    latitude?: number | null
    longitude?: number | null
    serviceRadiusKm?: number | null
    rating?: number
    reviewCount?: number
  }
}

/** Keep JWT marketplace role in sync with DB (role changes must survive page refresh). */
async function syncMarketplaceRoleFromDb(t: JWT): Promise<void> {
  if (!t.id || t.impersonatedUserId) return
  try {
    const dbUser = await prisma.user.findUnique({
      where: { id: t.id as string },
      select: { role: true, staffRole: true },
    })
    if (dbUser) {
      if (isUserRole(dbUser.role)) t.role = dbUser.role
      t.staffRole = isStaffRole(dbUser.staffRole) ? dbUser.staffRole : undefined
    }
  } catch (e) {
    devLog('[auth] jwt role sync failed (non-fatal)', e)
  }
}

type ExtendedSessionUser = Session['user'] & {
  bio?: string | null
  staffRole?: string | null
  latitude?: number | null
  longitude?: number | null
  serviceRadiusKm?: number | null
}

// Demo IDs removed - legacy support for old "1","2","3" sessions no longer needed.
// All users now use real Prisma UUIDs.

type SessionLike = Session | { role?: UserRole; user?: { role?: UserRole } } | null | undefined

/** Type-safe admin check (works with both JWT session.user and token shapes) */
export function isAdmin(userOrSession: SessionLike): boolean {
  const role = (userOrSession as { role?: UserRole })?.role ?? userOrSession?.user?.role
  return role === 'admin'
}

export function getSessionRole(session: SessionLike): UserRole {
  return getUserRole(session as Session | null | undefined)
}

export function isSeller(session: SessionLike): boolean {
  const role = getSessionRole(session)
  return role === 'seller' || role === 'admin'
}

const providers: AuthProvider[] = [
  CredentialsProvider({
    id: 'mobile-handoff',
    name: 'Mobile Handoff',
    credentials: {
      token: { label: 'Token', type: 'text' },
    },
    async authorize(credentials) {
      const handoffToken = credentials?.token
      if (!handoffToken) return null

      const verified = verifyMobileAuthToken(handoffToken)
      if (!verified) return null

      try {
        const user = await prisma.user.findUnique({
          where: { id: verified.userId },
          select: {
            id: true,
            name: true,
            email: true,
            role: true,
            staffRole: true,
            isActive: true,
          },
        })

        if (!user || user.isActive === false) return null

        return {
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
          staffRole: user.staffRole,
        }
      } catch (err) {
        console.error('[auth] mobile-handoff authorize failed:', err)
        return null
      }
    },
  }),
  CredentialsProvider({
    name: "Credentials",
    credentials: {
      email: { label: "Email", type: "email" },
      password: { label: "Password", type: "password" },
    },
    async authorize(credentials) {
      if (!credentials?.email || !credentials?.password) {
        devLog('[auth] Missing email or password in credentials')
        return null
      }

      const email = credentials.email.toLowerCase()

      try {
        const emailLimit = await checkRateLimit({
          action: ['LOGIN_ATTEMPT', 'LOGIN_FAILURE'],
          email,
          maxAttempts: RATE_LIMITS.loginPerEmail.max,
          windowMs: RATE_LIMITS.loginPerEmail.windowMs,
        })
        if (!emailLimit.allowed) {
          devLog('[auth] Login rate limited for email:', email)
          return null
        }

        const user = await prisma.user.findUnique({
          where: { email },
          select: {
            id: true,
            name: true,
            email: true,
            role: true,
            staffRole: true,
            password: true,
            isActive: true,
          }
        })

        const logLoginFailure = () =>
          logAuditEvent({
            performedById: null,
            action: 'LOGIN_FAILURE',
            targetType: 'User',
            details: { email },
          }).catch(() => {})

        if (!user) {
          devLog('[auth] No user found for email:', email)
          await logLoginFailure()
          return null
        }
        if (user.isActive === false) {
          devLog('[auth] User account is deactivated:', user.email)
          await logLoginFailure()
          return null
        }
        if (!user.password) {
          devLog('[auth] User has no password set (OAuth-only account?):', user.email)
          await logLoginFailure()
          return null
        }

        const isValid = await bcrypt.compare(credentials.password, user.password)
        if (!isValid) {
          devLog('[auth] Password mismatch for:', user.email)
          await logLoginFailure()
          return null
        }

        // Return the shape NextAuth expects
        return {
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
          staffRole: user.staffRole,
        }
      } catch (err) {
        console.error('[auth] Unexpected error in Credentials authorize:', err)
        return null
      }
    },
  }),
]

if (process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET) {
  providers.push(
    GoogleProvider({
      clientId: process.env.GOOGLE_CLIENT_ID,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET,
    })
  )
}

export { getServerSession } from "next-auth";

export const authOptions: NextAuthOptions = {
  providers,

  session: {
    strategy: "jwt" as const,
  },

  callbacks: {
    async signIn({ user, account, profile }) {
      // Handle Google users: ensure they exist in our Prisma DB with a real UUID + role
      if (account?.provider === "google" && user?.email) {
        const email = user.email.toLowerCase()

        try {
          const existing = await prisma.user.findUnique({
            where: { email },
            select: { id: true, role: true, staffRole: true, isActive: true, dataProcessingConsentAt: true }
          })

          if (existing?.isActive === false) {
            devLog('[auth] Google sign-in blocked for deactivated user:', email)
            return false
          }

          // Support promoting specific real Gmail accounts to admin automatically
          const adminEmails = (process.env.ADMIN_EMAILS || '')
            .split(',')
            .map((e) => e.trim().toLowerCase())
            .filter(Boolean)

          const shouldBeAdmin = adminEmails.includes(email)

          if (!existing) {
            const newUser = await prisma.user.create({
              data: {
                name: user.name || profile?.name || "Google User",
                email,
                role: shouldBeAdmin ? 'admin' : 'buyer',
              },
            })
            user.id = newUser.id
            user.role = newUser.role
            ;(user as { adsSignup?: boolean }).adsSignup = true

            import('@/lib/admin-notifications')
              .then(({ notifyAdminsNewSignup }) =>
                notifyAdminsNewSignup({
                  name: newUser.name,
                  email: newUser.email,
                  role: newUser.role,
                  viaGoogle: true,
                })
              )
              .catch((e) => devLog('[auth] Admin signup email failed (non-fatal):', e))

            // Session must finish first. ConsentGate sends users without consent to /consent.
            return true
          } else if (!existing.dataProcessingConsentAt) {
            user.id = existing.id
            user.role = shouldBeAdmin ? 'admin' : existing.role
            ;(user as { staffRole?: string | null }).staffRole = existing.staffRole
            return true
          } else {
            // If this Gmail is listed as admin, upgrade the role on login
            const finalRole = shouldBeAdmin ? 'admin' : existing.role
            if (finalRole !== existing.role) {
              const updated = await prisma.user.update({
                where: { email },
                data: { role: finalRole },
              })
              user.role = updated.role
            } else {
              user.role = existing.role
            }
            ;(user as { staffRole?: string | null }).staffRole = existing.staffRole
            user.id = existing.id
          }
        } catch (err) {
          // DB unreachable or other transient error — still allow the OAuth sign-in
          // (the provider already authenticated the user). Session will be minimal until DB recovers.
          devLog('[auth] signIn Google DB operation failed (non-fatal, allowing sign-in):', err)
          // user.id etc. may be missing, but NextAuth will still create a session from the provider user
        }
      }
      return true
    },

    async jwt({ token, user, trigger, session }) {
      const t = token as JWT
      if (user) {
        t.id = user.id
        t.role = user.role || "buyer"
        const signInStaffRole = (user as { staffRole?: string | null }).staffRole
        t.staffRole = isStaffRole(signInStaffRole) ? signInStaffRole : undefined
        if ((user as { adsSignup?: boolean }).adsSignup) t.adsSignup = true
        // Populate profile fields at signin time only (avoids per-request DB in session)
        // If profile edited later, client can refresh session or re-login for instant reflect
        try {
          const dbUser = await prisma.user.findUnique({
            where: { id: user.id as string },
            select: {
              name: true,
              role: true,
              staffRole: true,
              tagline: true,
              profilePicture: true,
              coverImageUrl: true,
              businessName: true,
              bio: true,
              phone: true,
              whatsapp: true,
              instagram: true,
              facebook: true,
              city: true,
              latitude: true,
              longitude: true,
              serviceRadiusKm: true,
              rating: true,
              reviewCount: true,
              referredById: true,
            }
          })
          if (dbUser) {
            if (isUserRole(dbUser.role)) t.role = dbUser.role
            t.staffRole = isStaffRole(dbUser.staffRole) ? dbUser.staffRole : undefined
            t.name = dbUser.name
            t.tagline = dbUser.tagline
            t.profilePicture = dbUser.profilePicture
            t.coverImageUrl = dbUser.coverImageUrl
            t.businessName = dbUser.businessName
            t.bio = dbUser.bio
            t.phone = dbUser.phone
            t.whatsapp = dbUser.whatsapp
            t.instagram = dbUser.instagram
            t.facebook = dbUser.facebook
            t.city = dbUser.city
            t.latitude = dbUser.latitude
            t.longitude = dbUser.longitude
            t.serviceRadiusKm = dbUser.serviceRadiusKm
            t.rating = dbUser.rating
            t.reviewCount = dbUser.reviewCount
            t.referredById = dbUser.referredById
          }
        } catch (err) {
          // Non-fatal: allow basic session from the provider user object
          devLog('[auth] jwt DB enrichment failed (non-fatal):', err)
        }
      }

      // Support client-side session.update({ ... }) calls from profile editors
      // This lets saves reflect immediately without requiring a full re-login or page reload.
      if (trigger === 'update' && session) {
        const update = session as SessionUpdatePayload
        // Never trust client-provided role — prevents session.update({ role: 'admin' }) escalation
        if (update.name !== undefined) t.name = update.name
        if (update.tagline !== undefined) t.tagline = update.tagline
        const pic = update.profilePicture ?? update.image
        if (pic !== undefined) {
          t.profilePicture = pic
        }
        if (update.coverImageUrl !== undefined) t.coverImageUrl = update.coverImageUrl
        if (update.businessName !== undefined) t.businessName = update.businessName
        if (update.bio !== undefined) t.bio = update.bio
        if (update.phone !== undefined) t.phone = update.phone
        if (update.whatsapp !== undefined) t.whatsapp = update.whatsapp
        if (update.instagram !== undefined) t.instagram = update.instagram
        if (update.facebook !== undefined) t.facebook = update.facebook
        // city can come as 'city' (main profile) or 'location' (seller profile form)
        if (update.city !== undefined) t.city = update.city
        else if (update.location !== undefined) t.city = update.location
        if (update.latitude !== undefined) t.latitude = update.latitude
        if (update.longitude !== undefined) t.longitude = update.longitude
        if (update.serviceRadiusKm !== undefined) t.serviceRadiusKm = update.serviceRadiusKm

        // === Impersonation support (admin or admin_assistant, signed token from /api/admin/impersonate) ===
        if (update.impersonationToken) {
          const verified = verifyImpersonationToken(update.impersonationToken)
          if (verified && verified.adminId === t.id) {
            try {
              const actor = await prisma.user.findUnique({
                where: { id: verified.adminId },
                select: { role: true, staffRole: true, isActive: true },
              })
              if (canActAsImpersonator(actor)) {
                t.impersonatorId = verified.adminId
                t.impersonatedUserId = verified.targetUserId
              }
            } catch (e) {
              devLog('[auth] Impersonation token actor check failed', e)
            }
          }
        }

        if (update.stopImpersonation) {
          const realAdminId = t.impersonatorId || t.id
          // Clear impersonation flags
          delete t.impersonatedUserId
          delete t.impersonatorId
          // Re-load the real admin's identity so the session becomes the admin again
          if (realAdminId) {
            try {
              const realAdmin = await prisma.user.findUnique({
                where: { id: realAdminId },
                select: {
                  id: true, name: true, role: true, staffRole: true, email: true,
                  tagline: true, profilePicture: true, businessName: true,
                  bio: true, phone: true, whatsapp: true, instagram: true, facebook: true,
                  city: true, latitude: true, longitude: true, serviceRadiusKm: true,
                  rating: true, reviewCount: true, referredById: true,
                }
              })
              if (realAdmin) {
                t.id = realAdmin.id
                t.role = realAdmin.role || 'admin'
                t.staffRole = isStaffRole(realAdmin.staffRole) ? realAdmin.staffRole : undefined
                t.name = realAdmin.name
                t.email = realAdmin.email
                t.tagline = realAdmin.tagline
                t.profilePicture = realAdmin.profilePicture
                t.businessName = realAdmin.businessName
                t.bio = realAdmin.bio
                t.phone = realAdmin.phone
                t.whatsapp = realAdmin.whatsapp
                t.instagram = realAdmin.instagram
                t.facebook = realAdmin.facebook
                t.city = realAdmin.city
                t.latitude = realAdmin.latitude
                t.longitude = realAdmin.longitude
                t.serviceRadiusKm = realAdmin.serviceRadiusKm
                t.rating = realAdmin.rating ?? 0
                t.reviewCount = realAdmin.reviewCount ?? 0
                t.referredById = realAdmin.referredById ?? null
              }
            } catch (e) {
              devLog('[auth] Failed to restore admin after stopping impersonation', e)
            }
          }
        }

        await syncMarketplaceRoleFromDb(t)
      }

      // === Impersonation override (applies on every token resolution / refresh) ===
      // If the token carries an impersonatedUserId (set via update or persisted in JWT),
      // we override the visible identity (id, role, profile fields) with the target's data.
      // The original admin id is kept in impersonatorId so we can stop later.
      if (t.impersonatedUserId && t.impersonatorId) {
        // Re-verify actor on every token refresh — revoke if they lost panel access
        try {
          const impersonator = await prisma.user.findUnique({
            where: { id: t.impersonatorId },
            select: { role: true, staffRole: true, isActive: true },
          })
          if (!canActAsImpersonator(impersonator)) {
            delete t.impersonatedUserId
            delete t.impersonatorId
            delete t.impersonating
            return token
          }
        } catch (e) {
          devLog('[auth] Impersonation actor re-check failed (non-fatal)', e)
        }
      }

      if (t.impersonatedUserId && t.impersonatorId) {
        try {
          const target = await prisma.user.findUnique({
            where: { id: t.impersonatedUserId },
            select: {
              id: true,
              name: true,
              role: true,
              staffRole: true,
              email: true,
              tagline: true,
              profilePicture: true,
              businessName: true,
              bio: true,
              phone: true,
              whatsapp: true,
              instagram: true,
              facebook: true,
              city: true,
              latitude: true,
              longitude: true,
              serviceRadiusKm: true,
              rating: true,
              reviewCount: true,
              referredById: true,
            }
          })
          if (target) {
            // Save who the real admin is (if not already recorded)
            if (!t.impersonatorId) {
              t.impersonatorId = t.id
            }
            // Override visible session identity with the impersonated user
            t.id = target.id
            t.role = target.role || 'buyer'
            t.staffRole = isStaffRole(target.staffRole) ? target.staffRole : undefined
            t.name = target.name
            t.email = target.email
            t.tagline = target.tagline
            t.profilePicture = target.profilePicture
            t.businessName = target.businessName
            t.bio = target.bio
            t.phone = target.phone
            t.whatsapp = target.whatsapp
            t.instagram = target.instagram
            t.facebook = target.facebook
            t.city = target.city
            t.latitude = target.latitude
            t.longitude = target.longitude
            t.serviceRadiusKm = target.serviceRadiusKm
            t.rating = target.rating ?? 0
            t.reviewCount = target.reviewCount ?? 0
            t.referredById = target.referredById ?? null
            t.impersonating = true
          }
        } catch (e) {
          devLog('[auth] Impersonation user load failed (non-fatal)', e)
        }
      }

      await syncMarketplaceRoleFromDb(t)
      return token
    },

    async session({ session, token }) {
      const t = token as JWT
      const effectiveUserId = t?.id as string | undefined

      let dbRole: string | undefined
      let dbStaffRole: string | null | undefined
      if (effectiveUserId) {
        try {
          const activeUser = await prisma.user.findUnique({
            where: { id: effectiveUserId },
            select: { isActive: true, role: true, staffRole: true },
          })
          if (activeUser?.isActive === false) {
            return { ...session, user: undefined, expired: true }
          }
          dbRole = activeUser?.role
          dbStaffRole = activeUser?.staffRole
        } catch (e) {
          devLog('[auth] session isActive check failed (non-fatal)', e)
        }
      }

      if (session.user) {
        const su = session.user as ExtendedSessionUser
        su.id = t.id as string
        // Prefer DB role so admin role changes apply without forcing a re-login
        su.role = isUserRole(dbRole)
          ? dbRole
          : isUserRole(t.role)
            ? t.role
            : 'buyer'
        su.staffRole = isStaffRole(dbStaffRole)
          ? dbStaffRole
          : isStaffRole(t.staffRole)
            ? t.staffRole
            : null

        // Profile fields come from token (populated at signin/jwt to avoid N+1 DB per session)
        if (t.name) su.name = t.name
        if (t.tagline !== undefined) su.tagline = t.tagline
        if (t.profilePicture != null) {
          su.image = t.profilePicture
          su.profilePicture = t.profilePicture
        }
        su.coverImageUrl = t.coverImageUrl ?? null
        su.businessName = t.businessName
        su.bio = t.bio
        su.phone = t.phone
        su.whatsapp = t.whatsapp
        su.instagram = t.instagram
        su.facebook = t.facebook
        if (t.adsSignup) (su as { adsSignup?: boolean }).adsSignup = true
        su.city = t.city
        su.latitude = t.latitude
        su.longitude = t.longitude
        su.serviceRadiusKm = t.serviceRadiusKm
        su.rating = t.rating ?? 0
        su.reviewCount = t.reviewCount ?? 0
        su.referredById = t.referredById ?? null

        // Impersonation flags (visible to all UI so we can show the banner + stop button)
        su.impersonatorId = t.impersonatorId || null
        su.isImpersonating = !!t.impersonatorId
      }
      return session
    },
  },

  events: {
    async signIn({ user }) {
      if (!user?.id) return
      try {
        await prisma.user.update({
          where: { id: user.id },
          data: { lastLoginAt: new Date() },
        })
      } catch (e) {
        devLog('[auth] lastLoginAt update failed (non-fatal):', e)
      }
    },
  },

  pages: {
    signIn: "/login",
    error: "/login/error",   // Use our nice error page instead of the default /api/auth/error
  },
}
