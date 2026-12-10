'use client';

import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Loader2, MapPin } from 'lucide-react';
import { getPlacesLibrary, loadGoogleMaps } from '@/lib/googleMapsLoader';

interface AddressAutocompleteProps {
  value: string;
  onChange: (address: string, lat?: number, lng?: number) => void;
  placeholder?: string;
  className?: string;
}

type Suggestion = {
  id: string;
  text: string;
  select: () => Promise<{ address: string; lat?: number; lng?: number }>;
};

type PlacePrediction = {
  placeId?: string;
  text?: { text?: string };
  mainText?: { text?: string };
  toPlace: () => {
    fetchFields: (opts: { fields: string[] }) => Promise<void>;
    formattedAddress?: string;
    displayName?: string;
    location?: { lat?: () => number; lng?: () => number };
  };
};

type PlacesLib = {
  AutocompleteSuggestion?: {
    fetchAutocompleteSuggestions: (req: {
      input: string;
      includedRegionCodes?: string[];
      language?: string;
    }) => Promise<{ suggestions: Array<{ placePrediction?: PlacePrediction }> }>;
  };
};

export default function AddressAutocomplete({
  value,
  onChange,
  placeholder = 'Buscar dirección en Colombia...',
  className = '',
}: AddressAutocompleteProps) {
  const [query, setQuery] = useState(value);
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [locating, setLocating] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setQuery(value);
  }, [value]);

  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, []);

  const search = async (input: string) => {
    if (input.trim().length < 3) {
      setSuggestions([]);
      setOpen(false);
      return;
    }
    setLoading(true);
    try {
      await loadGoogleMaps();
      const places = (await getPlacesLibrary()) as PlacesLib;
      if (!places.AutocompleteSuggestion?.fetchAutocompleteSuggestions) {
        setSuggestions([]);
        return;
      }
      const { suggestions: results } = await places.AutocompleteSuggestion.fetchAutocompleteSuggestions({
        input,
        includedRegionCodes: ['co'],
        language: 'es',
      });
      const mapped: Suggestion[] = [];
      for (const [index, item] of (results || []).entries()) {
        const pred = item.placePrediction;
        if (!pred) continue;
        mapped.push({
          id: pred.placeId || String(index),
          text: pred.text?.text || pred.mainText?.text || input,
          select: async () => {
            const place = pred.toPlace();
            await place.fetchFields({ fields: ['formattedAddress', 'location', 'displayName'] });
            const lat = place.location?.lat?.();
            const lng = place.location?.lng?.();
            return {
              address: place.formattedAddress || place.displayName || pred.text?.text || input,
              ...(typeof lat === 'number' ? { lat } : {}),
              ...(typeof lng === 'number' ? { lng } : {}),
            };
          },
        });
        if (mapped.length >= 6) break;
      }
      setSuggestions(mapped);
      setOpen(mapped.length > 0);
    } catch {
      setSuggestions([]);
    } finally {
      setLoading(false);
    }
  };

  const handleChange = (next: string) => {
    setQuery(next);
    onChange(next);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void search(next), 280);
  };

  const handleSelect = async (item: Suggestion) => {
    setOpen(false);
    setLoading(true);
    try {
      const picked = await item.select();
      setQuery(picked.address);
      onChange(picked.address, picked.lat, picked.lng);
    } catch {
      toast.error('No pudimos cargar esa dirección. Intenta otra.');
    } finally {
      setLoading(false);
    }
  };

  const handleBrowserLocation = () => {
    if (!navigator.geolocation) {
      toast.error('Tu navegador no soporta geolocalización.');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const lat = position.coords.latitude;
        const lng = position.coords.longitude;
        const label = value || `Ubicación actual (${lat.toFixed(4)}, ${lng.toFixed(4)})`;
        setQuery(label);
        onChange(label, lat, lng);
        setLocating(false);
      },
      () => {
        toast.error('No pudimos obtener tu ubicación. Escribe la dirección.');
        setLocating(false);
      },
    );
  };

  return (
    <div ref={wrapRef} className="relative space-y-2">
      <div className="flex gap-2 items-center">
        <input
          type="text"
          value={query}
          onChange={(e) => handleChange(e.target.value)}
          onFocus={() => suggestions.length > 0 && setOpen(true)}
          placeholder={placeholder}
          autoComplete="off"
          className={`flex-1 border rounded-xl px-4 py-3 ${className}`}
        />
        <button
          type="button"
          onClick={handleBrowserLocation}
          disabled={locating}
          className="px-4 py-3 border border-border rounded-xl text-sm hover:bg-muted disabled:opacity-60 flex items-center justify-center gap-1.5 whitespace-nowrap"
          title="Usar mi ubicación actual"
        >
          {locating ? <Loader2 className="h-4 w-4 animate-spin" /> : <MapPin className="h-4 w-4" />}
          Mi ubicación
        </button>
      </div>
      {open && suggestions.length > 0 && (
        <ul className="absolute z-30 mt-1 w-full overflow-hidden rounded-xl border border-border bg-background shadow-lg">
          {suggestions.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                onClick={() => void handleSelect(item)}
                className="flex w-full items-start gap-2 px-3 py-2.5 text-left text-sm hover:bg-orange-50 dark:hover:bg-orange-950/30"
              >
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-orange-600" />
                <span>{item.text}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <p className="text-xs text-muted-foreground">
        {loading ? 'Buscando direcciones...' : 'Escribe y elige una sugerencia, o usa tu ubicación.'}
      </p>
    </div>
  );
}
