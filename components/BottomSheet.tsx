"use client";

import { type PointerEvent, type ReactNode, useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";

type SnapPoint = "mini" | "full";

type BottomSheetProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  children: ReactNode;
  /** Altura del estado mini en px. Default 88. Solo aplica si snapPoints está activo. */
  miniHeight?: number;
  /** Si se pasa, el sheet tiene dos snaps: mini y full. */
  snapPoints?: true;
  /** Snap actual controlado desde fuera. */
  snap?: SnapPoint;
  onSnapChange?: (snap: SnapPoint) => void;
  /** Conserva el contenido montado mientras la hoja está cerrada. */
  keepMounted?: boolean;
  desktop?: boolean;
};

export default function BottomSheet({
  open,
  onOpenChange,
  title,
  children,
  miniHeight = 88,
  snapPoints,
  snap: snapProp,
  onSnapChange,
  keepMounted = false,
  desktop = false,
}: BottomSheetProps) {
  const [internalSnap, setInternalSnap] = useState<SnapPoint>("mini");
  const titleId = useId();
  const sheetRef = useRef<HTMLElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const snap = snapProp ?? internalSnap;
  const setSnap = useCallback((s: SnapPoint) => {
    setInternalSnap(s);
    onSnapChange?.(s);
  }, [onSnapChange]);

  const [isDragging, setIsDragging] = useState(false);
  const pointerStartY = useRef<number | null>(null);
  const snapAtDragStart = useRef<SnapPoint>("mini");
  // El arrastre vive en refs + rAF: sin setState por pointermove (gama baja).
  const dragActive = useRef(false);
  const dragOffsetRef = useRef(0);
  const rafRef = useRef<number | null>(null);

  // Cuando se abre en modo snap, empezar en mini
  useEffect(() => {
    if (!open || !snapPoints) return;
    const timer = window.setTimeout(() => setSnap("mini"), 0);
    return () => window.clearTimeout(timer);
  }, [open, setSnap, snapPoints]);

  // Bloquear scroll del body solo en full
  useEffect(() => {
    if (!open || (snapPoints && snap === "mini")) return;
    if (!desktop && window.matchMedia("(min-width: 768px)").matches) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, [desktop, open, snap, snapPoints]);

  const DRAG_THRESHOLD_PX = 6; // por debajo de esto es un tap, no un arrastre

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    // En modo normal el botón de cerrar no inicia arrastre; en snap el título sí (tap vs arrastre por umbral).
    if (!snapPoints && (event.target as HTMLElement).closest("button")) return;
    pointerStartY.current = event.clientY;
    snapAtDragStart.current = snap;
    dragActive.current = false;
    dragOffsetRef.current = 0;
  };

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (pointerStartY.current === null) return;
    const diff = event.clientY - pointerStartY.current;
    if (!dragActive.current) {
      if (Math.abs(diff) < DRAG_THRESHOLD_PX) return;
      dragActive.current = true;
      setIsDragging(true);
      // Captura solo al superar el umbral para que el click del botón siga funcionando en un tap.
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    const minOffset = snapPoints && snapAtDragStart.current === "mini" ? -180 : 0;
    dragOffsetRef.current = Math.max(minOffset, Math.min(diff, 320));
    if (rafRef.current === null) {
      rafRef.current = requestAnimationFrame(() => {
        rafRef.current = null;
        const el = sheetRef.current;
        if (el) el.style.transform = `translateY(calc(${miniTranslate} + ${dragOffsetRef.current}px))`;
      });
    }
  };

  const resetDrag = () => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    dragActive.current = false;
    dragOffsetRef.current = 0;
    pointerStartY.current = null;
    setIsDragging(false);
  };

  const onPointerEnd = (event: PointerEvent<HTMLDivElement>) => {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }

    if (dragActive.current) {
      const dragOffset = dragOffsetRef.current;
      if (snapPoints) {
        if (snapAtDragStart.current === "mini") {
          if (dragOffset < -60) setSnap("full");
          else if (dragOffset > 60) onOpenChange(false);
        } else {
          if (dragOffset > 100) setSnap("mini");
        }
      } else {
        if (dragOffset > 120) onOpenChange(false);
      }
    }

    resetDrag();
  };

  // Altura y transform según snap
  const isMini = snapPoints && snap === "mini";
  const sheetHeight = "var(--map-sheet-height, 80dvh)";

  // translateY: cuando está mini, deslizar hasta que solo sobresalga miniHeight
  // La hoja mide 80dvh en full, así que en mini debe estar desplazada (80dvh - miniHeight) hacia abajo.
  const miniTranslate = isMini ? `calc(${sheetHeight} - ${miniHeight}px)` : "0px";
  const baseTransform = open ? `translateY(${miniTranslate})` : "translateY(102%)";

  // Al soltar, devolver el transform al valor declarativo (la transición CSS anima desde la posición arrastrada).
  useLayoutEffect(() => {
    if (!isDragging && sheetRef.current) sheetRef.current.style.transform = baseTransform;
  }, [baseTransform, isDragging]);

  useEffect(() => {
    if (!open) return;
    previousFocusRef.current = document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null;
    return () => {
      const previous = previousFocusRef.current;
      if (previous?.isConnected) previous.focus({ preventScroll: true });
    };
  }, [open]);

  useEffect(() => {
    if (!open || isMini) return;
    const sheet = sheetRef.current;
    if (sheet && !sheet.contains(document.activeElement)) {
      const closeButton = sheet.querySelector<HTMLButtonElement>("header button");
      (closeButton ?? sheet).focus({ preventScroll: true });
    }
  }, [isMini, open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return;
      // A native dialog above this sheet owns Escape and keyboard focus while open.
      const modal = event.target instanceof Element ? event.target.closest("dialog[open]") : null;
      if (modal && !sheetRef.current?.contains(modal)) return;
      if (event.key === "Escape") {
        event.preventDefault();
        if (snapPoints && snap === "full") setSnap("mini");
        else onOpenChange(false);
        return;
      }

      if (event.key !== "Tab" || isMini || !sheetRef.current) return;
      const focusable = Array.from(sheetRef.current.querySelectorAll<HTMLElement>(
        'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
      )).filter((element) => element.getClientRects().length > 0 && !element.closest("[inert]"));
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (!sheetRef.current.contains(document.activeElement)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus({ preventScroll: true });
      } else if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus({ preventScroll: true });
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus({ preventScroll: true });
      }
    };

    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [isMini, onOpenChange, open, setSnap, snap, snapPoints]);

  return (
    <>
      {/* Backdrop — solo en full, no en mini */}
      <div
        aria-hidden="true"
        onClick={() => (snapPoints && snap === "full" ? setSnap("mini") : onOpenChange(false))}
        className={`map-sheet-backdrop fixed inset-0 z-30 transition-opacity duration-200 motion-reduce:transition-none ${desktop ? "" : "lg:hidden"} ${
          open && (!snapPoints || snap === "full")
            ? "pointer-events-auto opacity-100"
            : "pointer-events-none opacity-0"
        }`}
      />

      {/* ── MOBILE: Bottom Sheet ── */}
      <section
        ref={sheetRef}
        tabIndex={-1}
        role={isMini ? "region" : "dialog"}
        aria-modal={open && !isMini ? "true" : undefined}
        aria-labelledby={titleId}
        aria-hidden={!open}
        inert={!open ? true : undefined}
        style={{ transform: baseTransform, height: sheetHeight }}
        className={`map-sheet fixed inset-x-0 bottom-0 z-40 flex flex-col rounded-t-[24px] motion-reduce:transition-none ${desktop ? "lg:inset-x-[max(1rem,calc((100vw-720px)/2))]" : "lg:hidden"} ${
          isDragging ? "transition-none" : "transition-[transform] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
        }`}
      >
        {/* Header con drag handle */}
        <header
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerEnd}
          onPointerCancel={resetDrag}
          style={{ borderBottomColor: "var(--ov-border)" }}
          className="relative shrink-0 cursor-grab touch-none select-none border-b px-4 pb-3 pt-2.5 active:cursor-grabbing"
        >
          <div className="mx-auto mb-2 h-1 w-9 rounded-full" style={{ background: "var(--ov-border2)" }} />

          {snapPoints ? (
            /* En modo snap: la cabecera es solo el handle + contenido mini */
            <button
              type="button"
              className="flex min-h-11 w-full items-center gap-3"
              onClick={() => !isDragging && setSnap(snap === "mini" ? "full" : "mini")}
              aria-expanded={snap === "full"}
            >
              <span id={titleId} className="flex-1 text-left font-display text-[15px] font-bold ov-text" style={{ color: "var(--ov-text)" }}>{title}</span>
              <svg
                viewBox="0 0 24 24"
                fill="none"
                className={`h-4 w-4 shrink-0 transition-transform duration-300 ${snap === "full" ? "rotate-180" : ""}`}
                style={{ color: "var(--ov-text-muted)" }}
                aria-hidden="true"
              >
                <path d="M18 15l-6-6-6 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
          ) : (
            <div className="flex min-h-11 items-center justify-between gap-3">
              <h2 id={titleId} className="ov-text text-xl font-bold leading-tight tracking-tight">{title}</h2>
              <button
                type="button"
                onClick={() => onOpenChange(false)}
                className="grid h-11 w-11 shrink-0 place-items-center rounded-xl transition active:scale-[0.97]"
                style={{ background: "var(--ov-pill-bg)", color: "var(--ov-text)" }}
                aria-label="Cerrar panel"
              >
                <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5" aria-hidden="true">
                  <path d="M18 6L6 18M6 6l12 12" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                </svg>
              </button>
            </div>
          )}
        </header>

        <div
          aria-hidden={isMini || !open}
          inert={isMini || !open ? true : undefined}
          className={`map-sheet-content min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pt-3 transition-opacity duration-200 motion-reduce:transition-none ${
            snapPoints && snap === "mini" ? "pointer-events-none opacity-0" : "opacity-100"
          }`}
          style={{
            paddingBottom: "calc(1rem + env(safe-area-inset-bottom, 0px))",
          }}
        >
          {open || keepMounted ? children : null}
        </div>
      </section>

      {/* ── DESKTOP: backdrop fallback ── */}
      {!desktop && (
        <div
          aria-hidden={!open}
          className={`pointer-events-none fixed inset-0 z-30 hidden transition-opacity duration-300 lg:block ${
            open ? "pointer-events-auto opacity-100" : "opacity-0"
          }`}
          onClick={() => onOpenChange(false)}
        />
      )}
    </>
  );
}
