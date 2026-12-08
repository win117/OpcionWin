// Límite de solicitudes de Alpaca (200/min por clave): pausa compartida tras un 429, presupuesto configurable y
// respaldo de los datos de mercado cuando el proveedor no responde. Sin red.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createAlpacaClient, createLimitador, ritmoDesdePresupuesto, INTERVALO_MS, RAFAGA } = require('../dist/integrations/alpaca.client');
const { createIntegrations } = require('../dist/integrations');
const { memoryFactory } = require('./helpers/memory.cjs');
const { createUniversoVivo } = require('../dist/api/v1/services/universo-vivo.service');
const { createMercadoEstado } = require('../dist/api/v1/services/mercado-estado.service');

const respuesta = (status, json, headers = {}) => new Response(JSON.stringify(json), { status, headers });

test('Limitador: tras pausar, nadie sale hasta que reabre la ventana (y sin ráfaga)', async () => {
  let t = 0;
  const reloj = async ms => { await new Promise(setImmediate); t += ms; };
  const turno = createLimitador({ ahora: () => t, esperar: reloj });
  turno.pausar(20000);
  const horas = [];
  await Promise.all([1, 2, 3].map(() => turno(false).then(() => horas.push(t))));
  assert.ok(horas[0] >= 20000, 'primera salida: ' + horas[0]);
  assert.ok(horas[2] >= 20000 + INTERVALO_MS, 'sin ráfaga al reabrir: ' + horas[2]);
  turno.pausar(10 * 60000);
  assert.equal(turno.pausadoHasta() - t, 60000, 'la pausa no pasa de un minuto');
});

test('429 con espera larga: no reintenta, pausa al cliente y responde LIMITE al instante con cuánto falta', async () => {
  let t = Date.UTC(2026, 11, 8, 15), llamadas = 0, ok = false;
  const fetch = async () => {
    llamadas += 1;
    if (ok) return respuesta(200, { MSFT: { latestTrade: { p: 1 } } });
    return respuesta(429, { message: 'too many requests' }, { 'X-RateLimit-Reset': String(Math.floor((t + 30000) / 1000)) });
  };
  const esperar = async ms => { t += ms; };
  const c = createAlpacaClient({ keyId: 'k', secretKey: 's', fetch, ahora: () => t, esperar });
  await assert.rejects(c.cotizacion('MSFT'), e => e.codigo === 'LIMITE' && e.reintentoEnMs > 20000 && e.reintentoEnMs <= 30000);
  assert.equal(llamadas, 1, 'sin reintentos que gasten más cupo');
  await assert.rejects(c.cotizacion('MSFT'), e => e.codigo === 'LIMITE' && e.reintentoEnMs > 0);
  assert.equal(llamadas, 1, 'durante la pausa no se llama al proveedor');
  t += 31000; ok = true;
  assert.equal((await c.cotizacion('MSFT')).ultimo, 1);
});

test('429 con espera corta: el reintento pasa por el limitador y respeta la pausa', async () => {
  let t = Date.UTC(2026, 11, 8, 15);
  const horas = [];
  const fetch = async () => { horas.push(t); return horas.length === 1 ? respuesta(429, {}, { 'Retry-After': '2' }) : respuesta(200, { MSFT: { latestTrade: { p: 3 } } }); };
  const c = createAlpacaClient({ keyId: 'k', secretKey: 's', fetch, ahora: () => t, esperar: async ms => { t += ms; } });
  assert.equal((await c.cotizacion('MSFT')).ultimo, 3);
  assert.ok(horas[1] - horas[0] >= 2000, 'esperó lo pedido');
});

test('Presupuesto por minuto configurable (ALPACA_SOLICITUDES_MIN)', () => {
  assert.deepEqual(ritmoDesdePresupuesto(''), { intervaloMs: INTERVALO_MS, rafaga: RAFAGA });
  assert.deepEqual(ritmoDesdePresupuesto('abc'), { intervaloMs: INTERVALO_MS, rafaga: RAFAGA });
  assert.deepEqual(ritmoDesdePresupuesto(90), { intervaloMs: 667, rafaga: 18 });
  assert.equal(ritmoDesdePresupuesto(1000).intervaloMs, Math.ceil(60000 / 190), 'nunca por encima del cupo de la cuenta');
  assert.equal(createIntegrations({ ALPACA_SOLICITUDES_MIN: '90' }, async () => respuesta(200, {})).alpaca.configurado, false);
});

test('Mapa: si las cotizaciones fallan y no hay caché, se muestra el último ranking guardado como desactualizado', async () => {
  const AHORA = Date.UTC(2026, 10, 24, 18), DIA = 86400000, iso = x => new Date(x).toISOString();
  const integraciones = caido => ({
    alpaca: {
      feed: 'iex', configurado: true,
      listarActivos: async () => { if (caido.catalogo) throw Object.assign(new Error('x'), { name: 'IntegrationError', codigo: 'LIMITE', mensaje: 'Límite.' }); return [{ simbolo: 'UNO', nombre: 'Uno Corp', negociable: true, opciones: true }]; },
      reloj: async () => ({ abierto: true }),
      cotizacionesLote: async lista => { if (caido.cotizaciones) throw Object.assign(new Error('x'), { name: 'IntegrationError', codigo: 'LIMITE', mensaje: 'Límite.' }); return Object.fromEntries(lista.map(s => [s, { ultimo: 100, cierre: 99, cierreAnterior: 95, volumen: 1e6, fechaSesion: iso(AHORA - 3600000), fechaDato: iso(AHORA - 60000) }])); },
      velasLote: async lista => Object.fromEntries(lista.map(s => [s, Array.from({ length: 260 }, (_, i) => ({ fecha: iso(AHORA - (260 - i) * DIA), apertura: 80 + i * 0.05, maximo: 81 + i * 0.05, minimo: 79 + i * 0.05, cierre: 80 + i * 0.05, volumen: 1e6 }))])),
      snapshotsOpciones: async () => [],
      noticias: async () => [],
    },
    sec: {
      tickers: async () => new Map([['UNO', { cik: '0000000001' }]]),
      marco: async ({ concepto, periodo }) => (concepto.endsWith('WeightedAverageNumberOfDilutedSharesOutstanding') && periodo === 'CY2026Q3' ? [{ cik: '0000000001', valor: 5e8 }] : []),
      perfil: async () => ({ sic: 7372, industria: 'Software', presenta10Q: true }),
      fundamentales: async () => ({}),
      cargarTenencias13F: async () => {},
      tenencias13F: async () => [],
    },
  });
  const factory = memoryFactory(), opciones = { factory, ahora: () => AHORA, ritmoIvMs: 0, esperar: async () => {}, esperarLimite: async () => {} };
  await createUniversoVivo({ integraciones: integraciones({}), ...opciones }).actualizarAhora();
  const u = createUniversoVivo({ integraciones: integraciones({ catalogo: true, cotizaciones: true }), ...opciones });
  await u.recuperar();
  const m = await u.mapa();
  assert.equal(m.desactualizado, true);
  assert.equal(m.items.find(i => i.simbolo === 'UNO')?.precio, 100);
  // Sin nada guardado, el error del proveedor se sigue informando.
  const vacio = createUniversoVivo({ integraciones: integraciones({ cotizaciones: true }), ...opciones, factory: memoryFactory() });
  await assert.rejects(vacio.mapa(), e => e.codigo === 'LIMITE');
});

test('Franja de índices: sin cotizaciones se conservan los precios anteriores', async () => {
  let t = Date.UTC(2026, 10, 24, 18), caido = false;
  const alpaca = {
    feed: 'iex',
    reloj: async () => ({ abierto: true }),
    buscarActivo: async s => ({ nombre: s + ' ETF' }),
    cotizacionesLote: async lista => { if (caido) throw new Error('429'); return Object.fromEntries(lista.map(s => [s, { ultimo: 500, cierre: 499, cierreAnterior: 490, fechaSesion: new Date(t).toISOString() }])); },
  };
  const estado = createMercadoEstado({ integraciones: { alpaca }, ahora: () => t, env: { INDICES_REFERENCIA: 'SPY' } });
  assert.equal((await estado()).indices[0].precio, 500);
  t += 60000; caido = true;
  const r = await estado();
  assert.equal(r.indices[0].precio, 500); assert.equal(r.desactualizado, true);
});
