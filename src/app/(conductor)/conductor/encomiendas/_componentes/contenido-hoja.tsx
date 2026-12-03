"use client";

// Lo de adentro de la hoja deslizable, lo que se mira parado (sale de
// pantalla.tsx, spec 002 T037). Desde la spec 027 va solo lo del paso del día
// que toca, con los ⚠ primero: la cabecera ya dice el paso y su botón.

import { AlertTriangle, Package } from "lucide-react";
import type { Pedido } from "@/lib/encomiendas/local/almacen";
import type { ResultadoVisita } from "@/lib/encomiendas/estados";
import type { PropuestaRuta } from "@/lib/encomiendas/local/generar-ruta";
import { problemasDelPedido } from "@/lib/encomiendas/problemas";
import type { DiaEnCurso, Parada } from "../_hooks/use-dia-trabajo";
import type { Paso } from "../_hooks/paso-del-dia";
import { useEvento } from "../_hooks/use-evento";
import { AdvertenciasRuta } from "./advertencias-ruta";
import { AyerHoja } from "./ayer-hoja";
import { BorrarPedidos } from "./borrar-pedidos";
import { CampoBuscar } from "./campo-buscar";
import { EnlacesHoja } from "./enlaces-hoja";
import { GenerarRutaLocal } from "./generar-ruta-local";
import { ListaNoEntregados } from "./lista-no-entregados";
import { PedidosFueraDeRuta } from "./pedidos-fuera";
import { Plegable } from "./plegable";
import { PorResolver } from "./por-resolver";
import { RutaDelDia } from "./ruta-del-dia";
import { Seccion } from "./seccion";
import { TuDia } from "./tu-dia";

export function ContenidoHoja({
  paso,
  dia,
  fecha,
  direccionEmpresa,
  lecturaIA,
  guardando,
  metaBono,
  ayer,
  sinRutear,
  sinUbicar,
  entregadas,
  noEntregadas,
  porcentaje,
  onEliminar,
  onEditar,
  onLlamar,
  onCambiar,
  onSumar,
  onCargarGuia,
  onAgregar,
  onBuscar,
  onPropuesta,
  onResolver,
}: {
  paso: Paso;
  dia: DiaEnCurso;
  fecha: string;
  direccionEmpresa: string | null;
  lecturaIA: boolean;
  guardando: boolean;
  metaBono: number | null;
  ayer: { entregadas: number; noEntregadas: number; deHoy?: boolean } | null;
  /** Pedidos pendientes fuera de la ruta, y cuántos de ellos sin punto. */
  sinRutear: Pedido[];
  sinUbicar: number;
  /** Cifras de la ruta del día. */
  entregadas: number;
  noEntregadas: number;
  porcentaje: number;
  onEliminar: (pedidoId: string) => void;
  onEditar: (pedido: Pedido) => void;
  /** Llamar desde la fila de la ruta del día (spec 050, P1). */
  onLlamar?: (parada: Parada) => void;
  /** Pasar una parada cerrada a otro estado (spec 033, G5). */
  onCambiar: (pedidoId: string, nuevo: ResultadoVisita) => void;
  onSumar: () => Promise<void>;
  onCargarGuia: () => void;
  onAgregar: () => void;
  /** Abre el buscador de OF o dirección (buscar-pedido.tsx). */
  onBuscar: () => void;
  /** null descarta la propuesta a la vista (después de «Borrar pedidos» traería paradas que ya no están). */
  onPropuesta: (propuesta: PropuestaRuta | null) => void;
  /** Abre de a uno los pedidos pendientes con ⚠. */
  onResolver: () => void;
}) {
  const { paradas, activa, pedidos } = dia;
  // Estable: va a la ruta del día, que está memorizada.
  const buscar = useEvento(onBuscar);

  // Con la ruta armada igual, los ⚠ se siguen resolviendo desde acá (spec 027).
  const conProblema = pedidos.filter((p) => p.resultado === "pendiente" && problemasDelPedido(p).length > 0).length;
  const porResolver =
    conProblema > 0 ? (
      <Seccion titulo={`Por resolver · ${conProblema}`}>
        <button
          type="button"
          onClick={onResolver}
          className="flex w-full items-center justify-center gap-2 rounded-2xl bg-warn-bg py-3.5 text-sm font-semibold text-warn"
        >
          <AlertTriangle className="h-4 w-4" />
          {conProblema === 1 ? "Resolver advertencia" : `Resolver ${conProblema} advertencias`}
        </button>
      </Seccion>
    ) : null;

  const tuDia = (
    <TuDia
      motivoNoCerrar={
        dia.motivoNoCerrar && paradas.length > 0 && noEntregadas + entregadas === paradas.length
          ? dia.motivoNoCerrar
          : null
      }
      sinEnviar={dia.sinEnviar}
      errorEnvio={dia.errorEnvio}
      enviando={dia.enviando}
      onReintentar={dia.intentar}
      rechazados={dia.rechazados}
      correccionesRechazadas={dia.correccionesRechazadas}
    />
  );

  // Los pedidos que no entraron en la ruta se muestran acá mismo, no detrás de
  // un botón: verlos ES la explicación de qué hay que hacer con ellos —tocarlos
  // para arreglar la dirección, o sumarlos a la ruta—. Sin ninguno, no hay sección.
  const fuera = (titulo: string) => (
    <PedidosFueraDeRuta
      titulo={titulo}
      fecha={fecha}
      pedidos={sinRutear}
      sinUbicar={sinUbicar}
      hayRuta={paradas.length > 0}
      lecturaIA={lecturaIA}
      guardando={guardando}
      onEditar={onEditar}
      onEliminar={onEliminar}
      onRecargar={() => void dia.recargar()}
      onSumar={onSumar}
    />
  );

  const enlaces = (conRehacer: boolean) => (
    <EnlacesHoja
      onAgregar={onAgregar}
      onCargarGuia={onCargarGuia}
      rehacer={
        conRehacer ? (
          <GenerarRutaLocal fecha={fecha} direccionEmpresa={direccionEmpresa} regenerar onPropuesta={onPropuesta} />
        ) : undefined
      }
    />
  );

  const ruta = (soloLista = false) => (
    <RutaDelDia
      paradas={paradas}
      activaId={activa?.pedido.id ?? null}
      entregadas={entregadas}
      porcentaje={porcentaje}
      metaBono={metaBono}
      entregadasDelDia={pedidos.filter((p) => p.resultado === "entregado").length}
      onEliminar={onEliminar}
      onEditar={onEditar}
      onCambiar={onCambiar}
      onLlamar={onLlamar}
      onBuscar={soloLista ? undefined : buscar}
      soloLista={soloLista}
    />
  );

  if (paso === "guia") {
    return (
      // 16 px desde «Agregar pedido manualmente» hasta las estadísticas, como el diseño (V2G1).
      <div className="-mt-2 flex flex-col gap-3">
        {/* Siempre las dos tarjetas (spec 050): sin día anterior, en 0. */}
        <AyerHoja ayer={ayer ?? { entregadas: 0, noEntregadas: 0 }} />
        {tuDia}
      </div>
    );
  }

  // «Borrar pedidos» (dueño, 2026-11-18): al final de la hoja antes de la ruta, para volver a cargar la
  // guía. Arriba, en la cabecera, alargaba la pestaña y cambiaba el diseño.
  const borrar = (
    <div className="mt-4">
      <BorrarPedidos
        fecha={fecha}
        pedidos={pedidos}
        idsEnRuta={new Set(paradas.map((p) => p.pedido.id))}
        onBorrados={async () => {
          // Una ruta propuesta a la vista traería paradas que ya no están: se descarta.
          onPropuesta(null);
          await dia.recargar();
        }}
      />
    </div>
  );

  if (paso === "resolver") {
    const conProblema = sinRutear.filter((p) => problemasDelPedido(p).length > 0);
    return (
      <>
        <PorResolver
          fecha={fecha}
          conProblema={conProblema}
          listos={sinRutear.filter((p) => !conProblema.includes(p))}
          sinUbicar={sinUbicar}
          lecturaIA={lecturaIA}
          onEditar={onEditar}
          onEliminar={onEliminar}
          onRecargar={() => void dia.recargar()}
        />
        {tuDia}
        {borrar}
      </>
    );
  }

  // Antes de armar la ruta, «Sumar otra guía» y «Agregar pedido» van en la cabecera, a la
  // vista (cabecera-sin-parada.tsx): aquí abajo no se repiten.
  if (paso === "ruta") {
    return (
      <>
        {fuera(`Pedidos · ${sinRutear.length}`)}
        {tuDia}
        {borrar}
      </>
    );
  }

  if (paso === "carga") {
    return (
      <>
        {porResolver}
        {/* En vez de la lista «Faltan» (dueño, 2026-12-01: «es inútil que me marque los paquetes
            que están sin escanear»): el contador de la cabecera dice cuántos. */}
        <CampoBuscar onBuscar={onBuscar} />
        <AdvertenciasRuta advertencias={dia.ruta?.advertencias ?? []} />
        {fuera("Pedidos fuera de la ruta")}
        {enlaces(true)}
        {tuDia}
      </>
    );
  }

  if (paso === "cierre") {
    const enRuta = paradas.map((p) => p.pedido);
    const ids = new Set(enRuta.map((p) => p.id));
    // Los que llegaron tarde con la ruta completa van arriba, para sumarlos
    // (spec 033, llega-tarde); no son «no entregados» mientras se puedan sumar.
    const tarde = new Set(sinRutear.map((p) => p.id));
    const noEntregados = [...enRuta, ...pedidos.filter((p) => !ids.has(p.id))].filter(
      (p) => p.resultado !== "entregado" && !tarde.has(p.id),
    );
    // D1 (spec 050): la lista de no entregados con su título adentro y «Ruta del día · N» como
    // una fila que se abre, con su ícono y el resumen debajo.
    return (
      <div className="-mt-2">
        {fuera("Pedidos fuera de la ruta")}
        <div className="flex flex-col gap-2.5 not-first:mt-5">
          <ListaNoEntregados
            pedidos={noEntregados}
            cabecera={<span className="text-[15px] font-bold">No entregados · {noEntregados.length}</span>}
          />
          <Plegable
            icono={Package}
            titulo={`Ruta del día · ${paradas.length}`}
            resumen={`${entregadas} ${entregadas === 1 ? "entregado" : "entregados"} · ${noEntregadas} ${noEntregadas === 1 ? "no entregado" : "no entregados"}`}
          >
            {ruta(true)}
          </Plegable>
        </div>
        {tuDia}
      </div>
    );
  }

  // Recorriendo: la parada activa está en la cabecera (spec 020). Con -mt-2, como el paso de la
  // guía: 16 px entre los botones de la parada y la primera sección (P1).
  return (
    <div className="-mt-2">
      {porResolver}
      {/* En vez de «Sin escanear · N» (dueño, 2026-12-01) va «Buscar OF o dirección», dentro de la
          ruta del día, bajo su barra. «Reanudar carga» salió (dueño, 2026-12-02: «es inútil porque
          hay un botón de escáner arriba»): el ícono de escanear del carril sigue con la ruta. */}
      {ruta()}
      <AdvertenciasRuta advertencias={dia.ruta?.advertencias ?? []} />
      {fuera("Pedidos fuera de la ruta")}
      {enlaces(true)}
      {tuDia}
    </div>
  );
}
