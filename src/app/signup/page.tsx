"use client"

import { useState, useEffect, Suspense } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { signIn } from "next-auth/react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import Link from "next/link"
import Logo from "@/components/common/Logo"
import { toast } from 'sonner'
import { getAuthCallbackUrl } from "@/lib/getAuthCallbackUrl"
import { Eye, EyeOff } from "lucide-react"
import { usePlatformConfig } from "@/components/providers/PlatformConfigProvider"
import { trackEvent, trackGoogleAdsSignup } from "@/lib/analytics"
import TurnstileWidget from "@/components/security/TurnstileWidget"
import { BRAND_NAME } from "@/lib/brand"
import { getCountry, normalizeCountryCode, isComingSoonCountry } from "@/lib/countries"

function SignUpClient() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const refCode = searchParams.get('ref') || searchParams.get('referral') || ''
  const countryCode = normalizeCountryCode(searchParams.get('country'))
  const signupCountry = getCountry(countryCode)

  const [formData, setFormData] = useState({
    name: "",
    email: "",
    password: "",
    role: "buyer" as "buyer" | "seller",
    buyerCity: "",
    buyerInterests: [] as string[],
    buyerUrgency: "browsing",
  })
  const [dataConsent, setDataConsent] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  const [showPassword, setShowPassword] = useState(false)
  const [googleEnabled, setGoogleEnabled] = useState(false);
  const [turnstileEnabled, setTurnstileEnabled] = useState(false);
  const [turnstileSiteKey, setTurnstileSiteKey] = useState<string | null>(null);
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const { config: platformConfig } = usePlatformConfig();
  const signupsEnabled = platformConfig?.allowNewSignups ?? true;
  const siteName = platformConfig?.siteName || BRAND_NAME;

  useEffect(() => {
    const roleParam = searchParams.get('role');
    const interest = searchParams.get('interest') || '';
    const city = searchParams.get('city') || '';
    setFormData((prev) => ({
      ...prev,
      role: roleParam === 'seller' || roleParam === 'buyer' ? roleParam : prev.role,
      buyerCity: city || prev.buyerCity,
      buyerInterests: interest && !prev.buyerInterests.includes(interest)
        ? [interest, ...prev.buyerInterests].slice(0, 3)
        : prev.buyerInterests,
    }));
  }, [searchParams]);

  useEffect(() => {
    fetch('/api/auth/config')
      .then(r => r.json())
      .then(g => {
        setGoogleEnabled(g.googleEnabled ?? false);
        setTurnstileEnabled(!!g.turnstileEnabled);
        setTurnstileSiteKey(g.turnstileSiteKey ?? null);
      })
      .catch(() => {
        setGoogleEnabled(false);
        setTurnstileEnabled(false);
      });
  }, []);

  // Handle NextAuth error redirects (e.g. ?error=OAuthSignin) also on signup
  useEffect(() => {
    const urlError = new URLSearchParams(window.location.search).get('error');
    if (urlError) {
      const friendlyMessage = 
        urlError === 'OAuthSignin' 
          ? 'No se pudo iniciar sesión con Google. Use el formulario de correo y contraseña.'
          : 'Hubo un problema al iniciar sesión. Intente de nuevo.';
      
      setError(friendlyMessage);
      
      // Clean the URL
      window.history.replaceState({}, '', '/signup');
    }
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError("")

    if (!dataConsent) {
      setError("Debes autorizar el tratamiento de tus datos personales para continuar.")
      setLoading(false)
      return
    }

    if (turnstileEnabled && !turnstileToken) {
      setError("Completa la verificación anti-bot antes de continuar.")
      setLoading(false)
      return
    }

    try {
      const response = await fetch('/api/auth/signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...formData,
          countryCode,
          referralCode: refCode || undefined,
          turnstileToken,
          dataConsent: true,
        }),
      })

      const data = await response.json()

      if (!response.ok) {
        setError(data.error || "Error al crear la cuenta")
        setLoading(false)
        return
      }

      if (data.pioneer) {
        toast.success(
          `¡Eres el profesional #${data.pioneer.number} en ${data.pioneer.countryName}! Destacado gratis el primer mes.`,
          { duration: 8000 },
        )
      } else if (data.comingSoonCountry && formData.role === 'buyer' && signupCountry) {
        toast.success(`Te avisaremos cuando ${signupCountry.name} esté en vivo.`)
      } else {
        toast.success(`¡Registro exitoso como ${formData.role === "buyer" ? "Comprador" : "Vendedor"}!`)
      }

      // Auto sign-in so the user lands inside the app immediately
      const loginResult = await signIn('credentials', {
        email: formData.email,
        password: formData.password,
        redirect: false,
      })

      if (loginResult?.ok) {
        trackEvent('signup_completed', {
          role: formData.role,
          has_referral: Boolean(refCode),
        })
        trackGoogleAdsSignup()
        // Keep loading true until navigation so the form doesn't flash back
        if (formData.role === "seller") {
          router.push(getAuthCallbackUrl("/seller"))
        } else {
          router.push(getAuthCallbackUrl("/"))
        }
        return
      }
      // Fallback: send them to login page
      router.push(getAuthCallbackUrl("/login"))
    } catch (err) {
      setError("Error de conexión. Inténtalo de nuevo.")
      setLoading(false)
    }
  }

  const handleGoogleSignIn = async () => {
    if (!dataConsent) {
      setError('Debe autorizar el tratamiento de sus datos personales antes de continuar con Google.');
      document.getElementById('dataConsent')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    const fromQuery = new URLSearchParams(window.location.search).get('callbackUrl');
    const callbackUrl = fromQuery || getAuthCallbackUrl('/');

    try {
      const { signInWithGoogle } = await import('@/lib/capacitor-native');
      await signInWithGoogle(callbackUrl);
    } catch (err) {
      console.error('Google sign-in error:', err);
      setError('Error al registrarse con Google. Intenta con el formulario.');
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-yellow-400 via-orange-500 to-red-600 flex items-center justify-center p-4 sm:p-6">
      <div className="bg-card rounded-3xl max-w-md w-full shadow-2xl overflow-hidden">
        
        {/* Hero with Logo */}
        <div className="bg-gradient-to-r from-orange-500 to-red-600 p-8 sm:p-10 text-white text-center">
          <div className="flex justify-center mb-6">
            <Logo size={88} variant="hero" linkClassName="justify-center drop-shadow-lg" />
          </div>
          <h1 className="text-3xl sm:text-4xl font-bold">¡Bienvenido a {siteName}!</h1>
          <p className="mt-2 text-white/90">Crea tu cuenta y comienza a conectar</p>
        </div>

        <div className="p-6 sm:p-10 space-y-8">
          {signupCountry && isComingSoonCountry(signupCountry.code) && (
            <div className="p-4 bg-blue-50 border border-blue-200 rounded-2xl text-sm text-blue-900">
              <div className="font-semibold">
                {signupCountry.flag} Registro en {signupCountry.name}
              </div>
              <div className="mt-1 text-blue-800">
                {formData.role === 'seller'
                  ? `Te registras como pionero en ${signupCountry.name}. Los primeros ${signupCountry.pioneerLimit} profesionales obtienen beneficios especiales.`
                  : `Te avisaremos cuando ${signupCountry.name} esté en vivo.`}
              </div>
            </div>
          )}
          {error && (
            <p className="text-red-600 text-sm text-center font-medium bg-red-50 p-3 rounded-2xl">
              {error}
            </p>
          )}

          {!signupsEnabled && (
            <div className="mb-6 p-4 bg-amber-50 border border-amber-200 rounded-2xl text-sm">
              <div className="font-semibold text-amber-700">Registros deshabilitados</div>
              <div className="text-amber-600 mt-1">El administrador ha cerrado temporalmente los nuevos registros en {siteName}. El formulario está deshabilitado.</div>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-6">
            <div>
              <Label htmlFor="name" className="text-sm font-medium">Nombre Completo</Label>
              <Input id="name" type="text" value={formData.name} onChange={(e) => setFormData({ ...formData, name: e.target.value })} placeholder="Juan Pérez" required disabled={!signupsEnabled} className="mt-1.5 h-12 text-base" />
            </div>
            <div>
              <Label htmlFor="email" className="text-sm font-medium">Correo Electrónico</Label>
              <Input id="email" type="email" value={formData.email} onChange={(e) => setFormData({ ...formData, email: e.target.value })} placeholder="usted@correo.com" required disabled={!signupsEnabled} className="mt-1.5 h-12 text-base" />
            </div>
            <div>
              <Label htmlFor="password" className="text-sm font-medium">Contraseña</Label>
              <div className="relative mt-1.5">
                <Input id="password" type={showPassword ? "text" : "password"} value={formData.password} onChange={(e) => setFormData({ ...formData, password: e.target.value })} placeholder="••••••••" required disabled={!signupsEnabled} className="h-12 text-base pr-10" />
                <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground" disabled={!signupsEnabled}>
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>
            <div>
              <Label className="text-sm font-medium">Registrarme como</Label>
              <div className="flex gap-4 mt-3">
                <Button type="button" variant={formData.role === "buyer" ? "default" : "outline"} onClick={() => setFormData({ ...formData, role: "buyer" })} className="flex-1 py-6 text-base" disabled={!signupsEnabled}>Comprador</Button>
                <Button type="button" variant={formData.role === "seller" ? "default" : "outline"} onClick={() => setFormData({ ...formData, role: "seller" })} className="flex-1 py-6 text-base" disabled={!signupsEnabled}>Vendedor</Button>
              </div>

            {formData.role === "buyer" && (
              <div className="space-y-3 rounded-xl border p-4">
                <p className="text-sm font-medium">Para recomendarte servicios</p>
                <Input
                  placeholder="Tu ciudad (ej. Bucaramanga)"
                  value={formData.buyerCity}
                  onChange={(e) => setFormData({ ...formData, buyerCity: e.target.value })}
                  className="h-11"
                />
                <div className="flex flex-wrap gap-1.5">
                  {["Limpieza de Hogar y Oficinas","Plomería y Fontanería","Belleza y Maquillaje a Domicilio","Fotografía y Video","Reparaciones y Mantenimiento del Hogar","Mensajería y Delivery","Cocina Casera y Catering","Diseño Gráfico y Logos"].map((name) => {
                    const on = formData.buyerInterests.includes(name)
                    return (
                      <button
                        key={name}
                        type="button"
                        onClick={() => setFormData({
                          ...formData,
                          buyerInterests: on
                            ? formData.buyerInterests.filter((x) => x !== name)
                            : formData.buyerInterests.length >= 3 ? formData.buyerInterests : [...formData.buyerInterests, name],
                        })}
                        className={`rounded-full border px-3 py-1 text-xs ${on ? "bg-orange-600 text-white border-orange-600" : "bg-background"}`}
                      >
                        {name}
                      </button>
                    )
                  })}
                </div>
                <p className="text-xs text-muted-foreground">Hasta 3. Puedes cambiarlo después.</p>
              </div>
            )}
            </div>

            <div className="flex items-start gap-3 rounded-2xl border-2 border-orange-400 bg-orange-50 p-4 dark:border-orange-500 dark:bg-orange-950/40">
              <input
                id="dataConsent"
                type="checkbox"
                checked={dataConsent}
                onChange={(e) => setDataConsent(e.target.checked)}
                className="mt-1 h-5 w-5 shrink-0 rounded border-gray-400 text-orange-600 focus:ring-orange-500"
                required
                disabled={!signupsEnabled}
              />
              <label htmlFor="dataConsent" className="text-sm leading-relaxed cursor-pointer text-zinc-800 dark:text-zinc-100">
                <span className="font-semibold">¿Autoriza el tratamiento de sus datos personales?</span>
                <span className="block mt-1">
                  Autorizo el tratamiento de mis datos personales conforme a la{" "}
                  <Link href="/privacy" target="_blank" className="text-orange-700 hover:underline font-medium">
                    Política de Tratamiento de Datos Personales
                  </Link>
                  . Obligatorio para crear la cuenta.
                </span>
              </label>
            </div>

            {turnstileEnabled && turnstileSiteKey && (
              <TurnstileWidget
                siteKey={turnstileSiteKey}
                onToken={setTurnstileToken}
                onExpire={() => setTurnstileToken(null)}
                onError={() => setTurnstileToken(null)}
              />
            )}
            <Button
              type="submit"
              className="w-full py-6 text-lg bg-orange-600 hover:bg-orange-700 rounded-2xl font-semibold"
              disabled={loading || !signupsEnabled || !dataConsent || (turnstileEnabled && !turnstileToken)}
            >
              {loading ? "Creando cuenta..." : "Crear Cuenta"}
            </Button>
          </form>

          {googleEnabled && signupsEnabled && (
            <>
              <div className="my-6 relative">
                <div className="absolute inset-0 flex items-center"><div className="w-full border-t border-border" /></div>
                <div className="relative flex justify-center text-xs"><span className="bg-card px-3 text-muted-foreground">o</span></div>
              </div>
              <Button onClick={handleGoogleSignIn} variant="outline" className="w-full py-5 text-base flex items-center justify-center gap-2">
                <svg className="w-5 h-5" viewBox="0 0 24 24" aria-hidden="true">
                  <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.51h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.34z"/>
                  <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                  <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
                  <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
                </svg>
                Registrarme con Google
              </Button>
            </>
          )}

          <div className="text-center text-sm text-muted-foreground pt-2">
            ¿Ya tienes cuenta? <Link href="/login" className="text-orange-600 hover:underline font-medium">Inicia sesión</Link>
          </div>
        </div>
      </div>
    </div>
  )
}

// Suspense wrapper for useSearchParams (ref code support) - fixes prod load errors
export default function SignUpPage() {
  return (
    <Suspense fallback={
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="text-center">
          <div className="animate-spin w-8 h-8 border-4 border-orange-600 border-t-transparent rounded-full mx-auto mb-4"></div>
          <p className="text-muted-foreground">Cargando formulario...</p>
        </div>
      </div>
    }>
      <SignUpClient />
    </Suspense>
  )
}
