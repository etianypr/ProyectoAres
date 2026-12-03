// El número de parada (spec 050, diseño del dueño): un cuadrado de esquinas redondeadas
// en el color de marca, con el número en mono y una sombra del mismo color. El chico
// (30 px) va en las listas; el verde, en lo terminado. Sin número lleva un ícono (la
// cabecera de un paso, «Ruta completada»).

import { cn } from "@/lib/comun/utils";

export function NumParada({
  children,
  chico = false,
  ok = false,
  className,
}: {
  children: React.ReactNode;
  chico?: boolean;
  ok?: boolean;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "flex shrink-0 items-center justify-center font-mono font-bold text-white",
        chico ? "h-[30px] w-[30px] rounded-[9px] text-[13px]" : "h-11 w-11 rounded-campo text-lg",
        ok ? "bg-ok" : "bg-brand",
        chico
          ? ok ? "shadow-[0_3px_8px_var(--sombra-ok)]" : "shadow-[0_3px_8px_var(--sombra-marca)]"
          : ok ? "shadow-[0_4px_12px_var(--sombra-ok)]" : "shadow-[0_4px_12px_var(--sombra-marca)]",
        className,
      )}
    >
      {children}
    </span>
  );
}
