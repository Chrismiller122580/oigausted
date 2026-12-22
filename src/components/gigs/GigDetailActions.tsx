'use client'

import { useEffect, useMemo, useState } from 'react'
import { useSession } from 'next-auth/react'
import { Button } from '@/components/ui/button'
import StartInquiryButton from '@/components/common/StartInquiryButton'
import BuyGigConfirmDialog from '@/components/gigs/BuyGigConfirmDialog'
import { useBuyGigConfirm } from '@/hooks/useBuyGigConfirm'
import { isQuantityField } from '@/lib/order-price'
import { parseJsonArrayField } from '@/lib/utils'
import AddressAutocomplete from '@/components/maps/AddressAutocomplete'

type Props = {
  gigId: string
  gigTitle: string
  gigPrice: number
  sellerId: string
  isActive: boolean
  quantityLabel?: string | null
  instantBook?: boolean
  isRemote?: boolean
}

export default function GigDetailActions({
  gigId,
  gigTitle,
  gigPrice,
  sellerId,
  isActive,
  quantityLabel,
  instantBook = false,
  isRemote = false,
}: Props) {
  const { data: session } = useSession()
  const userId = session?.user?.id
  const isOwnGig = userId === sellerId
  const { open, pending, requestBuy, confirm, cancel } = useBuyGigConfirm()
  const [loadedLabel, setLoadedLabel] = useState<string | null>(quantityLabel || null)
  const [quantity, setQuantity] = useState(1)
  const [saved, setSaved] = useState(false)
  const [address, setAddress] = useState('')
  const label = loadedLabel || quantityLabel || null

  useEffect(() => {
    if (!userId) return
    fetch(`/api/gigs/${gigId}/save`).then(r => r.json()).then(d => setSaved(Boolean(d.saved))).catch(() => {})
  }, [userId, gigId])

  const toggleSave = async () => {
    if (!userId) { window.location.href = `/login?callbackUrl=/gigs/${gigId}`; return }
    const method = saved ? 'DELETE' : 'POST'
    const res = await fetch(`/api/gigs/${gigId}/save`, { method })
    if (res.ok) setSaved(!saved)
  }
  const hasQuantity = Boolean(label)
  const units = hasQuantity ? Math.max(1, quantity) : 1
  const total = useMemo(() => Math.max(0, Math.round(Number(gigPrice) || 0) * units), [gigPrice, units])

  useEffect(() => {
    if (label) return
    let cancelled = false
    fetch(`/api/gigs/${gigId}`)
      .then((res) => res.json())
      .then((data) => {
        const gig = data.gig || data
        const fields = parseJsonArrayField(gig?.fields)
        const qtyField = fields.find((field) => isQuantityField(field))
        if (!cancelled && qtyField) setLoadedLabel(qtyField.label || 'Cantidad')
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [gigId, label])

  const handleBuyNow = () => {
    requestBuy({
      gigId,
      title: gigTitle,
      price: total,
      isActive,
      sellerId,
      quantity: hasQuantity ? units : undefined,
    })
  }

  const handleInstantBook = () => {
    if (!isRemote && !address.trim()) {
      alert('Ingresa la dirección del servicio para continuar.')
      return
    }
    const params = new URLSearchParams()
    if (hasQuantity) params.set('qty', String(units))
    if (!isRemote && address.trim()) params.set('address', address.trim())
    const qs = params.toString()
    window.location.href = `/checkout/${gigId}${qs ? `?${qs}` : ''}`
  }

  if (isOwnGig) {
    return (
      <div className="bg-amber-50 border border-amber-200 text-amber-700 p-6 rounded-3xl mb-8 text-center font-medium">
        Este es tu propio gig • No puedes comprarlo
      </div>
    )
  }

  return (
    <div className="space-y-3 mb-8">
      {instantBook && (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4">
          <p className="text-sm font-semibold text-emerald-800 mb-1">Reserva instantánea</p>
          <p className="text-xs text-emerald-700 mb-3">Paga ahora. No necesitas chatear primero.</p>
          {!isRemote && (
            <AddressAutocomplete
              value={address}
              onChange={(next) => setAddress(next)}
              placeholder="Dirección del servicio"
            />
          )}
          <Button
            onClick={handleInstantBook}
            size="lg"
            className="w-full py-7 text-lg bg-emerald-600 hover:bg-emerald-700 rounded-3xl font-semibold"
            disabled={!isActive}
          >
            Reservar ahora
          </Button>
        </div>
      )}

      {hasQuantity && (
        <div className="rounded-2xl border bg-muted/40 p-4">
          <p className="text-sm font-medium mb-3">{label}</p>
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                className="h-11 w-11 rounded-xl border bg-background text-xl font-semibold"
                onClick={() => setQuantity((n) => Math.max(1, n - 1))}
                aria-label="Quitar una unidad"
              >
                −
              </button>
              <input
                type="number"
                min={1}
                value={units}
                onChange={(e) => setQuantity(Math.max(1, parseInt(e.target.value, 10) || 1))}
                className="h-11 w-16 rounded-xl border bg-background text-center text-lg font-semibold"
              />
              <button
                type="button"
                className="h-11 w-11 rounded-xl border bg-background text-xl font-semibold"
                onClick={() => setQuantity((n) => n + 1)}
                aria-label="Agregar una unidad"
              >
                +
              </button>
            </div>
            <p className="text-2xl font-extrabold text-zinc-900 tabular-nums">
              ${total.toLocaleString('es-CO')} <span className="text-xs font-semibold text-zinc-500">COP</span>
            </p>
          </div>
        </div>
      )}

      <p className="mx-auto w-fit rounded-full bg-yellow-300 px-3 py-1 text-xs font-bold text-zinc-900">
        COP 5.000 de descuento · desde COP 45.000
      </p>
      <Button
        onClick={handleBuyNow}
        size="lg"
        className="w-full py-8 text-xl bg-emerald-600 hover:bg-emerald-700 rounded-3xl font-semibold"
        disabled={!isActive}
      >
        {!isActive ? 'Servicio pausado' : 'Comprar ahora'}
      </Button>
      <Button type="button" variant="outline" onClick={toggleSave} className="w-full">
        {saved ? 'Guardado' : 'Guardar'}
      </Button>
      {isActive && (
        <StartInquiryButton
          gigId={gigId}
          fullWidth
          size="lg"
          label="Chatear con vendedor"
          className="py-6 text-lg rounded-3xl"
        />
      )}

      {pending && (
        <BuyGigConfirmDialog
          open={open}
          title={pending.title}
          price={pending.price}
          quantity={pending.quantity}
          onConfirm={confirm}
          onCancel={cancel}
        />
      )}
    </div>
  )
}
