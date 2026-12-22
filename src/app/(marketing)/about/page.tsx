import Link from 'next/link';
import { Mail, MapPin, MessageCircle } from 'lucide-react';
import { PublicPageShell } from '@/components/marketing/PublicPageShell';
import { BRAND_LOGO_PATH } from '@/lib/brand';
import {
  buildPublicPageMetadata,
  getPublicSiteInfo,
  PUBLIC_SITE_URL,
} from '@/lib/public-site';

const OFFICE_STREET = 'Carrera 27 # 37-33';
const OFFICE_CITY = 'Bucaramanga';
const OFFICE_REGION = 'Santander';
const OFFICE_COUNTRY = 'Colombia';
const OFFICE_LINE = `${OFFICE_STREET}, ${OFFICE_CITY}, ${OFFICE_REGION}, ${OFFICE_COUNTRY}`;
const OFFICE_MAPS_URL = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(OFFICE_LINE)}`;

export const metadata = buildPublicPageMetadata({
  title: 'Nosotros • Sobre OigaGIG',
  description:
    'OigaGIG nació en un café de Zapatoca. Conecta oficios y talentos de Colombia con quien los necesita, con chat y pagos locales. Oficina en Bucaramanga.',
  path: '/about',
  keywords: [
    'sobre oigagig',
    'quienes somos',
    'contacto oigagig',
    'oficina bucaramanga',
    'carrera 27 37-33',
    'marketplace colombia',
    'servicios locales',
  ],
});

export default async function AboutPage() {
  const site = await getPublicSiteInfo();

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: site.siteName,
    url: PUBLIC_SITE_URL,
    description: site.siteTagline,
    logo: `${PUBLIC_SITE_URL}${BRAND_LOGO_PATH}`,
    address: {
      '@type': 'PostalAddress',
      streetAddress: OFFICE_STREET,
      addressLocality: OFFICE_CITY,
      addressRegion: OFFICE_REGION,
      addressCountry: 'CO',
    },
    contactPoint: {
      '@type': 'ContactPoint',
      contactType: 'customer support',
      email: site.supportEmail,
      telephone: site.supportPhone || undefined,
      areaServed: 'CO',
      availableLanguage: ['Spanish'],
    },
  };

  return (
    <PublicPageShell
      siteName={site.siteName}
      title="Nosotros"
      subtitle="Una plataforma hecha en Colombia para conectar a quien necesita un servicio con quien sabe hacerlo bien."
    >
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      <div className="prose prose-zinc dark:prose-invert max-w-none">
        <section className="mb-10 space-y-4 text-zinc-600 dark:text-zinc-400 leading-relaxed">
          <h2 className="text-2xl font-semibold text-foreground mb-3">Cómo empezó</h2>
          <p>
            En un café pequeño de Zapatoca vimos cómo se mueve un pueblo en la mañana. Entran y salen
            los vecinos. Alguien necesita un plomero. Otro conoce a quien arregla techos. Una señora
            cose casi cualquier cosa si uno pregunta a la persona correcta. Un joven que espera el bus
            hace domicilios si la ruta le sirve. Nada de eso estaba anunciado. Vivía en a quién ya conocías.
          </p>
          <p>
            Ese era el patrón. En Colombia, si quieres algo, tienes que conocer a alguien. Los oficios
            estaban en todas partes. Lo que faltaba era una forma de encontrarlos sin pertenecer ya al círculo correcto.
          </p>
          <p>
            No era una idea nueva para nosotros. Llevábamos años recorriendo pueblos en busca de lo que
            la gente hacía. Pedíamos por teléfono, sin ver más que fotos de WhatsApp. Luego buscábamos
            quién lo enviara, o manejábamos dos horas de ida y cuatro de vuelta. Cada viaje terminaba igual.
            Algo bueno existía, y casi nadie fuera de ese pueblo iba a encontrarlo.
          </p>
          <p>Siempre supimos que nos tocaba a nosotros arreglarlo.</p>
        </section>

        <section className="mb-10 space-y-4 text-zinc-600 dark:text-zinc-400 leading-relaxed">
          <h2 className="text-2xl font-semibold text-foreground mb-3">El puente</h2>
          <p>
            {site.siteName} empezó como un puente. El perfil es de la persona, no de una ficha de producto,
            porque en Colombia la confianza empieza por una cara y un nombre. Verificación. Chat dentro de
            la plataforma. Y pagos que se sienten locales, los que la gente ya usa, para que quien vende
            en un pueblo sienta que le paga alguien de su propia comunidad, no una app extranjera.
          </p>
          <p>
            Lo primero fue simple. Colombianos con un oficio o un talento, publicando lo que saben hacer.
            Las categorías se dejaron abiertas a propósito. Si se puede hacer, cabe. La lista creció con la gente.
          </p>
          <p>
            Después vino lo difícil. Los vendedores querían compradores, y no estábamos trayendo suficientes.
            La oferta fue fácil. La demanda es el trabajo de verdad, y sigue siéndolo. Hoy {site.siteName} está buscando compradores.
          </p>
        </section>

        <section className="mb-10 space-y-4 text-zinc-600 dark:text-zinc-400 leading-relaxed">
          <h2 className="text-2xl font-semibold text-foreground mb-3">Para qué existe</h2>
          <p>
            La meta nunca fue un marketplace ordenado. Era esto. Que cualquiera pueda armar su propio
            negocio, un segundo ingreso, o el ingreso que se multiplica. Una tejedora de un pueblo de
            montaña vendiendo en Bogotá. Un técnico en Bucaramanga reservado por alguien que nunca habría
            sabido su nombre. Un local que cualquier colombiano puede abrir sin salir de su casa.
          </p>
          <p>El café no inventó el problema. Solo lo hizo imposible de ignorar.</p>
        </section>
      </div>

      <section className="rounded-2xl border border-border bg-card p-6 md:p-8">
        <h2 className="text-2xl font-semibold mb-4">Contacto</h2>
        <p className="text-zinc-600 dark:text-zinc-400 mb-6">
          ¿Tienes preguntas, sugerencias o necesitas ayuda? Estamos para ti.
        </p>

        <ul className="space-y-4">
          <li className="flex items-start gap-3">
            <Mail className="h-5 w-5 text-orange-600 mt-0.5 shrink-0" />
            <div>
              <p className="font-medium">Correo de soporte</p>
              <a
                href={`mailto:${site.supportEmail}`}
                className="text-orange-600 hover:underline"
              >
                {site.supportEmail}
              </a>
            </div>
          </li>

          {site.supportPhone ? (
            <li className="flex items-start gap-3">
              <MessageCircle className="h-5 w-5 text-orange-600 mt-0.5 shrink-0" />
              <div>
                <p className="font-medium">WhatsApp / Teléfono</p>
                <a
                  href={`https://wa.me/${site.supportPhone.replace(/\D/g, '')}`}
                  className="text-orange-600 hover:underline"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {site.supportPhone}
                </a>
              </div>
            </li>
          ) : null}

          <li className="flex items-start gap-3">
            <MapPin className="h-5 w-5 text-orange-600 mt-0.5 shrink-0" />
            <div>
              <p className="font-medium">Oficina</p>
              <a
                href={OFFICE_MAPS_URL}
                className="text-orange-600 hover:underline"
                target="_blank"
                rel="noopener noreferrer"
              >
                {OFFICE_LINE}
              </a>
            </div>
          </li>

          <li className="flex items-start gap-3">
            <MapPin className="h-5 w-5 text-orange-600 mt-0.5 shrink-0" />
            <div>
              <p className="font-medium">Cobertura</p>
              <p className="text-zinc-600 dark:text-zinc-400">
                Bogotá, Medellín, Cali, Bucaramanga y ciudades de todo Colombia
              </p>
            </div>
          </li>
        </ul>

        <div className="mt-6 flex flex-wrap gap-3">
          <Link
            href="/faq"
            className="text-sm font-medium text-orange-600 hover:underline"
          >
            Ver preguntas frecuentes →
          </Link>
          <Link
            href="/signup"
            className="text-sm font-medium text-orange-600 hover:underline"
          >
            Crear cuenta →
          </Link>
        </div>
      </section>
    </PublicPageShell>
  );
}
