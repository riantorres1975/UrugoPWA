'use client';

import Link from 'next/link';
import { useEffect } from 'react';
import { reportClientError } from '@/lib/client-error-report';

export default function MapError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    reportClientError(error, 'boundary', 'mapa');
  }, [error]);

  // Mismo patrón visual que el estado de error de app/mapa/page.tsx
  return (
    <main className="flex min-h-dvh w-full flex-col items-center justify-center gap-4 bg-ink-900 px-6 text-center">
      <p className="text-3xl" aria-hidden="true">🗺️</p>
      <h1 className="font-display text-[18px] font-semibold text-white">El mapa no pudo cargar</h1>
      <p className="max-w-sm text-[13px] leading-6 text-foreground/60">
        Verifica tu conexión a internet e intenta de nuevo.
      </p>
      <div className="mt-2 flex flex-wrap justify-center gap-3">
        <button
          type="button"
          onClick={reset}
          className="inline-flex h-12 items-center rounded-xl bg-verde px-6 text-[13px] font-bold text-ink-900"
        >
          Reintentar
        </button>
        <Link
          href="/"
          className="inline-flex h-12 items-center rounded-xl border border-white/25 px-6 text-[13px] font-bold text-white"
        >
          Volver al inicio
        </Link>
      </div>
    </main>
  );
}
