"use client"
import Link from "next/link"
import Image from "next/image"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Package, MessageCircle, Star, Clock, RefreshCw, CheckCircle } from "lucide-react"
import { StatCard } from "@/components/ui/stat-card"
import { useSession } from "next-auth/react"
import { useEffect, useMemo, useState } from "react"
import OnboardingTutorial from "@/components/common/OnboardingTutorial"
import { usePlatformConfig } from "@/components/providers/PlatformConfigProvider"
import { markTutorialDismissed, shouldAutoShowTutorial } from "@/lib/tutorial"
import { MegaSearchBar } from "@/components/homepage/MegaSearchBar"
import { getOrderStatusDisplayEs } from "@/lib/order-status"
import { CategoryIcon } from "@/lib/icon-registry"
import { PREFERRED_BUYER_CATEGORIES, compareBuyerListing, isEnglishTitle } from "@/lib/buyer-ranking"

type ReadyGig = {
  id: string
  title: string
  price: number
  category: string | null
  city: string | null
  imageUrl: string | null
  sellerName: string | null
  createdAt?: string | null
}

const FEATURED = [
  "Limpieza de Hogar y Oficinas",
  "Plomería y Fontanería",
  "Belleza y Maquillaje a Domicilio",
  "Diseño Gráfico y Logos",
  "Fotografía y Video",
  "Reparaciones y Mantenimiento del Hogar",
  "Cocina Casera y Catering",
  "Transporte y Mudanzas",
]

function GigTile({ gig }: { gig: ReadyGig }) {
  return (
    <Link
      href={`/gigs/${gig.id}`}
      className="group block overflow-hidden rounded-2xl border bg-card shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
    >
      <div className="relative h-32 bg-gradient-to-br from-orange-50 to-amber-50 dark:from-orange-950/40 dark:to-slate-900">
        {gig.imageUrl ? (
          <Image src={gig.imageUrl} alt="" fill className="object-cover" sizes="280px" />
        ) : (
          <div className="absolute inset-0 flex items-center justify-center">
            <CategoryIcon name={gig.category || "Servicios"} variant="tile" />
          </div>
        )}
      </div>
      <div className="p-3">
        <p className="line-clamp-2 text-sm font-medium">{gig.title}</p>
        <p className="mt-1 truncate text-xs text-muted-foreground">
          {[gig.sellerName, gig.city].filter(Boolean).join(" · ") || "Profesional local"}
        </p>
        <p className="mt-2 font-semibold tabular-nums text-orange-700 dark:text-orange-400">
          ${gig.price.toLocaleString("es-CO")}
        </p>
      </div>
    </Link>
  )
}

export default function BuyerDashboard() {
  const { data: session } = useSession()
  const { config: platformConfig } = usePlatformConfig()
  const [stats, setStats] = useState({
    orders: 0,
    inProgress: 0,
    completed: 0,
    pendingReviews: 0,
  })
  const [pendingReviewOrders, setPendingReviewOrders] = useState<import("@/types/order").OrderDetail[]>([])
  const [recentOrders, setRecentOrders] = useState<import("@/types/order").OrderDetail[]>([])
  const [loading, setLoading] = useState(true)
  const [showTutorial, setShowTutorial] = useState(false)
  const [prefsDone, setPrefsDone] = useState(true)
  const [suggestions, setSuggestions] = useState<ReadyGig[]>([])
  const [saved, setSaved] = useState<ReadyGig[]>([])
  const [ready, setReady] = useState<ReadyGig[]>([])
  const [categoryCounts, setCategoryCounts] = useState<Record<string, number>>({})
  const [buyerCity, setBuyerCity] = useState("")

  const userName = session?.user?.name?.split(" ")[0] || "Comprador"

  useEffect(() => {
    const uid = session?.user?.id
    if (!uid) {
      setLoading(false)
      return
    }

    Promise.all([
      fetch("/api/orders?role=buyer").then((res) => res.json()),
      fetch(`/api/reviews?reviewerId=${uid}&limit=100`).then((res) => res.json()).catch(() => ({ reviews: [] })),
    ])
      .then(([ordersData, reviewsData]) => {
        const orders = Array.isArray(ordersData) ? ordersData : []
        const userReviews = reviewsData.reviews || []
        const completedOrders = orders.filter((o: { status: string }) => o.status === "Completed")
        const reviewedOrderIds = new Set(userReviews.map((r: { orderId?: string }) => r.orderId))
        const pending = completedOrders.filter((o: { id: string }) => !reviewedOrderIds.has(o.id))
        setStats({
          orders: orders.length,
          inProgress: orders.filter((o: { status: string }) => ["Pending", "Paid", "In Progress"].includes(o.status)).length,
          completed: completedOrders.length,
          pendingReviews: pending.length,
        })
        setPendingReviewOrders(pending.slice(0, 3))
        setRecentOrders(orders.slice(0, 4))
      })
      .catch(console.error)
      .finally(() => setLoading(false))

    fetch("/api/buyer/preferences").then((r) => r.json()).then((d) => setPrefsDone(Boolean(d.completed))).catch(() => {})
    fetch("/api/buyer/suggestions")
      .then((r) => r.json())
      .then((d) => {
        setSuggestions(d.gigs || [])
        if (d.city) setBuyerCity(d.city)
      })
      .catch(() => {})
    fetch("/api/buyer/saved").then((r) => r.json()).then((d) => setSaved(d.gigs || [])).catch(() => {})

    Promise.all([
      fetch("/api/gigs?limit=100&page=1").then((r) => r.json()).catch(() => ({ gigs: [] })),
      fetch("/api/gigs?limit=100&page=2").then((r) => r.json()).catch(() => ({ gigs: [] })),
    ]).then(([a, b]) => {
      const all = [...(a.gigs || []), ...(b.gigs || [])] as ReadyGig[]
      const listed = all.filter((g) => (g.title || "").trim().length >= 10 && !isEnglishTitle(g.title))
      const counts: Record<string, number> = {}
      for (const g of listed) {
        if (!g.category) continue
        counts[g.category] = (counts[g.category] || 0) + 1
      }
      setCategoryCounts(counts)
      setReady(
        listed
          .filter((g) => g.category && PREFERRED_BUYER_CATEGORIES.has(g.category))
          .sort(compareBuyerListing)
          .slice(0, 8),
      )
    }).catch(() => {})
  }, [session])

  useEffect(() => {
    const uid = session?.user?.id
    if (uid && !loading && platformConfig?.tutorialsEnabled !== false && shouldAutoShowTutorial()) {
      const seenKey = `tutorial_buyer_${uid}`
      if (!localStorage.getItem(seenKey)) {
        const t = setTimeout(() => setShowTutorial(true), 900)
        return () => clearTimeout(t)
      }
    }
  }, [session, loading, platformConfig?.tutorialsEnabled])

  const suggestionIds = useMemo(() => new Set(suggestions.map((g) => g.id)), [suggestions])
  const readyToShow = ready.filter((g) => !suggestionIds.has(g.id)).slice(0, 4)

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="text-center">
          <div className="animate-spin w-8 h-8 border-4 border-orange-600 border-t-transparent rounded-full mx-auto mb-4"></div>
          <p className="text-lg text-muted-foreground">Cargando tu panel...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="relative min-h-screen bg-background py-8">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10 bg-gradient-to-b from-orange-50/80 via-background to-slate-50 dark:from-orange-950/25 dark:via-background dark:to-slate-950"
      />
      <div className="max-w-7xl mx-auto px-4 sm:px-6">
        <div className="mb-6">
          <h1 className="text-3xl font-bold tracking-tight text-foreground">Hola, {userName}</h1>
          <p className="text-muted-foreground mt-2">
            {buyerCity
              ? `Servicios cerca de ti en ${buyerCity}.`
              : "¿Qué servicio necesitas hoy?"}
          </p>
        </div>

        {stats.orders === 0 && (
          <div className="mb-6 overflow-hidden rounded-2xl border border-orange-200 bg-gradient-to-r from-orange-600 to-amber-500 text-white shadow-sm dark:border-orange-900">
            <div className="grid sm:grid-cols-2 items-stretch">
              <div className="relative h-36 sm:h-auto sm:min-h-[168px]">
                <Image
                  src="/promo/welcome-bonus.jpg"
                  alt=""
                  fill
                  className="object-cover"
                  sizes="(max-width: 640px) 100vw, 50vw"
                  priority
                />
              </div>
              <div className="flex flex-col items-center justify-center gap-2 px-5 py-6 text-center sm:px-8">
                <p className="text-xs font-semibold uppercase tracking-wide text-white/80">Tu primera compra</p>
                <h2 className="text-2xl font-bold leading-tight sm:text-3xl">COP 5.000 de descuento</h2>
                <p className="text-sm text-white/90">En pedidos desde COP 45.000. Se aplica al pagar.</p>
                <Button asChild size="sm" className="mt-1 bg-white text-orange-800 hover:bg-orange-50">
                  <Link href="/gigs">Ver servicios</Link>
                </Button>
              </div>
            </div>
          </div>
        )}

        {stats.orders > 0 && (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
            <StatCard icon={Package} iconColor="text-orange-400" label="Pedidos realizados" value={stats.orders} />
            <StatCard icon={RefreshCw} iconColor="text-blue-400" label="En progreso" value={stats.inProgress} />
            <StatCard icon={CheckCircle} iconColor="text-emerald-400" label="Completados" value={stats.completed} />
            <StatCard icon={Star} iconColor="text-amber-400" label="Reseñas pendientes" value={stats.pendingReviews} highlight={stats.pendingReviews > 0} />
          </div>
        )}

        <div className="mb-8 rounded-2xl border bg-card p-4 shadow-sm">
          <MegaSearchBar variant="compact" defaultCity={buyerCity} />
        </div>

        <div className="mb-10">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-xl font-semibold">Empieza por una categoría</h2>
            <Link href="/gigs" className="text-sm text-orange-600 hover:underline">Ver todos</Link>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {FEATURED.map((name) => (
              <Link
                key={name}
                href={`/gigs?categoria=${encodeURIComponent(name)}`}
                className="flex items-center gap-3 rounded-2xl border bg-card p-3 transition hover:border-orange-200 hover:shadow-sm"
              >
                <CategoryIcon name={name} variant="tile" />
                <span className="min-w-0">
                  <span className="block text-sm font-medium leading-tight line-clamp-2">{name}</span>
                  {categoryCounts[name] ? (
                    <span className="text-xs text-muted-foreground">{categoryCounts[name]} profesionales</span>
                  ) : null}
                </span>
              </Link>
            ))}
          </div>
        </div>

        {!prefsDone && (
          <Card className="mb-8 border-orange-300 bg-orange-50 dark:bg-orange-950/30">
            <CardContent className="p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h3 className="text-lg font-semibold">Cuéntanos qué necesitas</h3>
                <p className="text-sm text-muted-foreground">Ciudad y 3 categorías. Te mostramos servicios para ti.</p>
              </div>
              <Button asChild className="bg-orange-600 hover:bg-orange-700">
                <Link href="/buyer/intereses">Responder</Link>
              </Button>
            </CardContent>
          </Card>
        )}

        {suggestions.length > 0 && (
          <div className="mb-10">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-2xl font-semibold">Para ti</h3>
              <Link href="/buyer/intereses" className="text-sm text-orange-600 hover:underline">Cambiar intereses</Link>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {suggestions.slice(0, 4).map((g) => (
                <GigTile key={g.id} gig={g} />
              ))}
            </div>
          </div>
        )}

        {readyToShow.length > 0 && (
          <div className="mb-10">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-2xl font-semibold">Listos para contratar</h3>
              <Link href="/gigs" className="text-sm text-orange-600 hover:underline">Ver todos</Link>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {readyToShow.map((g) => (
                <GigTile key={g.id} gig={g} />
              ))}
            </div>
          </div>
        )}

        {saved.length > 0 && (
          <div className="mb-10">
            <h3 className="text-2xl font-semibold mb-4">Guardados</h3>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {saved.slice(0, 4).map((g) => (
                <GigTile key={g.id} gig={g} />
              ))}
            </div>
          </div>
        )}

        {pendingReviewOrders.length > 0 && (
          <Card className="mb-12 border-orange-300 dark:border-orange-800 bg-orange-50 dark:bg-orange-950/40">
            <CardContent className="p-6 sm:p-8">
              <div className="flex items-center gap-3 mb-4">
                <Star className="h-6 w-6 text-orange-600" />
                <h3 className="text-xl font-semibold text-foreground">Reseñas pendientes</h3>
                <span className="bg-orange-600 text-white text-sm px-3 py-0.5 rounded-full">{stats.pendingReviews}</span>
              </div>
              <div className="space-y-3">
                {pendingReviewOrders.map((order) => (
                  <div key={order.id} className="flex flex-col md:flex-row md:justify-between md:items-center gap-3 bg-background p-4 rounded-2xl border">
                    <div>
                      <p className="font-medium text-foreground">{order.gig?.title || "Servicio"}</p>
                      <p className="text-sm text-muted-foreground">
                        {order.seller?.businessName || order.seller?.name || "Vendedor"} • ${(order.price || 0).toLocaleString("es-CO")}
                      </p>
                    </div>
                    <Button asChild size="sm" className="w-full md:w-auto">
                      <Link href={`/orders/${order.id}?tab=review`}>Dejar reseña</Link>
                    </Button>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        )}

        {recentOrders.length > 0 && (
          <div id="tutorial-recent-orders" className="mb-12">
            <div className="flex items-center justify-between mb-4 px-1">
              <h3 className="text-2xl font-semibold text-foreground">Tus pedidos recientes</h3>
              <Link href="/orders" className="text-sm text-orange-600 hover:underline flex items-center gap-1">
                Ver todos <Clock className="h-4 w-4" />
              </Link>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {recentOrders.map((order) => {
                const statusColor =
                  order.status === "Completed" ? "text-green-600 dark:text-green-400 bg-green-100 dark:bg-green-900/30" :
                  order.status === "In Progress" ? "text-purple-600 dark:text-purple-400 bg-purple-100 dark:bg-purple-900/30" :
                  order.status === "Cancelled" ? "text-red-600 dark:text-red-400 bg-red-100 dark:bg-red-900/30" :
                  "text-blue-600 dark:text-blue-400 bg-blue-100 dark:bg-blue-900/30"
                return (
                  <Link key={order.id} href={`/orders/${order.id}`} className="block">
                    <Card className="hover:shadow-md transition h-full">
                      <CardContent className="p-5 flex justify-between items-start">
                        <div className="min-w-0">
                          <p className="font-medium truncate text-foreground">{order.gig?.title || "Servicio"}</p>
                          <p className="text-sm text-muted-foreground truncate">
                            {order.seller?.businessName || order.seller?.name || "Vendedor"}
                          </p>
                          <p className="text-sm mt-1 font-semibold text-foreground">${(order.price || 0).toLocaleString("es-CO")}</p>
                        </div>
                        <span className={`text-xs px-3 py-1 rounded-full font-medium whitespace-nowrap ${statusColor}`}>
                          {getOrderStatusDisplayEs(order.status)}
                        </span>
                      </CardContent>
                    </Card>
                  </Link>
                )
              })}
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Card className="hover:shadow-md transition">
            <CardContent className="p-5 flex items-center justify-between gap-4">
              <div>
                <h3 className="font-semibold">Mensajes</h3>
                <p className="text-sm text-muted-foreground">Habla con el profesional</p>
              </div>
              <Button asChild variant="outline" size="sm">
                <Link href="/messages">Abrir</Link>
              </Button>
            </CardContent>
          </Card>
          <Card className="hover:shadow-md transition">
            <CardContent className="p-5 flex items-center justify-between gap-4">
              <div>
                <h3 className="font-semibold">Pedidos</h3>
                <p className="text-sm text-muted-foreground">Historial y seguimiento</p>
              </div>
              <Button asChild variant="outline" size="sm">
                <Link href="/orders">Ver</Link>
              </Button>
            </CardContent>
          </Card>
        </div>

        {session?.user?.role === "buyer" && (
          <div className="mt-8 text-center">
            <p className="text-sm text-muted-foreground">
              ¿Tienes habilidades para ofrecer?{" "}
              <Link href="/profile" className="text-orange-600 font-medium hover:underline">
                Conviértete en vendedor en tu perfil
              </Link>
            </p>
          </div>
        )}
      </div>

      {showTutorial && (
        <OnboardingTutorial
          mode="buyer"
          onComplete={() => {
            const uid = session?.user?.id
            if (uid) markTutorialDismissed("buyer", uid)
            setShowTutorial(false)
          }}
          onClose={() => {
            const uid = session?.user?.id
            if (uid) markTutorialDismissed("buyer", uid)
            setShowTutorial(false)
          }}
        />
      )}
    </div>
  )
}
