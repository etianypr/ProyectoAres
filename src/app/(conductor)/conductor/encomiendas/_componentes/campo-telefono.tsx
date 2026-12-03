"use client";

// El teléfono (opcional, sin rótulo: solo la dirección lleva *) y «Llamar» en «Cargar
// la guía» (dueño, 2026-11-13): en la línea con ⚠ (paso 2) y en cada corrección de
// la IA (paso 3). «Llamar» aparece
// solo con un número válido y usa la misma llamada que la parada: de fondo en la
// APK, `tel:` sin ella. El número no sale del teléfono.

import { useState } from "react";
import { Check, Phone } from "lucide-react";
import { Campo } from "@/components/ui/campo";
import { cn } from "@/lib/comun/utils";
import { normalizarTelefono } from "@/lib/comun/telefono";
import { llamar } from "@/lib/nativo/telefono";

export function CampoTelefono({ valor, onCambiar }: { valor: string; onCambiar: (telefono: string) => void }) {
  const [llamando, setLlamando] = useState(false);
  const r = normalizarTelefono(valor);
  const numero = r.ok ? r.telefono.e164 : null;
  const conAviso = r.ok ? r.aviso != null : valor.trim() !== "";
  return (
    <div className="flex items-stretch gap-2">
      <Campo
        compacto
        etiqueta="Teléfono"
        type="tel"
        inputMode="tel"
        autoComplete="off"
        // El formato que se espera, como en «Editar pedido» (dueño, 2026-11-16).
        placeholder="9 1234 5678"
        value={valor}
        onChange={(e) => onCambiar(e.target.value)}
        tono={conAviso ? "aviso" : "normal"}
        fin={numero && !conAviso ? <Check aria-label="válido" className="h-4 w-4 text-ok" /> : null}
        cajaClassName="min-w-0 flex-1"
        className="tabular-nums"
      />
      {numero ? (
        <button
          type="button"
          disabled={llamando}
          onClick={() => {
            // Un segundo toque mientras sale la llamada no vuelve a llamar.
            setLlamando(true);
            void llamar(numero).finally(() => setTimeout(() => setLlamando(false), 3000));
          }}
          className="flex shrink-0 items-center gap-1.5 rounded-xl bg-brand px-3.5 text-sm font-semibold text-brand-foreground active:scale-[0.97] disabled:opacity-60"
        >
          <Phone className="h-4 w-4" />
          Llamar
        </button>
      ) : null}
    </div>
  );
}

/** El botón que abre y cierra el campo del teléfono (dueño, 2026-11-13): el campo
 *  no está siempre a la vista; con un teléfono ya anotado se abre de entrada. Spec 050: un
 *  cuadrado sólido de marca de 48 px; abierto, en contorno (no solo por el color: cambia
 *  el relleno). */
export function BotonTelefono({ abierto, onClick }: { abierto: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={abierto ? "Ocultar teléfono" : "Agregar teléfono"}
      aria-expanded={abierto}
      className={cn(
        "flex h-12 w-12 shrink-0 items-center justify-center rounded-campo active:scale-[0.97]",
        abierto
          ? "bg-card text-brand shadow-[inset_0_0_0_1.5px_var(--brand)]"
          : "bg-brand text-brand-foreground shadow-[0_4px_12px_var(--sombra-marca)]",
      )}
    >
      <Phone className="h-4 w-4" />
    </button>
  );
}
