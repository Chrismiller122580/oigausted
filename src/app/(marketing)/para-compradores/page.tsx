import Link from 'next/link';
import { getServerSession } from 'next-auth';
import {
  Bell,
  CreditCard,
  MapPin,
  MessageCircle,
  Package,
  Search,
  ShieldCheck,
  Sparkles,
  Star,
  BadgeCheck,
  Lock,
  Shield,
  Zap,
  Clock,
  Heart,
} from 'lucide-react';
import { authOptions } from '@/lib/auth';
import { PublicPageShell } from '@/components/marketing/PublicPageShell';
import {
  BuyerLandingCTA,
  type BuyerLandingUserState,
} from '@/components/marketing/BuyerLandingCTA';
import {
  buildPublicPageMetadata,
  getPublicSiteInfo,
  JOIN_FAQS,
} from '@/lib/public-site';
import { trustBadges } from '@/lib/design-tokens';

export const metadata = buildPublicPageMetadata({
  title: 'Para compradores • Encuentra y contrata servicios en OigaGIG',
  description:
    'Encuentra plomeros, limpieza, belleza y más cerca de ti. Registro gratis, reserva en minutos y paga seguro con Nequi, PSE o tarjeta.',
  path: '/para-compradores',
  keywords: [
    'contratar servicios colombia',
    'buscar profesionales oigagig',
    'marketplace servicios locales',
    'plomero bucaramanga',
    'pagos seguros wompi',
  ],
});

const POPULAR = [
  { emoji: '🔧', name: 'Plomería', href: '/gigs?categoria=Plomería%20y%20Fontanería' },
  { emoji: '🧹', name: 'Limpieza', href: '/gigs?categoria=Limpieza%20de%20Hogar%20y%20Oficinas' },
  { emoji: '💄', name: 'Belleza', href: '/gigs?categoria=Belleza%20y%20Maquillaje%20a%20Domicilio' },
  { emoji: '🚚', name: 'Mudanzas', href: '/gigs?categoria=Transporte%20y%20Mudanzas' },
  { emoji: '🏠', name: 'Reparaciones', href: '/gigs?categoria=Reparaciones%20y%20Mantenimiento%20del%20Hogar' },
  { emoji: '📸', name: 'Foto y video', href: '/gigs?categoria=Fotografía%20y%20Video' },
  { emoji: '🚗', name: 'Autos', href: '/gigs?categoria=Venta%20de%20Autos%20y%20Vehículos' },
  { emoji: '💻', name: 'Tecnología', href: '/gigs?categoria=Reparación%20de%20Computadores%20y%20Electrónica' },
];

const STEPS = [
  {
    step: '1',
    title: 'Busca lo que necesitas',
    body: 'Elige categoría o ciudad. Ve precios, fotos y reseñas antes de decidir.',
    icon: Search,
  },
  {
    step: '2',
    title: 'Reserva o chatea',
    body: 'Si el gig tiene reserva instantánea, paga en un toque. Si no, chatea y acuerda.',
    icon: Zap,
  },
  {
    step: '3',
    title: 'Paga seguro',
    body: 'Nequi, PSE o tarjeta con Wompi. Tu pago queda protegido hasta que confirmes el servicio.',
    icon: CreditCard,
  },
  {
    step: '4',
    title: 'Sigue y califica',
    body: 'Recibe actualizaciones y deja tu reseña. Así otros compradores eligen mejor.',
    icon: Star,
  },
];

const BENEFITS = [
  { icon: Sparkles, title: 'Gratis para ti', text: 'Crear cuenta y explorar no cuesta nada.' },
  { icon: MapPin, title: 'Cerca de ti', text: 'Servicios locales en Colombia, filtrados por ciudad y mapa.' },
  { icon: Star, title: 'Reseñas reales', text: 'Mira calificaciones antes de contratar.' },
  { icon: ShieldCheck, title: 'Pago protegido', text: 'El dinero se libera cuando confirmas que el servicio se hizo.' },
  { icon: MessageCircle, title: 'Chat directo', text: 'Habla con el profesional sin intermediarios.' },
  { icon: Clock, title: 'Rápido', text: 'Reserva instantánea en gigs que lo permiten. Sin esperar.' },
];

const trustIcons = {
  star: Star,
  check: BadgeCheck,
  lock: Lock,
  shield: Shield,
} as const;

const MINI_FAQ = JOIN_FAQS.filter(
  (item) =>
    item.category === 'buyer' ||
    item.id === 'free-to-join' ||
    item.id === 'payment-methods',
);

function resolveUserState(role?: string | null): BuyerLandingUserState {
  const r = (role || '').toLowerCase();
  if (r === 'seller') return 'seller';
  if (r === 'admin') return 'admin';
  if (r === 'buyer') return 'buyer';
  return 'guest';
}

function bottomCtaCopy(userState: BuyerLandingUserState, siteName: string) {
  if (userState === 'buyer') {
    return {
      title: '¿Qué necesitas hoy?',
      body: 'Explora gigs, reserva en minutos y paga seguro.',
    };
  }
  if (userState === 'seller' || userState === 'admin') {
    return {
      title: 'También puedes contratar',
      body: `Como vendedor también encuentras profesionales en ${siteName}.`,
    };
  }
  return {
    title: 'Empieza gratis en 1 minuto',
    body: 'Crea tu cuenta y encuentra el servicio que necesitas hoy.',
  };
}

export default async function ParaCompradoresPage() {
  const [site, session] = await Promise.all([
    getPublicSiteInfo(),
    getServerSession(authOptions),
  ]);

  const userState = session?.user
    ? resolveUserState(session.user.role)
    : 'guest';

  const bottomCta = bottomCtaCopy(userState, site.siteName);

  return (
    <PublicPageShell
      siteName={site.siteName}
      title="Encuentra el servicio que necesitas hoy"
      subtitle="Plomeros, limpieza, belleza y más cerca de ti. Registro gratis. Pago seguro con Nequi, PSE o tarjeta."
    >
      <div className="space-y-16">
        {/* Hero CTA */}
        <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-orange-500 to-orange-600 text-white p-8 sm:p-12">
          <div className="relative z-10 max-w-xl">
            <p className="text-orange-100 text-sm font-medium mb-2">Para compradores en Colombia</p>
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight">
              Contrata profesionales locales sin complicaciones
            </h2>
            <p className="mt-3 text-orange-50 text-lg">
              Compara precios y reseñas, reserva en minutos y paga protegido.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <BuyerLandingCTA userState={userState} />
            </div>
          </div>
          <div className="absolute -right-10 -bottom-10 opacity-20">
            <Heart className="w-48 h-48" />
          </div>
        </section>

        {/* Popular categories */}
        <section>
          <h2 className="text-2xl font-semibold mb-2">Lo más buscado</h2>
          <p className="text-zinc-500 mb-6">Empieza por una categoría o explora todo.</p>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {POPULAR.map((c) => (
              <Link
                key={c.name}
                href={c.href}
                className="group flex flex-col items-center justify-center gap-2 rounded-2xl border border-border bg-card p-5 hover:border-orange-300 hover:shadow-md transition"
              >
                <span className="text-3xl">{c.emoji}</span>
                <span className="text-sm font-medium group-hover:text-orange-600">{c.name}</span>
              </Link>
            ))}
          </div>
          <div className="mt-4">
            <Link href="/gigs" className="text-orange-600 font-medium hover:underline">
              Ver todos los servicios →
            </Link>
          </div>
        </section>

        {/* How it works */}
        <section>
          <h2 className="text-2xl font-semibold mb-6">Cómo funciona</h2>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {STEPS.map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.step} className="rounded-2xl border border-border bg-card p-5">
                  <div className="flex items-center gap-3 mb-3">
                    <span className="flex h-10 w-10 items-center justify-center rounded-full bg-orange-100 dark:bg-orange-950/50 text-orange-700 font-bold">
                      {item.step}
                    </span>
                    <Icon className="h-5 w-5 text-orange-600" />
                  </div>
                  <h3 className="font-semibold">{item.title}</h3>
                  <p className="text-zinc-600 dark:text-zinc-400 text-sm mt-1">{item.body}</p>
                </div>
              );
            })}
          </div>
        </section>

        {/* Benefits */}
        <section>
          <h2 className="text-2xl font-semibold mb-6">Por qué comprar aquí</h2>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {BENEFITS.map((b) => {
              const Icon = b.icon;
              return (
                <div key={b.title} className="rounded-2xl border border-border bg-card p-5">
                  <Icon className="h-6 w-6 text-orange-600 mb-3" />
                  <h3 className="font-semibold">{b.title}</h3>
                  <p className="text-zinc-600 dark:text-zinc-400 text-sm mt-1">{b.text}</p>
                </div>
              );
            })}
          </div>
        </section>

        {/* Trust */}
        <section className="rounded-2xl border border-border bg-muted/30 p-6">
          <h2 className="text-xl font-semibold mb-4">Confianza y seguridad</h2>
          <ul className="flex flex-wrap gap-3 list-none m-0 p-0">
            {trustBadges.map((badge) => {
              const Icon = trustIcons[badge.icon];
              return (
                <li
                  key={badge.label}
                  className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-4 py-2 text-sm font-medium"
                >
                  <Icon className="h-4 w-4 text-orange-600 shrink-0" aria-hidden />
                  {badge.label}
                </li>
              );
            })}
          </ul>
          <p className="text-sm text-zinc-500 mt-4">
            Pagos con Wompi. Soporte si algo sale mal. Califica al terminar para ayudar a otros.
          </p>
        </section>

        {/* FAQ */}
        <section>
          <h2 className="text-2xl font-semibold mb-4">Preguntas frecuentes</h2>
          <div className="space-y-3">
            {MINI_FAQ.map((item) => (
              <div key={item.id} className="rounded-xl border border-border p-4">
                <h3 className="font-medium">{item.question}</h3>
                <p className="text-zinc-600 dark:text-zinc-400 mt-2 text-sm leading-relaxed">
                  {item.answer}
                </p>
              </div>
            ))}
          </div>
          <p className="mt-4 text-sm text-muted-foreground">
            Más respuestas en{' '}
            <Link href="/faq" className="text-orange-600 hover:underline font-medium">
              preguntas frecuentes
            </Link>
            .
          </p>
        </section>

        {/* Bottom CTA */}
        <section className="rounded-3xl bg-gradient-to-br from-orange-500 to-orange-600 text-white p-8 sm:p-10 text-center">
          <h2 className="text-2xl sm:text-3xl font-bold mb-2">{bottomCta.title}</h2>
          <p className="text-orange-50 mb-6 max-w-lg mx-auto">{bottomCta.body}</p>
          <div className="flex justify-center">
            <BuyerLandingCTA userState={userState} className="justify-center" />
          </div>
        </section>
      </div>
    </PublicPageShell>
  );
}
