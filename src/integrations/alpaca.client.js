// Adaptador de Alpaca: Market Data (acciones, opciones, noticias) y Trading PAPER.
// ADR-004/005/006. Credenciales solo en el servidor; nunca se devuelven ni se incluyen en errores.
// Documentación verificada: ver src/integrations/README.md.
import { IntegrationError } from './errors';
import { createHttp } from './http';
import { createFlujoOrdenes } from './alpaca.stream';

export const ALPACA_PAPER_URL = 'https://paper-api.alpaca.markets';
export const ALPACA_DATA_URL = 'https://data.alpaca.markets';
const PROVEEDOR = 'alpaca';
const MAX_PAGINAS = 20;
// La cuenta permite 200 solicitudes por minuto. Ráfaga de 30 + una cada 400 ms (150/min) ⇒ nunca más de 180 en 60 segundos.
export const INTERVALO_MS = 400;
export const RAFAGA = 30;

const ESTADOS_ORDEN = {
  pending_new: 'enviada',
  held: 'enviada',
  accepted: 'aceptada',
  new: 'aceptada',
  accepted_for_bidding: 'aceptada',
  pending_cancel: 'aceptada',
  pending_replace: 'aceptada',
  stopped: 'aceptada',
  suspended: 'aceptada',
  done_for_day: 'aceptada',
  partially_filled: 'parcial',
  filled: 'ejecutada',
  calculated: 'ejecutada',
  canceled: 'cancelada',
  replaced: 'cancelada',
  rejected: 'rechazada',
  expired: 'expirada',
};
export const mapearEstadoOrden = (status, cantidadEjecutada = 0) => {
  if (status === 'done_for_day' && cantidadEjecutada > 0) return 'parcial';
  return ESTADOS_ORDEN[status] || 'enviada';
};

const num = v => {
  if (v === undefined || v === null || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};
const texto = v => (typeof v === 'string' && v.trim() ? v.trim() : null);
const fechaIso = v => {
  if (!v) return v;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? undefined : d.toISOString().slice(0, 10);
};
const simboloValido = s => typeof s === 'string' && /^[A-Za-z0-9.\-/]{1,32}$/.test(s.trim());

const validacion = mensaje => new IntegrationError({ proveedor: PROVEEDOR, codigo: 'VALIDACION', mensaje });

const normalizarUrl = u => String(u).trim().replace(/\/+$/, '').toLowerCase();

// Tope de una pausa por 429: la ventana de Alpaca es de un minuto.
export const PAUSA_MAX_MS = 60000;
// Una consulta de datos espera en la fila como máximo esto durante una pausa; si falta más, falla con LIMITE.
const ESPERA_DATOS_MAX_MS = 10000;

// Presupuesto por minuto configurable (ALPACA_SOLICITUDES_MIN): si dos procesos comparten la clave (local y Render,
// o un script de humo con el servidor encendido), cada uno debe quedarse con una parte de las 200 por minuto.
export const ritmoDesdePresupuesto = porMinuto => {
  const n = Number(porMinuto);
  if (!Number.isFinite(n) || n <= 0) return { intervaloMs: INTERVALO_MS, rafaga: RAFAGA };
  const tope = Math.min(n, 190);
  return { intervaloMs: Math.ceil(60000 / tope), rafaga: Math.max(1, Math.min(RAFAGA, Math.floor(tope / 5))) };
};

// Cubo de fichas con dos colas: las llamadas de operación (órdenes, posiciones, cuenta) pasan antes que los datos de mercado.
// `pausar(ms)`: tras un 429 nadie sale hasta que Alpaca reabre la ventana (antes cada llamada reintentaba por su cuenta y
// gastaba aún más cupo).
export const createLimitador = ({ intervaloMs = INTERVALO_MS, rafaga = RAFAGA, esperar = ms => new Promise(r => { setTimeout(r, ms); }), ahora = Date.now } = {}) => {
  const urgentes = [], normales = [];
  let fichas = rafaga, ultima = ahora(), activo = false, pausadoHasta = 0;
  const atender = async () => {
    if (activo) return;
    activo = true;
    while (urgentes.length || normales.length) {
      const t = ahora();
      if (t < pausadoHasta) { await esperar(pausadoHasta - t); continue; }
      fichas = Math.min(rafaga, fichas + Math.max(0, t - ultima) / intervaloMs);
      ultima = t;
      if (fichas >= 1) { fichas -= 1; (urgentes.shift() || normales.shift())(); } else await esperar(Math.ceil((1 - fichas) * intervaloMs));
    }
    activo = false;
  };
  const turno = urgente => {
    if (!intervaloMs) return Promise.resolve(); // sin límite (pruebas)
    return new Promise(resolve => { (urgente ? urgentes : normales).push(resolve); atender(); });
  };
  turno.pausar = ms => {
    if (!intervaloMs || !(ms > 0)) return;
    const t = ahora();
    pausadoHasta = Math.max(pausadoHasta, t + Math.min(ms, PAUSA_MAX_MS));
    fichas = 0; ultima = pausadoHasta; // al reabrir se empieza sin ráfaga
  };
  turno.pausadoHasta = () => pausadoHasta;
  return turno;
};

// --- Normalizadores (exportados para pruebas e integración) ---
export const normalizarVela = b => ({
  fecha: b.t, apertura: num(b.o), maximo: num(b.h), minimo: num(b.l), cierre: num(b.c), volumen: num(b.v),
});

export const normalizarContrato = c => ({
  proveedor: PROVEEDOR,
  contratoExternoId: c.symbol,
  simbolo: c.underlying_symbol || c.root_symbol,
  tipo: c.type,
  strike: num(c.strike_price),
  vencimiento: c.expiration_date,
  multiplicador: num(c.multiplier) || num(c.size) || 100,
  activo: c.status ? c.status === 'active' : true,
  ...(num(c.open_interest) != null ? { interesAbierto: num(c.open_interest), interesAbiertoFecha: texto(c.open_interest_date) } : {}),
});

export const normalizarSnapshotOpcion = (simbolo, s = {}) => {
  const g = s.greeks || {};
  return {
    contratoExternoId: simbolo,
    bid: num(s.latestQuote?.bp),
    ask: num(s.latestQuote?.ap),
    ultimo: num(s.latestTrade?.p),
    ultimoFecha: s.latestTrade?.t || null,
    ...(num(s.prevDailyBar?.c) != null ? { cierreAnterior: num(s.prevDailyBar.c) } : {}),
    ...(num(s.dailyBar?.v) != null ? { volumen: num(s.dailyBar.v) } : {}),
    volatilidadImplicita: num(s.impliedVolatility),
    griegas: { delta: num(g.delta), gamma: num(g.gamma), theta: num(g.theta), vega: num(g.vega), rho: num(g.rho) },
    fechaDato: s.latestQuote?.t || s.latestTrade?.t || null,
  };
};

export const normalizarNoticia = n => ({
  proveedor: PROVEEDOR,
  noticiaExternaId: String(n.id),
  titulo: n.headline,
  resumen: texto(n.summary),
  url: n.url,
  publicadaEn: n.created_at,
  simbolos: Array.isArray(n.symbols) ? n.symbols : [],
  fuenteOriginal: n.source || null,
});

export const normalizarOrden = o => {
  const cantidadEjecutada = num(o.filled_qty) || 0;
  return {
    ordenExternaId: o.id,
    clientOrderId: o.client_order_id,
    estado: mapearEstadoOrden(o.status, cantidadEjecutada),
    estadoProveedor: o.status,
    claseOrden: o.order_class || 'simple',
    cantidad: num(o.qty),
    cantidadEjecutada,
    // Alpaca da en negativo el precio neto de un crédito; aquí siempre es un monto positivo (la orden ya dice si es crédito).
    precioPromedioEjecucion: num(o.filled_avg_price) == null ? null : Math.abs(num(o.filled_avg_price)),
    creadaEn: o.created_at || null,
    actualizadaEn: o.updated_at || null,
    componentes: Array.isArray(o.legs)
      ? o.legs.map(l => ({ ordenExternaId: l.id, simbolo: l.symbol, accion: l.side, intencion: l.position_intent, proporcion: num(l.ratio_qty), estadoProveedor: l.status }))
      : [],
  };
};

export const normalizarPosicion = p => {
  const cantidad = num(p.qty);
  return {
    posicionExternaId: p.asset_id,
    simbolo: p.symbol,
    lado: p.side === 'short' || cantidad < 0 ? 'short' : 'long',
    cantidad: Math.abs(cantidad ?? 0),
    precioPromedio: num(p.avg_entry_price),
    precioActual: num(p.current_price),
    valorMercado: num(p.market_value),
    claseActivo: p.asset_class || null,
    plNoRealizado: num(p.unrealized_pl),
    plPctNoRealizado: num(p.unrealized_plpc), // fracción (0.05 = 5 %)
  };
};

// Convención de precio límite (única traducción, aquí):
// - Nuestra API: `precioLimite` es SIEMPRE el precio neto positivo por unidad; `credito: true` marca una orden multi-pata de crédito neto.
// - Alpaca (referencia POST /v2/orders, CreateOrderRequest.limit_price, orden mleg): valor positivo = débito neto; valor NEGATIVO = crédito neto.
//   Por eso un crédito (p. ej. iron condor vendido) se envía como limit_price negativo. Órdenes de una pata: siempre positivo.
// - Alpaca exige 2 decimales si |precio| >= 1 y hasta 4 si < 1.
const formatearPrecio = n => String(Number(n.toFixed(Math.abs(n) >= 1 ? 2 : 4)));
export const precioLimiteAlpaca = (precioLimite, credito, multipata) => {
  if (!Number.isFinite(precioLimite) || precioLimite === 0) throw validacion('precioLimite debe ser un número distinto de cero.');
  if (credito && !multipata) throw validacion('credito solo aplica a órdenes multi-pata.');
  if (precioLimite < 0) { // compatibilidad: valor ya expresado en la convención de Alpaca (crédito negativo), solo multi-pata
    if (credito || !multipata) throw validacion('precioLimite debe ser positivo; usa credito: true para crédito neto.');
    return formatearPrecio(precioLimite);
  }
  return formatearPrecio(credito ? -precioLimite : precioLimite);
};

// Construye el cuerpo de POST /v2/orders a partir de una orden neutral.
export const construirCuerpoOrden = orden => {
  if (!orden || typeof orden !== 'object') throw validacion('Orden requerida.');
  const { clientOrderId, tipo, vigencia = 'day', cantidad, precioLimite, componentes, credito = false } = orden;
  if (typeof clientOrderId !== 'string' || !clientOrderId.trim() || clientOrderId.length > 128) throw validacion('clientOrderId requerido (máximo 128 caracteres).');
  if (!['market', 'limit'].includes(tipo)) throw validacion('tipo debe ser market o limit.');
  if (!['day', 'gtc'].includes(vigencia)) throw validacion('vigencia debe ser day o gtc.');
  if (!Number.isSafeInteger(cantidad) || cantidad < 1) throw validacion('cantidad debe ser un entero positivo.');
  if (tipo === 'limit' && !Number.isFinite(precioLimite)) throw validacion('precioLimite requerido para orden limit.');
  if (tipo === 'market' && precioLimite != null) throw validacion('Una orden market no lleva precioLimite.');
  if (!Array.isArray(componentes) || componentes.length < 1 || componentes.length > 4) throw validacion('Se requieren de 1 a 4 componentes.');
  for (const c of componentes) {
    if (!simboloValido(c?.simbolo)) throw validacion('Símbolo de componente inválido.');
    if (!['buy', 'sell'].includes(c.accion)) throw validacion('accion debe ser buy o sell.');
    if (c.intencion != null && !String(c.intencion).startsWith(`${c.accion}_`)) throw validacion('La intención debe corresponder a la acción.');
    if (c.proporcion != null && (!Number.isSafeInteger(c.proporcion) || c.proporcion < 1)) throw validacion('proporcion debe ser un entero positivo.');
  }
  const base = {
    type: tipo,
    time_in_force: vigencia,
    client_order_id: clientOrderId,
    ...(tipo === 'limit' ? { limit_price: precioLimiteAlpaca(precioLimite, credito === true, Array.isArray(componentes) && componentes.length > 1) } : {}),
  };
  if (componentes.length === 1) {
    const [c] = componentes;
    return {
      ...base,
      symbol: c.simbolo,
      qty: String(cantidad * (c.proporcion || 1)),
      side: c.accion,
      ...(c.intencion ? { position_intent: c.intencion } : {}),
    };
  }
  // Multi-pata: symbol y side se omiten en el nivel superior; qty = unidades de estrategia.
  return {
    ...base,
    order_class: 'mleg',
    qty: String(cantidad),
    legs: componentes.map(c => ({
      symbol: c.simbolo,
      ratio_qty: String(c.proporcion || 1),
      side: c.accion,
      ...(c.intencion ? { position_intent: c.intencion } : {}),
    })),
  };
};

export const createAlpacaClient = ({
  keyId,
  secretKey,
  feed = 'iex',
  opcionesFeed = 'indicative',
  fetch: fetchFn = globalThis.fetch,
  dataUrl = ALPACA_DATA_URL,
  tradingUrl = ALPACA_PAPER_URL,
  timeoutMs,
  intervaloMs = INTERVALO_MS,
  rafaga = RAFAGA,
  esperar,
  ahora,
  maxPaginas = MAX_PAGINAS,
  WebSocket,
} = {}) => {
  // ADR-005: solo paper. Cualquier otra URL de trading se rechaza al construir.
  if (normalizarUrl(tradingUrl) !== ALPACA_PAPER_URL) {
    throw new IntegrationError({ proveedor: PROVEEDOR, codigo: 'NO_PERMITIDO', mensaje: `Solo se permite Alpaca paper (${ALPACA_PAPER_URL}); el entorno live está bloqueado.` });
  }
  if (!/^https:\/\//i.test(String(dataUrl))) throw validacion('dataUrl debe usar https.');
  const baseDatos = String(dataUrl).replace(/\/+$/, '');
  const id = typeof keyId === 'string' ? keyId.trim() : '';
  const secreto = typeof secretKey === 'string' ? secretKey.trim() : '';
  const configurado = Boolean(id && secreto);

  const turno = createLimitador({ intervaloMs, rafaga, esperar, ahora });
  const http = createHttp({
    proveedor: PROVEEDOR, fetch: fetchFn, timeoutMs, esperar, ahora,
    secretos: [id, secreto],
    headers: configurado ? { 'APCA-API-KEY-ID': id, 'APCA-API-SECRET-KEY': secreto } : {},
    alLimite: ms => turno.pausar(ms),
  });

  const exigirCredenciales = () => {
    if (!configurado) throw new IntegrationError({ proveedor: PROVEEDOR, codigo: 'SIN_CREDENCIALES', mensaje: 'Faltan ALPACA_KEY_ID / ALPACA_SECRET_KEY en el servidor.' });
  };
  const exigirSimbolo = s => {
    if (!simboloValido(s)) throw validacion('Símbolo inválido.');
    return s.trim().toUpperCase();
  };
  const esOperacion = ruta => /^\/v2\/(orders|positions|account)\b/.test(ruta);
  // El turno se pide en cada intento (también en los reintentos tras un 429), así todos respetan el cupo y las pausas.
  // Datos de mercado durante una pausa larga: se responde enseguida con LIMITE (y cuánto falta) en vez de dejar al usuario esperando.
  const horaActual = ahora || Date.now;
  const turnoDatos = () => {
    const falta = turno.pausadoHasta() - horaActual();
    if (falta > ESPERA_DATOS_MAX_MS) throw new IntegrationError({ proveedor: PROVEEDOR, codigo: 'LIMITE', status: 429, reintentoEnMs: falta, mensaje: 'Límite de solicitudes del proveedor alcanzado.' });
    return turno(false);
  };
  const datos = async (ruta, query) => { exigirCredenciales(); return http.request({ url: `${baseDatos}${ruta}`, query, antes: turnoDatos }); };
  const trading = async (ruta, opciones = {}) => { exigirCredenciales(); const urgente = esOperacion(ruta); return http.request({ url: `${ALPACA_PAPER_URL}${ruta}`, ...opciones, antes: () => turno(urgente) }); };

  // Recorre páginas con next_page_token hasta agotar, alcanzar `tope` elementos o maxPaginas.
  const paginar = async (llamar, extraer, tope = Infinity, paginasMax = maxPaginas) => {
    const items = [];
    let token;
    for (let pagina = 0; pagina < paginasMax; pagina += 1) {
      const cuerpo = await llamar(token);
      items.push(...extraer(cuerpo || {}));
      token = cuerpo?.next_page_token;
      if (!token || items.length >= tope) break;
    }
    return Number.isFinite(tope) ? items.slice(0, tope) : items;
  };

  const buscarActivo = async simbolo => {
    const s = exigirSimbolo(simbolo);
    const a = await trading(`/v2/assets/${encodeURIComponent(s)}`);
    return {
      activoExternoId: a.id,
      simbolo: a.symbol,
      nombre: a.name,
      mercado: a.exchange,
      clase: a.class,
      estado: a.status,
      negociable: Boolean(a.tradable),
      opcionable: Array.isArray(a.attributes) ? a.attributes.includes('has_options') : null,
    };
  };

  // Lista de activos negociables de EE. UU. (para búsqueda). Una sola llamada: la respuesta no se pagina.
  const listarActivos = async () => {
    const lista = await trading('/v2/assets', { query: { status: 'active', asset_class: 'us_equity' } });
    return (Array.isArray(lista) ? lista : []).filter(a => a && texto(a.symbol)).map(a => ({
      simbolo: a.symbol,
      nombre: texto(a.name) || a.symbol,
      mercado: a.exchange || null,
      negociable: Boolean(a.tradable),
      opciones: Array.isArray(a.attributes) ? (a.attributes.includes('has_options') || a.attributes.includes('options_enabled')) : false,
    }));
  };

  const velas = async (simbolo, { intervalo = '1Day', desde, hasta, limite = 1000, ajuste = 'split', feed: feedVelas = feed } = {}) => {
    const s = exigirSimbolo(simbolo);
    const tope = Math.max(1, Math.min(Number(limite) || 1000, 10000));
    return paginar(
      token => datos('/v2/stocks/bars', {
        symbols: s, timeframe: intervalo, start: desde, end: hasta,
        limit: Math.min(tope, 10000), feed: feedVelas, adjustment: ajuste, sort: 'asc', page_token: token,
      }),
      cuerpo => (cuerpo.bars?.[s] || []).map(normalizarVela),
      tope,
    );
  };

  const cotizacion = async simbolo => {
    const s = exigirSimbolo(simbolo);
    const cuerpo = await datos('/v2/stocks/snapshots', { symbols: s, feed });
    const snap = cuerpo?.[s];
    if (!snap) throw new IntegrationError({ proveedor: PROVEEDOR, status: 404, codigo: 'NO_ENCONTRADO', mensaje: `Sin cotización para ${s}.` });
    return {
      simbolo: s,
      bid: num(snap.latestQuote?.bp),
      ask: num(snap.latestQuote?.ap),
      ultimo: num(snap.latestTrade?.p),
      apertura: num(snap.dailyBar?.o),
      maximo: num(snap.dailyBar?.h),
      minimo: num(snap.dailyBar?.l),
      cierre: num(snap.dailyBar?.c),
      volumen: num(snap.dailyBar?.v),
      cierreAnterior: num(snap.prevDailyBar?.c),
      fechaDato: snap.latestTrade?.t || snap.latestQuote?.t || snap.dailyBar?.t || null,
      feed,
    };
  };

  // Velas de varios símbolos en pocas solicitudes (endpoint multi-símbolo). Devuelve { SIMBOLO: [vela] } (solo con datos).
  const velasLote = async (simbolos, { intervalo = '1Day', desde, hasta, ajuste = 'split', feed: feedVelas = feed } = {}) => {
    const lista = [...new Set((Array.isArray(simbolos) ? simbolos : []).map(exigirSimbolo))];
    const salida = {};
    if (!lista.length) return salida;
    const pares = await paginar(
      token => datos('/v2/stocks/bars', {
        symbols: lista, timeframe: intervalo, start: desde, end: hasta,
        limit: 10000, feed: feedVelas, adjustment: ajuste, sort: 'asc', page_token: token,
      }),
      cuerpo => Object.entries(cuerpo.bars || {}).flatMap(([s, barras]) => (barras || []).map(b => [s, normalizarVela(b)])),
      Infinity, 60,
    );
    for (const [s, vela] of pares) (salida[s] ||= []).push(vela);
    return salida;
  };

  // Snapshots de varios símbolos en una solicitud. Devuelve { SIMBOLO: { ultimo, cierreAnterior, cierre, volumen, fechaDato } }.
  const cotizacionesLote = async (simbolos, { feed: feedCotizacion = feed } = {}) => {
    const lista = [...new Set((Array.isArray(simbolos) ? simbolos : []).map(exigirSimbolo))];
    const salida = {};
    if (!lista.length) return salida;
    const cuerpo = await datos('/v2/stocks/snapshots', { symbols: lista, feed: feedCotizacion });
    for (const [s, snap] of Object.entries(cuerpo || {})) {
      if (!snap) continue;
      salida[s] = {
        ultimo: num(snap.latestTrade?.p), cierre: num(snap.dailyBar?.c), cierreAnterior: num(snap.prevDailyBar?.c),
        volumen: num(snap.dailyBar?.v), fechaDato: snap.latestTrade?.t || snap.dailyBar?.t || null,
        apertura: num(snap.dailyBar?.o), maximo: num(snap.dailyBar?.h), minimo: num(snap.dailyBar?.l), fechaSesion: snap.dailyBar?.t || null,
      };
    }
    return salida;
  };

  // Reloj del mercado (/v2/clock).
  const reloj = async () => {
    const r = await trading('/v2/clock');
    return { abierto: Boolean(r?.is_open), proximaApertura: r?.next_open || null, proximoCierre: r?.next_close || null, marcaTiempo: r?.timestamp || null };
  };

  const contratos = async ({ subyacente, vencimientoDesde, vencimientoHasta, tipo, strikeMin, strikeMax, estado = 'active' } = {}) => {
    const s = exigirSimbolo(subyacente);
    if (tipo != null && !['call', 'put'].includes(tipo)) throw validacion('tipo debe ser call o put.');
    return paginar(
      token => trading('/v2/options/contracts', {
        query: {
          underlying_symbols: s,
          expiration_date_gte: fechaIso(vencimientoDesde),
          expiration_date_lte: fechaIso(vencimientoHasta),
          type: tipo, strike_price_gte: strikeMin, strike_price_lte: strikeMax,
          status: estado, limit: 1000, page_token: token,
        },
      }),
      cuerpo => (cuerpo.option_contracts || []).map(normalizarContrato),
    );
  };

  // Acepta un subyacente (cadena completa) o una lista de símbolos OCC.
  const snapshotsOpciones = async (subyacenteOSimbolos, { tipo, vencimiento, vencimientoDesde, vencimientoHasta, strikeMin, strikeMax, limite = 1000, paginas } = {}) => {
    const extraer = cuerpo => Object.entries(cuerpo.snapshots || {}).map(([sim, snap]) => normalizarSnapshotOpcion(sim, snap));
    if (Array.isArray(subyacenteOSimbolos)) {
      const simbolos = subyacenteOSimbolos.map(exigirSimbolo);
      if (!simbolos.length) return [];
      const resultado = [];
      for (let i = 0; i < simbolos.length; i += 100) {
        const lote = simbolos.slice(i, i + 100);
        resultado.push(...await paginar(
          token => datos('/v1beta1/options/snapshots', { symbols: lote, feed: opcionesFeed, limit: 1000, page_token: token }),
          extraer,
        ));
      }
      return resultado;
    }
    const s = exigirSimbolo(subyacenteOSimbolos);
    return paginar(
      token => datos(`/v1beta1/options/snapshots/${encodeURIComponent(s)}`, {
        feed: opcionesFeed, type: tipo,
        expiration_date: fechaIso(vencimiento),
        expiration_date_gte: fechaIso(vencimientoDesde),
        expiration_date_lte: fechaIso(vencimientoHasta),
        strike_price_gte: strikeMin, strike_price_lte: strikeMax,
        limit: Math.max(1, Math.min(Number(limite) || 1000, 1000)), page_token: token,
      }),
      extraer, Infinity, paginas || maxPaginas,
    );
  };

  const noticias = async ({ simbolos, desde, hasta, limite = 50 } = {}) => {
    const lista = simbolos == null ? [] : (Array.isArray(simbolos) ? simbolos : [simbolos]).map(exigirSimbolo);
    const tope = Math.max(1, Math.min(Number(limite) || 50, 1000));
    return paginar(
      token => datos('/v1beta1/news', {
        symbols: lista, start: desde, end: hasta, limit: Math.min(tope, 50), sort: 'desc', page_token: token,
      }),
      cuerpo => (cuerpo.news || []).map(normalizarNoticia),
      tope,
    );
  };

  // Dividendos en efectivo y divisiones de acciones. Alpaca publica los dividendos cuando la empresa los anuncia.
  const accionesCorporativas = async (simbolo, { desde, hasta } = {}) => {
    const s = exigirSimbolo(simbolo);
    const dividendos = [], divisiones = [];
    await paginar(token => datos('/v1/corporate-actions', { symbols: s, types: 'cash_dividend,forward_split,reverse_split', start: fechaIso(desde), end: fechaIso(hasta), limit: 1000, page_token: token }), cuerpo => {
      const a = cuerpo.corporate_actions || {};
      for (const d of a.cash_dividends || []) if (d.ex_date && num(d.rate) > 0) dividendos.push({ exFecha: d.ex_date, pagoFecha: d.payable_date || null, monto: num(d.rate), especial: Boolean(d.special) });
      for (const d of [...(a.forward_splits || []), ...(a.reverse_splits || [])]) if (d.ex_date) divisiones.push({ exFecha: d.ex_date, de: num(d.old_rate), a: num(d.new_rate) });
      return [];
    });
    const orden = (a, b) => a.exFecha.localeCompare(b.exFecha);
    return { dividendos: dividendos.sort(orden), divisiones: divisiones.sort(orden) };
  };

  // Velas históricas de contratos (símbolos OCC): { OCC: [vela] }, solo los que se negociaron.
  const velasOpciones = async (simbolos, { intervalo = '1Day', desde, hasta } = {}) => {
    const lista = [...new Set((Array.isArray(simbolos) ? simbolos : [simbolos]).map(exigirSimbolo))], salida = {};
    for (let i = 0; i < lista.length; i += 100) {
      const pares = await paginar(
        token => datos('/v1beta1/options/bars', { symbols: lista.slice(i, i + 100), timeframe: intervalo, start: desde, end: hasta, limit: 10000, sort: 'asc', page_token: token }),
        cuerpo => Object.entries(cuerpo.bars || {}).flatMap(([s, barras]) => (barras || []).map(b => [s, normalizarVela(b)])),
      );
      for (const [s, vela] of pares) (salida[s] ||= []).push(vela);
    }
    return salida;
  };

  // --- Trading (solo paper) ---
  const cuenta = async () => {
    const c = await trading('/v2/account');
    return {
      cuentaExternaId: c.id,
      numero: c.account_number,
      estado: c.status,
      moneda: c.currency,
      efectivo: num(c.cash),
      poderCompra: num(c.buying_power),
      patrimonio: num(c.equity),
      nivelOpciones: num(c.options_trading_level),
      entorno: 'paper',
    };
  };

  const enviarOrden = async orden => {
    const cuerpo = construirCuerpoOrden(orden);
    return normalizarOrden(await trading('/v2/orders', { method: 'POST', body: cuerpo }));
  };

  const exigirId = idOrden => {
    if (typeof idOrden !== 'string' || !/^[A-Za-z0-9-]{1,128}$/.test(idOrden)) throw validacion('Identificador de orden inválido.');
    return encodeURIComponent(idOrden);
  };

  const consultarOrden = async idOrden => normalizarOrden(await trading(`/v2/orders/${exigirId(idOrden)}`, { query: { nested: true } }));

  // Recupera una orden cuyo envío quedó sin respuesta (NO_ENCONTRADO si nunca llegó).
  const consultarPorClientOrderId = async clave => {
    if (typeof clave !== 'string' || !clave.trim() || clave.length > 128) throw validacion('clientOrderId requerido (máximo 128 caracteres).');
    return normalizarOrden(await trading('/v2/orders:by_client_order_id', { query: { client_order_id: clave } }));
  };

  // Órdenes vivas en el broker, se hayan enviado desde aquí o no. Las de una pata no traen `legs`.
  const ordenesAbiertas = async () => {
    const l = await trading('/v2/orders', { query: { status: 'open', nested: true, limit: 200 } });
    if (!Array.isArray(l)) throw new IntegrationError({ proveedor: PROVEEDOR, codigo: 'PROVEEDOR', mensaje: 'Alpaca devolvió las órdenes abiertas en un formato no reconocido.' });
    return l.map(o => { const n = normalizarOrden(o); return n.componentes.length ? n : { ...n, componentes: [{ simbolo: o.symbol, accion: o.side, intencion: o.position_intent ?? null }] }; });
  };

  // DELETE responde 204 sin cuerpo; luego se consulta el estado vigente.
  const cancelarOrden = async idOrden => {
    await trading(`/v2/orders/${exigirId(idOrden)}`, { method: 'DELETE' });
    return consultarOrden(idOrden);
  };

  // Valor de la cuenta por día. Los días anteriores a que la cuenta existiera llegan en 0: se omiten.
  const historialCartera = async ({ periodo = '1M' } = {}) => {
    if (!['1W', '1M', '3M', '1A'].includes(periodo)) throw validacion('periodo debe ser 1W, 1M, 3M o 1A.');
    const r = await trading('/v2/account/portfolio/history', { query: { period: periodo, timeframe: '1D' } });
    if (!Array.isArray(r?.timestamp) || !Array.isArray(r?.equity)) throw new IntegrationError({ proveedor: PROVEEDOR, codigo: 'PROVEEDOR', mensaje: 'Alpaca devolvió el historial de la cartera en un formato no reconocido.' });
    return r.timestamp.map((t, i) => ({ fecha: new Date(t * 1000).toISOString(), valor: num(r.equity[i]) })).filter(p => p.valor > 0);
  };

  const posiciones = async () => {
    const r = await trading('/v2/positions');
    const lista = Array.isArray(r) ? r : r?.positions;
    // Nunca tratar una respuesta irreconocible como "sin posiciones": cerraría las guardadas.
    if (!Array.isArray(lista)) throw new IntegrationError({ proveedor: PROVEEDOR, codigo: 'PROVEEDOR', mensaje: 'Alpaca devolvió posiciones en un formato no reconocido.' });
    return lista.map(normalizarPosicion);
  };

  // Avisos en vivo: la conexión se abre solo mientras alguien sigue una orden.
  const flujo = createFlujoOrdenes({ keyId: id, secretKey: secreto, normalizar: normalizarOrden, ...(WebSocket !== undefined ? { WebSocket } : {}) });

  return {
    proveedor: PROVEEDOR,
    circuito: http.circuito,
    entorno: 'paper',
    feed,
    opcionesFeed,
    configurado,
    buscarActivo, listarActivos, velas, velasLote, cotizacionesLote, reloj, cotizacion, contratos, snapshotsOpciones, noticias, accionesCorporativas, velasOpciones,
    cuenta, enviarOrden, consultarOrden, consultarPorClientOrderId, cancelarOrden, ordenesAbiertas, posiciones, historialCartera,
    suscribirOrdenes: configurado ? flujo.suscribir : undefined, avisosActivos: flujo.activo, cerrarAvisos: flujo.cerrar,
  };
};
