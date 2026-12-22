'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'

const NEEDS = [
  { label: 'Plomería', value: 'Plomería y Fontanería' },
  { label: 'Limpieza', value: 'Limpieza de Hogar y Oficinas' },
  { label: 'Belleza', value: 'Belleza y Maquillaje a Domicilio' },
  { label: 'Reparaciones', value: 'Reparaciones y Mantenimiento del Hogar' },
  { label: 'Mudanzas', value: 'Transporte y Mudanzas' },
  { label: 'Tecnología', value: 'Reparación de Computadores y Electrónica' },
]

export function BuyerCaptureForm() {
  const router = useRouter()
  const [need, setNeed] = useState(NEEDS[0].value)
  const [city, setCity] = useState('Bucaramanga')
  const [contact, setContact] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    const trimmed = contact.trim()
    if (trimmed.length < 6) {
      setError('Escribe tu WhatsApp o correo.')
      return
    }
    setLoading(true)
    try {
      const res = await fetch('/api/buyer-leads', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ need, city: city.trim(), contact: trimmed }),
      })
      if (!res.ok) {
        setError('No se pudo guardar. Intenta de nuevo.')
        setLoading(false)
        return
      }
    } catch {
      setError('No se pudo guardar. Intenta de nuevo.')
      setLoading(false)
      return
    }
    const params = new URLSearchParams({
      role: 'buyer',
      interest: need,
      city: city.trim(),
    })
    router.push(`/signup?${params.toString()}`)
  }

  return (
    <form onSubmit={onSubmit} className="rounded-3xl border border-orange-200 bg-orange-50 p-5 sm:p-6">
      <span className="inline-flex rounded-full bg-yellow-300 px-3 py-1 text-xs font-bold text-zinc-900">COP 5.000 de descuento · desde COP 45.000</span>
      <h2 className="mt-1 text-xl font-bold text-zinc-900">Dinos qué necesitas y te contactamos</h2>
      <p className="mt-1 text-sm text-zinc-600">Elige el servicio, tu ciudad y tu WhatsApp. Luego creas la cuenta gratis.</p>

      <div className="mt-4 flex flex-wrap gap-2">
        {NEEDS.map((item) => (
          <button
            key={item.value}
            type="button"
            onClick={() => setNeed(item.value)}
            className={`rounded-full border px-3 py-1.5 text-sm ${
              need === item.value
                ? 'border-orange-600 bg-orange-600 text-white'
                : 'border-zinc-300 bg-white text-zinc-700'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <input
          value={city}
          onChange={(e) => setCity(e.target.value)}
          placeholder="Ciudad"
          className="h-12 rounded-xl border border-zinc-300 bg-white px-4"
          required
        />
        <input
          value={contact}
          onChange={(e) => setContact(e.target.value)}
          placeholder="WhatsApp o correo"
          className="h-12 rounded-xl border border-zinc-300 bg-white px-4"
          required
        />
      </div>

      {error && <p className="mt-2 text-sm text-red-600">{error}</p>}

      <button
        type="submit"
        disabled={loading}
        className="mt-4 h-12 w-full rounded-xl bg-orange-600 font-semibold text-white hover:bg-orange-700 disabled:opacity-60 sm:w-auto sm:px-8"
      >
        {loading ? 'Guardando…' : 'Quiero el descuento'}
      </button>
    </form>
  )
}
