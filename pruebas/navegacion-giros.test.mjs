// Navegación ARES en terreno (dueño, 2026-11-29, tras manejar con la spec 047):
//   1. la flecha y el mapa doblaban antes que el auto;
//   2. salirse de la línea se notaba tarde;
//   3. la salida de la parada no miraba hacia dónde quedó apuntando el auto.
// Líneas en L armadas (100 m al este y 100 m al norte, con un vértice cada 10 m, como las de la
// red propia) y lecturas de GPS a 1 Hz. Puro, sin red.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ajustarATrazado, giroEntre, recortarTrazado, rumboAdelante, rumboDelCamino } from "@/lib/geo/trazado";
import { hayQueRetrazar, SIN_DESVIO } from "@/lib/geo/desvio";
import { anotarRumboDeManejo, rumboEnMovimiento, rumboParaMostrar, saleAlReves } from "@/lib/geo/rumbo-del-auto";

const ORIGEN = { lat: -18.48, lng: -70.31 };
const M_LAT = 1 / 111_195;
const M_LNG = 1 / (111_195 * Math.cos((ORIGEN.lat * Math.PI) / 180));
/** El punto a `este` y `norte` metros del origen. */
const en = (este, norte) => ({ lat: ORIGEN.lat + norte * M_LAT, lng: ORIGEN.lng + este * M_LNG });
const lngLat = (p) => [p.lng, p.lat];

/** 100 m al este y doblar al norte otros 100 m, un vértice cada 10 m. */
const L = [...Array.from({ length: 11 }, (_, i) => en(i * 10, 0)), ...Array.from({ length: 10 }, (_, i) => en(100, (i + 1) * 10))].map(lngLat);

/** Lo que hace use-hacia-parada con una lectura: pegarla (con la memoria del índice, como
 *  usePuntoEnRuta) y ver hacia dónde sigue la calle. */
function sobreLaLinea(linea, p, memoria) {
  const pegado = ajustarATrazado(p, linea, { desdeIndice: memoria.indice });
  if (pegado && pegado.indice > memoria.indice) memoria.indice = pegado.indice;
  return { pegado, calle: pegado ? rumboAdelante(recortarTrazado(linea, pegado), 10) : null };
}

test("rumboAdelante: la calle justo por delante, interpolada", () => {
  assert.ok(giroEntre(rumboAdelante([lngLat(en(0, 0)), lngLat(en(50, 0))]), 90) < 1);
  assert.equal(rumboAdelante([lngLat(en(0, 0)), lngLat(en(0.5, 0))]), null, "menos de 1 m no tiene rumbo");
});

test("la flecha y el mapa no doblan antes que el auto; pasada la esquina, sí", () => {
  for (const antes of [40, 20, 5]) {
    const p = en(100 - antes, 0);
    const { pegado, calle } = sobreLaLinea(L, p, { indice: 0 });
    const rumbo = rumboParaMostrar(90, calle);
    assert.ok(giroEntre(rumbo, 90) < 5, `a ${antes} m de la esquina sigue al este (${Math.round(rumbo)}°)`);
    // Lo de antes: la línea 45 m más adelante ya apuntaba al norte a 20 m de la esquina.
    if (antes === 20) assert.ok(giroEntre(rumboDelCamino(p, L, 45, pegado.indice), 90) > 30, "el rumbo de antes ya doblaba");
  }
  const { calle } = sobreLaLinea(L, en(100, 12), { indice: 9 });
  assert.ok(giroEntre(rumboParaMostrar(0, calle), 0) < 5, "pasada la esquina, al norte");
  // Detenido no hay rumbo del auto: la calle.
  assert.ok(giroEntre(rumboParaMostrar(null, rumboAdelante([lngLat(en(0, 0)), lngLat(en(50, 0))])), 90) < 1);
});

test("pasarse la esquina derecho a 30 km/h se nota a ~25 m, no a ~50", () => {
  /** Metros pasada la esquina en que se pide trazar de nuevo, con o sin el rumbo del auto. */
  const alRetrazar = (conRumbo) => {
    let estado = SIN_DESVIO;
    const memoria = { indice: 0 };
    for (let s = 0; s < 20; s++) {
      const x = 70 + s * 8.33;
      const { pegado, calle } = sobreLaLinea(L, en(x, 0), memoria);
      const r = hayQueRetrazar(estado, {
        clave: "p1",
        metrosALaLinea: pegado?.desvioM ?? null,
        precisionM: 8,
        ahora: s * 1000,
        rumboAuto: conRumbo ? 90 : null,
        rumboLinea: calle,
      });
      estado = r.estado;
      if (r.retrazar) return x - 100;
    }
    return Infinity;
  };
  const ahora = alRetrazar(true);
  const antes = alRetrazar(false);
  assert.ok(ahora <= 32, `con el rumbo: ${Math.round(ahora)} m`);
  assert.ok(antes >= 45, `solo con la distancia: ${Math.round(antes)} m`);
});

test("en una recta, el GPS desviado de costado no traza de nuevo", () => {
  const recta = Array.from({ length: 51 }, (_, i) => lngLat(en(i * 10, 0)));
  let estado = SIN_DESVIO;
  const memoria = { indice: 0 };
  for (let s = 0; s < 30; s++) {
    const costado = (s % 2 ? 1 : -1) * (10 + (s % 4) * 5); // 10 a 25 m
    const { pegado, calle } = sobreLaLinea(recta, en(20 + s * 8, costado), memoria);
    const r = hayQueRetrazar(estado, {
      clave: "p1",
      metrosALaLinea: pegado?.desvioM ?? null,
      precisionM: 15,
      ahora: s * 1000,
      rumboAuto: 90 + (s % 3) * 7 - 7, // 83° a 97°
      rumboLinea: calle,
    });
    estado = r.estado;
    assert.equal(r.retrazar, false, `lectura ${s}`);
  }
});

test("salir al revés de la línea, aunque vaya encima, traza de nuevo en la segunda lectura", () => {
  let estado = SIN_DESVIO;
  const memoria = { indice: 0 };
  const pedidos = [];
  for (let s = 0; s < 3; s++) {
    const { pegado, calle } = sobreLaLinea(L, en(30 - s * 3, 0), memoria);
    const r = hayQueRetrazar(estado, { clave: "p1", metrosALaLinea: pegado?.desvioM ?? null, precisionM: 8, ahora: s * 1000, rumboAuto: 270, rumboLinea: calle });
    estado = r.estado;
    pedidos.push(r.retrazar);
  }
  assert.deepEqual(pedidos.slice(0, 2), [false, true]);
});

test("rumboEnMovimiento: solo si el auto avanza", () => {
  assert.equal(rumboEnMovimiento({ heading: 90, velocidad: 0.5 }), null, "detenido");
  assert.equal(rumboEnMovimiento({ heading: 90, velocidad: 6 }), 90);
  assert.equal(rumboEnMovimiento({ heading: 90, velocidad: null, rumboEn: 1000, tomadaEn: 3000 }), 90, "sin velocidad, un rumbo nuevo");
  assert.equal(rumboEnMovimiento({ heading: 90, velocidad: null, rumboEn: 1000, tomadaEn: 60_000 }), null, "sin velocidad, un rumbo viejo");
  assert.equal(rumboEnMovimiento(null), null);
});

test("anotarRumboDeManejo: caminando a la puerta no pisa hacia dónde iba el auto", () => {
  const llegando = anotarRumboDeManejo(null, { ...en(0, 0), heading: 90, velocidad: 6, tomadaEn: 1 });
  assert.equal(llegando.grados, 90);
  const caminando = anotarRumboDeManejo(llegando, { ...en(5, 8), heading: 0, velocidad: 1.4, tomadaEn: 2 });
  assert.equal(caminando, llegando, "1,4 m/s es caminar");
  const detenido = anotarRumboDeManejo(llegando, { ...en(0, 0), heading: null, velocidad: 0, tomadaEn: 3 });
  assert.equal(detenido, llegando);
  assert.equal(anotarRumboDeManejo(llegando, { ...en(0, 0), heading: 180, velocidad: 5, tomadaEn: 4 }).grados, 180, "manejando, sí");
});

test("saleAlReves: el tramo del plan sale para el otro lado de donde quedó apuntando el auto", () => {
  const auto = en(0, 0);
  const manejo = { grados: 90, ...auto, en: 0 };
  const alOeste = [lngLat(en(0, 0)), lngLat(en(-60, 0))];
  const alEste = [lngLat(en(0, 0)), lngLat(en(60, 0))];
  // Una vuelta en U planeada: va 5 m al este y vuelve al oeste.
  const conU = [lngLat(en(0, 0)), lngLat(en(5, 0)), lngLat(en(-60, 0))];
  assert.equal(saleAlReves(manejo, auto, alOeste), true);
  assert.equal(saleAlReves(manejo, auto, alEste), false);
  assert.equal(saleAlReves(manejo, auto, conU), true, "la U del plan: se sigue derecho");
  assert.equal(saleAlReves(manejo, en(300, 0), alOeste), false, "el auto ya se movió a otra parte");
  assert.equal(saleAlReves(null, auto, alOeste), false, "sin rumbo de manejo no se sabe");
});
