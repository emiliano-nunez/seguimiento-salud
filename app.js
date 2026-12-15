/* Plan Salud: muestra el plan semanal y guarda el seguimiento en este navegador.
   Los datos del plan están en /datos (alimentos, recetas, semana). Este archivo no hace falta tocarlo
   para cambiar recetas, comidas o días. */

const DIAS = ["domingo", "lunes", "martes", "miercoles", "jueves", "viernes", "sabado"];
const CAB = ["L", "M", "M", "J", "V", "S", "D"];
const CORTO = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
const CLAVE = "plan-salud-v1";

let A = {}, R = {}, S = {}, AV = null;
let reg = { pesos: {}, hechos: {}, tipo: {}, pasos: {}, eleccion: {}, agua: {}, libre: {}, medidas: {} };
const hoy = soloFecha(new Date());
let sel = hoy;
let mes = new Date(hoy.getFullYear(), hoy.getMonth(), 1);

/* ---------- utilidades ---------- */
function soloFecha(d) { return new Date(d.getFullYear(), d.getMonth(), d.getDate()); }
function iso(d) {
  const m = String(d.getMonth() + 1).padStart(2, "0"), dd = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${dd}`;
}
function deIso(s) { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); }
function sumarDias(d, n) { const x = new Date(d); x.setDate(x.getDate() + n); return x; }
function lunesDe(d) { const x = soloFecha(d); const w = (x.getDay() + 6) % 7; return sumarDias(x, -w); }
function mismaFecha(a, b) { return iso(a) === iso(b); }
const n0 = (x) => Math.round(x).toLocaleString("es-AR");
const n1 = (x) => (Math.round(x * 10) / 10).toLocaleString("es-AR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const may = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

function cargarRegistro() {
  try { const r = JSON.parse(localStorage.getItem(CLAVE) || "null"); if (r) reg = { pesos: {}, hechos: {}, tipo: {}, pasos: {}, eleccion: {}, agua: {}, libre: {}, medidas: {}, ...r }; } catch (e) {}
}
function guardarLocal() { try { localStorage.setItem(CLAVE, JSON.stringify(reg)); } catch (e) {} }
function guardarRegistro() { guardarLocal(); Sync.marcar(); renderNota(); }

/* ---------- cálculo ---------- */
function gramos(ing) {
  const a = A[ing.alimento];
  if (!a) return 0;
  if (ing.g != null) return ing.g;
  if (ing.u != null) return ing.u * (a.unidad || 100);
  return 0;
}
function macrosReceta(id) {
  const r = R[id];
  const t = { kcal: 0, p: 0, c: 0, g: 0, f: 0 };
  if (!r) return t;
  for (const ing of r.ingredientes) {
    const a = A[ing.alimento]; if (!a) continue;
    const k = gramos(ing) / 100;
    t.kcal += a.kcal * k; t.p += a.p * k; t.c += a.c * k; t.g += a.g * k; t.f += (a.f || 0) * k;
  }
  return t;
}
function planDe(fecha) {
  const d = S.dias[DIAS[fecha.getDay()]];
  const forzado = reg.tipo[iso(fecha)] || null;
  if (forzado && d.alternativa && d.alternativa.tipo === forzado) {
    return { tipo: d.alternativa.tipo, menu: d.alternativa.menu, nota: d.alternativa.nota || d.nota, video: d.alternativa.video || d.video, alt: d };
  }
  return { tipo: d.tipo, menu: d.menu, nota: d.nota, video: d.video, alt: d.alternativa ? d.alternativa : null };
}
function opcionesDe(base) { return [base, ...((R[base] && R[base].alternativas) || [])].filter((id) => R[id]); }
function recetaDe(fecha, slot) {
  const base = planDe(fecha).menu[slot];
  const e = ((reg.eleccion || {})[iso(fecha)] || {})[slot];
  return e && opcionesDe(base).includes(e) ? e : base;
}
function libreDe(fecha, slot) { const l = ((reg.libre || {})[iso(fecha)] || {})[slot]; return l && l.texto ? l : null; }
function totalesDia(fecha) {
  const p = planDe(fecha);
  const t = { kcal: 0, p: 0, c: 0, g: 0, f: 0 };
  for (const id of [...S.comidas.map((c) => c.id), "extra"]) {
    const l = libreDe(fecha, id);
    if (l) { t.kcal += +l.kcal || 0; t.p += +l.p || 0; }
  }
  return t;
}
function hechosDe(fecha) { return reg.hechos[iso(fecha)] || {}; }
function cantHechos(fecha) { return Object.values(hechosDe(fecha)).filter(Boolean).length; }

/* ---------- render ---------- */
function render() { renderNota(); renderProgreso(); renderCalendario(); renderSemana(); renderDia(); renderGrafico(); renderMedidas(); renderPasos(); renderKcal(); }

function pesosOrdenados() {
  return Object.entries(reg.pesos).filter(([, v]) => v > 0).sort(([a], [b]) => (a < b ? -1 : 1));
}

function renderProgreso() {
  const o = S.objetivo;
  const pesos = pesosOrdenados();
  const ult = pesos.length ? pesos[pesos.length - 1][1] : o.pesoInicial;
  const desde = iso(sumarDias(hoy, -6));
  const ult7 = pesos.filter(([f]) => f >= desde && f <= iso(hoy)).map(([, v]) => v);
  const prom = ult7.length ? ult7.reduce((a, b) => a + b, 0) / ult7.length : null;
  const ref = prom ?? ult;
  const falta = Math.max(0, ref - o.pesoObjetivo);
  const dias = Math.max(0, Math.round((deIso(o.fechaObjetivo) - hoy) / 864e5));
  const ritmo = dias > 0 ? falta / (dias / 7) : 0;
  const hecho = Math.min(100, Math.max(0, ((o.pesoInicial - ref) / (o.pesoInicial - o.pesoObjetivo)) * 100));
  document.getElementById("progreso").innerHTML = `
    <div class="progreso">
      <div class="stat"><b>${prom != null ? n1(prom) : n1(ult)}</b><span>${prom != null ? "Promedio 7 días" : "Último peso"} (kg)</span></div>
      <div class="stat"><b>${n1(falta)}</b><span>Faltan (kg)</span></div>
      <div class="stat"><b>${dias}</b><span>Días a la meta</span></div>
    </div>
    <div class="barra" role="progressbar" aria-valuenow="${Math.round(hecho)}" aria-valuemin="0" aria-valuemax="100"><i style="width:${hecho}%"></i></div>
    <div class="barra-txt"><span>${n1(o.pesoInicial)} kg</span><span>Ritmo necesario: ${n1(ritmo)} kg/sem</span><span>${n1(o.pesoObjetivo)} kg</span></div>`;
}

function marcasHtml(fecha) {
  const p = planDe(fecha), h = hechosDe(fecha);
  const barras = S.comidas.map((c) => `<i class="${h[c.id] ? "si" : ""}"></i>`).join("");
  return `<span class="punto ${p.tipo}" title="${p.tipo}"></span><span class="cumpl">${barras}</span>`;
}

function renderCalendario() {
  document.getElementById("mes-titulo").textContent = may(mes.toLocaleDateString("es-AR", { month: "long" })) + " " + mes.getFullYear();
  let html = CAB.map((c) => `<div class="cab">${c}</div>`).join("");
  let d = lunesDe(mes);
  const fin = new Date(mes.getFullYear(), mes.getMonth() + 1, 0);
  while (d <= fin || (d.getDay() !== 1)) {
    const cls = ["cel"];
    if (d.getMonth() !== mes.getMonth()) cls.push("fuera");
    if (mismaFecha(d, hoy)) cls.push("hoy");
    if (mismaFecha(d, sel)) cls.push("sel");
    const p = planDe(d);
    html += `<button class="${cls.join(" ")}" data-f="${iso(d)}" aria-label="${d.toLocaleDateString("es-AR", { weekday: "long", day: "numeric", month: "long" })}, ${p.tipo}, ${cantHechos(d)} de ${S.comidas.length} comidas">
      <span class="n">${d.getDate()}</span><span class="marcas">${marcasHtml(d)}</span></button>`;
    d = sumarDias(d, 1);
  }
  const el = document.getElementById("calendario");
  el.innerHTML = html;
  el.querySelectorAll(".cel").forEach((b) => b.addEventListener("click", () => elegir(deIso(b.dataset.f))));
}

function renderSemana() {
  const l = lunesDe(sel);
  let html = "";
  for (let i = 0; i < 7; i++) {
    const d = sumarDias(l, i), p = planDe(d), t = totalesDia(d);
    html += `<button class="sd ${mismaFecha(d, sel) ? "sel" : ""}" data-f="${iso(d)}">
      <span class="d">${CORTO[d.getDay()]}</span><span class="n">${d.getDate()}</span>
      <span class="t ${p.tipo}">${p.tipo === "entreno" ? "Entreno" : "Desc."}</span>
      <span class="k">${t.kcal ? n0(t.kcal) : "–"}</span>
      <span class="k">${reg.pasos[iso(d)] != null ? (reg.pasos[iso(d)] / 1000).toLocaleString("es-AR", { maximumFractionDigits: 1 }) + "k 👣" : "&nbsp;"}</span>
      <span class="cumpl">${S.comidas.map((c) => `<i class="${hechosDe(d)[c.id] ? "si" : ""}"></i>`).join("")}</span></button>`;
  }
  const el = document.getElementById("semana");
  el.innerHTML = html;
  el.querySelectorAll(".sd").forEach((b) => b.addEventListener("click", () => elegir(deIso(b.dataset.f))));
}

function fmtCantidad(ing) {
  const a = A[ing.alimento] || {};
  if (ing.u != null) {
    const g = gramos(ing);
    return `${ing.u} u <span class="sutil">(${n0(g)} g)</span>`;
  }
  return `${n0(ing.g)} ${a.ml ? "ml" : "g"}`;
}

function detalleReceta(r, id) {
  const m = macrosReceta(id);
  return `<div class="detalle"><table>${r.ingredientes.map((ing) => {
    const a = A[ing.alimento];
    return `<tr><td>${a ? esc(a.nombre) : esc(ing.alimento)}</td><td class="r">${fmtCantidad(ing)}</td></tr>`;
  }).join("")}</table><p class="sutil" style="margin:0 0 6px">Total ~${n0(m.kcal)} kcal · ~${n0(m.p)} g prot</p><p>${esc(r.preparacion || "")}</p>${linkVideo(r)}</div>`;
}
function linkVideo(r) {
  const url = r.video || `https://www.youtube.com/results?search_query=${encodeURIComponent(r.nombre + " receta")}`;
  const txt = r.video ? "Ver cómo se prepara" : "Buscar en YouTube";
  return `<a class="yt" href="${esc(url)}" target="_blank" rel="noopener"><span aria-hidden="true">▶</span> ${txt}</a>
    <p class="sutil yt-nota">El video muestra la preparación y cómo queda. Las cantidades son las de la tabla.</p>`;
}

function metaAgua(tipo) { const a = (S.objetivo && S.objetivo.agua) || {}; return a[tipo] || 3000; }
const litros = (ml) => (ml / 1000).toLocaleString("es-AR", { minimumFractionDigits: 1, maximumFractionDigits: 2 });
function metaPasos() { return (S.objetivo && S.objetivo.pasos) || 10000; }

function formLibre(c, lb) {
  return `<form class="libre-form" data-c="${c.id}" hidden>
    <input name="texto" placeholder="Qué comiste (ej: 2 hamburguesas de pollo)" value="${lb ? esc(lb.texto) : ""}" required>
    <div class="fila"><label>kcal <input name="kcal" inputmode="numeric" value="${lb ? lb.kcal : ""}" placeholder="aprox"></label>
    <label>prot g <input name="p" inputmode="numeric" value="${lb ? lb.p : ""}" placeholder="aprox"></label>
    <button class="btn" type="submit">Guardar</button></div>
    <p class="sutil">¿No sabés las calorías? Preguntale a Claude con el botón 💬 y cargalas después.</p>
  </form>`;
}

function renderDia() {
  const f = iso(sel), p = planDe(sel), t = totalesDia(sel), h = hechosDe(sel);
  const meta = S.objetivo.metas[p.tipo] || {};
  const titulo = may(sel.toLocaleDateString("es-AR", { weekday: "long", day: "numeric", month: "long" }));
  const otro = p.alt ? p.alt.tipo : null;
  let html = `
    <div class="dia-cab">
      <div><h2>${titulo}</h2>${otro ? `<button class="toggle" id="cambiar-tipo">Cambiar a ${otro}</button>` : ""}</div>
      <span class="badge ${p.tipo}">${p.tipo === "entreno" ? "Entreno" : "Descanso"}</span>
    </div>
    ${p.nota ? `<div class="nota">${esc(p.nota)}${p.video ? ` <a class="yt-mini" href="${esc(p.video)}" target="_blank" rel="noopener">▶ Cómo hacer ricota</a>` : ""}</div>` : ""}
    <div class="totales">
      <div class="tot"><b>${n0(t.kcal)}</b><span>kcal comidas${meta.kcal ? ` / ${n0(meta.kcal)}` : ""}</span></div>
      <div class="tot"><b>${n0(t.p)}</b><span>prot${meta.p ? ` / ${meta.p}` : " g"}</span></div>
    </div>
    <div class="peso-dia">
      <label for="peso">Peso en ayunas</label>
      <input id="peso" type="number" inputmode="decimal" step="0.1" min="30" max="250" placeholder="kg" value="${reg.pesos[f] ?? ""}">
      <span class="ok" id="peso-ok"></span>
    </div>
    <div class="peso-dia">
      <label for="pasos">Pasos</label>
      <input id="pasos" type="number" inputmode="numeric" step="1" min="0" max="100000" placeholder="0" value="${reg.pasos[f] ?? ""}">
      <span class="sutil" style="margin:0">meta ${n0(metaPasos())}</span>
    </div>
    <div class="barra pasos-barra" aria-hidden="true"><i style="width:${Math.min(100, ((reg.pasos[f] || 0) / metaPasos()) * 100)}%"></i></div>
    <div class="agua">
      <div class="agua-cab"><span>💧 Agua</span><b>${litros(reg.agua[f] || 0)} / ${litros(metaAgua(p.tipo))} L</b></div>
      <div class="barra agua-barra" aria-hidden="true"><i style="width:${Math.min(100, ((reg.agua[f] || 0) / metaAgua(p.tipo)) * 100)}%"></i></div>
      <div class="fila agua-btns">
        <button class="btn agua-btn" data-ml="-250" aria-label="Restar un vaso">−</button>
        <button class="btn agua-btn" data-ml="250">+ Vaso <span class="sutil">250</span></button>
        <button class="btn agua-btn" data-ml="500">+ Botella <span class="sutil">500</span></button>
      </div>
    </div>`;
  const slots = [...S.comidas, { id: "extra", nombre: "Extras", extra: true }];
  for (const c of slots) {
    const lb = libreDe(sel, c.id), idea = c.extra ? null : R[recetaDe(sel, c.id)];
    const base = c.extra ? null : (planDe(sel).menu || {})[c.id];
    const otras = base ? opcionesDe(base).filter((id) => R[id] !== idea) : [];
    const ideaHtml = idea ? `<details><summary>Idea del plan: ${esc(idea.nombre)}</summary>
          ${detalleReceta(idea, recetaDe(sel, c.id))}
          ${otras.map((id) => `<details class="otra"><summary>Otra opción: ${esc(R[id].nombre)}</summary>${detalleReceta(R[id], id)}</details>`).join("")}
        </details>` : "";
    if (lb) {
      html += `
      <div class="comida hecha">
        <div class="comida-cab">
          <span class="check" aria-hidden="true">✓</span>
          <div class="comida-info">
            <div class="slot">${esc(c.nombre)}</div>
            <div class="nom">${esc(lb.texto)}</div>
            <div class="mac">~${n0(+lb.kcal || 0)} kcal · ~${n0(+lb.p || 0)} g prot</div>
          </div>
        </div>
        <div class="opciones"><button class="op libre-editar" data-c="${c.id}">✎ Editar</button><button class="op libre-quitar" data-c="${c.id}">Borrar</button></div>
        ${formLibre(c, lb)}
        ${ideaHtml}
      </div>`;
    } else if (c.extra) {
      html += `
      <div class="comida extra">
        <div class="opciones extra-cab"><button class="op libre-editar" data-c="extra">+ Extras (fruta, snack, algo suelto)</button></div>
        ${formLibre(c, null)}
      </div>`;
    } else {
      html += `
      <div class="comida vacia">
        <div class="comida-cab">
          <span class="check" aria-hidden="true"></span>
          <div class="comida-info">
            <div class="slot">${esc(c.nombre)}</div>
            <div class="nom sutil-nom">Sin cargar</div>
          </div>
          <button class="op libre-editar" data-c="${c.id}">+ Cargar</button>
        </div>
        ${formLibre(c, null)}
        ${ideaHtml}
      </div>`;
    }
  }
  const el = document.getElementById("dia");
  el.innerHTML = html;

  el.querySelectorAll(".libre-editar").forEach((b) => b.addEventListener("click", () => {
    const fm = el.querySelector(`.libre-form[data-c="${b.dataset.c}"]`); fm.hidden = !fm.hidden;
    if (!fm.hidden) fm.querySelector("input").focus();
  }));
  el.querySelectorAll(".libre-quitar").forEach((b) => b.addEventListener("click", () => {
    (reg.libre[f] = reg.libre[f] || {})[b.dataset.c] = null;
    (reg.hechos[f] = reg.hechos[f] || {})[b.dataset.c] = false;
    guardarRegistro(); renderCalendario(); renderSemana(); renderDia();
  }));
  el.querySelectorAll(".libre-form").forEach((fm) => fm.addEventListener("submit", (ev) => {
    ev.preventDefault();
    const d = new FormData(fm), texto = String(d.get("texto") || "").trim();
    if (!texto) return;
    const num = (x) => { const v = parseFloat(String(x || "").replace(",", ".")); return v >= 0 ? Math.round(v) : 0; };
    (reg.libre[f] = reg.libre[f] || {})[fm.dataset.c] = { texto, kcal: num(d.get("kcal")), p: num(d.get("p")) };
    if (fm.dataset.c !== "extra") (reg.hechos[f] = reg.hechos[f] || {})[fm.dataset.c] = true;
    guardarRegistro(); renderCalendario(); renderSemana(); renderDia();
  }));
  const tb = document.getElementById("cambiar-tipo");
  if (tb) tb.addEventListener("click", () => {
    const base = S.dias[DIAS[sel.getDay()]];
    reg.tipo[f] = reg.tipo[f] ? null : base.alternativa.tipo;
    guardarRegistro(); render();
  });
  el.querySelectorAll(".agua-btn").forEach((b) => b.addEventListener("click", () => {
    reg.agua[f] = Math.max(0, (reg.agua[f] || 0) + Number(b.dataset.ml));
    guardarRegistro(); renderDia();
  }));
  const ip = document.getElementById("pasos");
  ip.addEventListener("change", () => {
    const v = parseInt(String(ip.value).replace(/\D/g, ""), 10);
    reg.pasos[f] = v >= 0 ? v : null;
    guardarRegistro(); renderDia(); renderSemana(); renderPasos(); renderKcal();
  });
  const inp = document.getElementById("peso");
  inp.addEventListener("change", () => {
    const v = parseFloat(String(inp.value).replace(",", "."));
    reg.pesos[f] = v > 0 ? Math.round(v * 10) / 10 : null;
    guardarRegistro(); renderProgreso(); renderGrafico();
    document.getElementById("peso-ok").textContent = v > 0 ? "Guardado" : "";
  });
}

/* ---------- gráfico de peso con zoom y desplazamiento ---------- */
const DIA = 864e5;
let vistaPeso = null; // { x0, x1 } en ms
let marcaPeso = null; // tiempo del punto marcado (tooltip)

function limitesPeso() {
  const o = S.objetivo;
  return { min: deIso(o.inicio).getTime() - 7 * DIA, max: deIso(o.fechaObjetivo).getTime() + 7 * DIA };
}
function rangoPeso(dias) {
  const L = limitesPeso();
  if (!dias) return { x0: L.min + 6 * DIA, x1: L.max - 6 * DIA };
  const fin = hoy.getTime() + Math.max(2, dias * 0.08) * DIA;
  return ajustarVista({ x0: fin - dias * DIA, x1: fin });
}
function ajustarVista(v) {
  const L = limitesPeso(), total = L.max - L.min;
  let span = Math.min(Math.max(v.x1 - v.x0, 5 * DIA), total);
  let x0 = v.x0, x1 = v.x0 + span;
  if (x0 < L.min) { x0 = L.min; x1 = x0 + span; }
  if (x1 > L.max) { x1 = L.max; x0 = x1 - span; }
  return { x0, x1 };
}
function datosPeso() {
  const pts = pesosOrdenados().map(([f, v]) => ({ t: deIso(f).getTime(), v }));
  for (const p of pts) {
    const vent = pts.filter((q) => q.t <= p.t && q.t > p.t - 7 * DIA);
    p.prom = vent.reduce((a, q) => a + q.v, 0) / vent.length;
  }
  return pts;
}
function metaEn(t) {
  const o = S.objetivo, t0 = deIso(o.inicio).getTime(), t1 = deIso(o.fechaObjetivo).getTime();
  return o.pesoInicial + (o.pesoObjetivo - o.pesoInicial) * ((t - t0) / (t1 - t0));
}

function renderGrafico() {
  const cont = document.getElementById("grafico");
  if (!cont.dataset.listo) {
    cont.dataset.listo = "1";
    cont.innerHTML = `
      <div class="g-barra" role="group" aria-label="Rango del gráfico">
        <button class="chip g-r" data-d="14">2 sem</button><button class="chip g-r" data-d="30">1 mes</button><button class="chip g-r" data-d="90">3 meses</button><button class="chip g-r" data-d="0">Todo</button>
      </div>
      <div class="g-lienzo" id="g-lienzo"><div class="g-tip" id="g-tip" hidden></div></div>
      <div class="ref"><span><i class="pt-ref"></i>Peso del día</span><span><i></i>Promedio 7 días</span><span><i class="m"></i>Ritmo a la meta</span></div>
      <p class="sutil g-ayuda">Pellizcá o usá la rueda para hacer zoom, arrastrá para moverte y tocá un punto para ver el detalle.</p>
      <div class="g-stats" id="g-stats"></div>`;
    cont.querySelectorAll(".g-r").forEach((b) => b.addEventListener("click", () => {
      vistaPeso = rangoPeso(+b.dataset.d); marcaPeso = null; dibujarPeso();
      cont.querySelectorAll(".g-r").forEach((x) => x.classList.toggle("sel", x === b));
    }));
    gestosPeso(document.getElementById("g-lienzo"));
    window.addEventListener("resize", () => dibujarPeso());
  }
  if (!vistaPeso) {
    vistaPeso = rangoPeso(30);
    cont.querySelector('.g-r[data-d="30"]').classList.add("sel");
  }
  dibujarPeso();
}

function geomPeso() {
  const el = document.getElementById("g-lienzo");
  const W = Math.max(280, el.clientWidth || 340), H = 240;
  return { el, W, H, ml: 34, mr: 10, mt: 12, mb: 26 };
}

function dibujarPeso() {
  const G = geomPeso(); if (!G.el) return;
  const { W, H, ml, mr, mt, mb } = G, pw = W - ml - mr, ph = H - mt - mb;
  const o = S.objetivo, { x0, x1 } = vistaPeso;
  const pts = datosPeso();
  const vis = pts.filter((p) => p.t >= x0 - DIA && p.t <= x1 + DIA);
  const ys = vis.flatMap((p) => [p.v, p.prom]).concat([metaEn(x0), metaEn(x1)].filter((v) => v >= o.pesoObjetivo - 0.5 && v <= o.pesoInicial + 2));
  if (!ys.length) ys.push(o.pesoInicial, o.pesoObjetivo);
  let yMin = Math.min(...ys), yMax = Math.max(...ys);
  const pad = Math.max(0.4, (yMax - yMin) * 0.12); yMin -= pad; yMax += pad;
  const rangoY = yMax - yMin, paso = rangoY > 12 ? 2 : rangoY > 5 ? 1 : 0.5;
  const X = (t) => ml + ((t - x0) / (x1 - x0)) * pw;
  const Y = (v) => mt + ((yMax - v) / (yMax - yMin)) * ph;
  let g = `<defs><clipPath id="g-clip"><rect x="${ml}" y="${mt - 2}" width="${pw}" height="${ph + 4}"/></clipPath></defs>`;
  for (let v = Math.ceil(yMin / paso) * paso; v <= yMax; v += paso) {
    g += `<line class="grid" x1="${ml}" x2="${W - mr}" y1="${Y(v)}" y2="${Y(v)}"/><text class="eje" x="${ml - 5}" y="${Y(v) + 3}" text-anchor="end">${(Math.round(v * 10) / 10).toLocaleString("es-AR")}</text>`;
  }
  // eje X adaptativo
  const dias = (x1 - x0) / DIA;
  let d = new Date(x0); d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1);
  const etiquetas = [];
  if (dias <= 21) {
    const salto = dias <= 10 ? 1 : 2;
    for (; d.getTime() <= x1; d = sumarDias(d, 1)) if (Math.round((d - deIso(o.inicio)) / DIA) % salto === 0) etiquetas.push([d.getTime(), `${d.getDate()}/${d.getMonth() + 1}`]);
  } else if (dias <= 100) {
    for (; d.getTime() <= x1; d = sumarDias(d, 1)) if (d.getDay() === 1) etiquetas.push([d.getTime(), d.toLocaleDateString("es-AR", { day: "numeric", month: "short" })]);
  } else {
    for (d = new Date(d.getFullYear(), d.getMonth() + 1, 1); d.getTime() <= x1; d = new Date(d.getFullYear(), d.getMonth() + 1, 1)) etiquetas.push([d.getTime(), d.toLocaleDateString("es-AR", { month: "short" })]);
  }
  for (const [t, txt] of etiquetas.filter(([t]) => X(t) > ml + 10 && X(t) < W - mr - 14)) {
    g += `<line class="grid suave" x1="${X(t)}" x2="${X(t)}" y1="${mt}" y2="${H - mb}"/><text class="eje" x="${X(t)}" y="${H - 8}" text-anchor="middle">${txt}</text>`;
  }
  let c = "";
  // hoy
  if (hoy.getTime() >= x0 && hoy.getTime() <= x1) c += `<line class="hoy-l" x1="${X(hoy.getTime())}" x2="${X(hoy.getTime())}" y1="${mt}" y2="${H - mb}"/><text class="eje hoy-t" x="${X(hoy.getTime()) + 3}" y="${mt + 9}">hoy</text>`;
  // meta y ritmo
  const ta = deIso(o.inicio).getTime(), tb = deIso(o.fechaObjetivo).getTime();
  c += `<path class="meta" d="M${X(ta)},${Y(o.pesoInicial)} L${X(tb)},${Y(o.pesoObjetivo)}"/>`;
  if (o.pesoObjetivo >= yMin && o.pesoObjetivo <= yMax) c += `<line class="meta fina" x1="${ml}" x2="${W - mr}" y1="${Y(o.pesoObjetivo)}" y2="${Y(o.pesoObjetivo)}"/><text class="eje" x="${W - mr - 2}" y="${Y(o.pesoObjetivo) - 4}" text-anchor="end">meta ${n1(o.pesoObjetivo)}</text>`;
  // promedio 7 días
  if (vis.length > 1) c += `<path class="serie" d="${vis.map((p, i) => `${i ? "L" : "M"}${X(p.t).toFixed(1)},${Y(p.prom).toFixed(1)}`).join(" ")}"/>`;
  // pesos del día
  c += vis.map((p) => `<circle class="pt-dia" cx="${X(p.t).toFixed(1)}" cy="${Y(p.v).toFixed(1)}" r="${dias > 60 ? 3 : 4.5}"/>`).join("");
  // marca
  const m = marcaPeso != null ? pts.find((p) => p.t === marcaPeso) : null;
  if (m && m.t >= x0 && m.t <= x1) {
    c += `<line class="cruz" x1="${X(m.t)}" x2="${X(m.t)}" y1="${mt}" y2="${H - mb}"/><circle class="pt-sel" cx="${X(m.t)}" cy="${Y(m.v)}" r="6"/><circle class="pt-prom" cx="${X(m.t)}" cy="${Y(m.prom)}" r="4"/>`;
  }
  g += `<g clip-path="url(#g-clip)">${c}</g>`;
  let svg = G.el.querySelector("svg");
  if (!svg) { svg = document.createElementNS("http://www.w3.org/2000/svg", "svg"); G.el.prepend(svg); }
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`); svg.setAttribute("width", W); svg.setAttribute("height", H);
  svg.setAttribute("role", "img"); svg.setAttribute("aria-label", "Evolución del peso");
  svg.innerHTML = g;
  // tooltip
  const tip = document.getElementById("g-tip");
  if (m && m.t >= x0 && m.t <= x1) {
    tip.innerHTML = `<b>${new Date(m.t).toLocaleDateString("es-AR", { weekday: "short", day: "numeric", month: "short" })}</b><br>${n1(m.v)} kg · prom. 7 d ${n1(m.prom)}<br><span>Ritmo meta: ${n1(metaEn(m.t))}</span>`;
    tip.hidden = false;
    const x = X(m.t);
    tip.style.left = Math.min(Math.max(x, 70), W - 70) + "px";
    const yTop = Y(Math.max(m.v, m.prom));
    tip.classList.toggle("abajo", yTop < 72);
    tip.style.top = (yTop < 72 ? Y(Math.min(m.v, m.prom)) + 10 : yTop - 8) + "px";
  } else tip.hidden = true;
  // estadísticas del tramo visible
  const st = document.getElementById("g-stats");
  const dentro = pts.filter((p) => p.t >= x0 && p.t <= x1);
  if (!pts.length) { st.innerHTML = `<p class="vacio">Cargá tu peso en ayunas para ver la evolución.</p>`; return; }
  if (!dentro.length) { st.innerHTML = `<p class="sutil">No hay pesos cargados en este tramo.</p>`; return; }
  const vals = dentro.map((p) => p.v), cambio = dentro[dentro.length - 1].prom - dentro[0].prom;
  let ritmo = null;
  const span = (dentro[dentro.length - 1].t - dentro[0].t) / DIA;
  if (dentro.length >= 4 && span >= 6) {
    const mx = dentro.reduce((a, p) => a + p.t, 0) / dentro.length, my = vals.reduce((a, v) => a + v, 0) / vals.length;
    const num = dentro.reduce((a, p) => a + (p.t - mx) * (p.v - my), 0), den = dentro.reduce((a, p) => a + (p.t - mx) ** 2, 0);
    ritmo = den ? (num / den) * 7 * DIA : null;
  }
  const signo = (v) => (v > 0 ? "+" : v < 0 ? "−" : "") + n1(Math.abs(v));
  st.innerHTML = `
    <div class="g-st"><b>${signo(cambio)}</b><span>kg en el tramo</span></div>
    <div class="g-st"><b>${ritmo != null ? signo(ritmo) : "–"}</b><span>kg/semana</span></div>
    <div class="g-st"><b>${n1(Math.min(...vals))}</b><span>mínimo</span></div>
    <div class="g-st"><b>${n1(Math.max(...vals))}</b><span>máximo</span></div>`;
}

function gestosPeso(el) {
  const ptrs = new Map();
  let ini = null, movio = false;
  const tAx = (clientX) => {
    const G = geomPeso(), r = el.getBoundingClientRect(), pw = G.W - G.ml - G.mr;
    const fx = Math.min(Math.max((clientX - r.left - G.ml) / pw, 0), 1);
    return { fx, t: vistaPeso.x0 + fx * (vistaPeso.x1 - vistaPeso.x0), pw };
  };
  let pendiente = false;
  const redibujar = () => { if (pendiente) return; pendiente = true; requestAnimationFrame(() => { pendiente = false; dibujarPeso(); }); };
  const marcarCerca = (clientX) => {
    const pts = datosPeso(); if (!pts.length) return;
    const { t } = tAx(clientX);
    const cerca = pts.reduce((a, p) => (Math.abs(p.t - t) < Math.abs(a.t - t) ? p : a));
    const G = geomPeso(), pxPorMs = (G.W - G.ml - G.mr) / (vistaPeso.x1 - vistaPeso.x0);
    marcaPeso = Math.abs(cerca.t - t) * pxPorMs < 40 ? cerca.t : null;
    redibujar();
  };
  const zoomEn = (clientX, factor) => {
    const { fx, t } = tAx(clientX), span = (vistaPeso.x1 - vistaPeso.x0) * factor;
    vistaPeso = ajustarVista({ x0: t - fx * span, x1: t - fx * span + span });
    document.querySelectorAll(".g-r").forEach((x) => x.classList.remove("sel"));
    redibujar();
  };
  el.addEventListener("wheel", (e) => { e.preventDefault(); zoomEn(e.clientX, e.deltaY > 0 ? 1.15 : 1 / 1.15); }, { passive: false });
  el.addEventListener("pointerdown", (e) => {
    el.setPointerCapture(e.pointerId);
    ptrs.set(e.pointerId, e.clientX);
    movio = false;
    if (ptrs.size === 1) ini = { tipo: "mover", x: e.clientX, v: { ...vistaPeso } };
    if (ptrs.size === 2) {
      const [a, b] = [...ptrs.values()];
      ini = { tipo: "pellizco", dist: Math.max(Math.abs(a - b), 10), medio: (a + b) / 2, v: { ...vistaPeso } };
    }
  });
  el.addEventListener("pointermove", (e) => {
    if (!ptrs.has(e.pointerId)) { if (e.pointerType === "mouse") marcarCerca(e.clientX); return; }
    ptrs.set(e.pointerId, e.clientX);
    if (!ini) return;
    const G = geomPeso(), pw = G.W - G.ml - G.mr;
    if (ini.tipo === "pellizco" && ptrs.size === 2) {
      const [a, b] = [...ptrs.values()], dist = Math.max(Math.abs(a - b), 10);
      const span = (ini.v.x1 - ini.v.x0) * (ini.dist / dist);
      const r = el.getBoundingClientRect(), fx = Math.min(Math.max((ini.medio - r.left - G.ml) / pw, 0), 1);
      const tMedio = ini.v.x0 + fx * (ini.v.x1 - ini.v.x0);
      vistaPeso = ajustarVista({ x0: tMedio - fx * span, x1: tMedio - fx * span + span });
      movio = true;
      document.querySelectorAll(".g-r").forEach((x) => x.classList.remove("sel"));
      redibujar();
    } else if (ini.tipo === "mover") {
      const dx = e.clientX - ini.x;
      if (Math.abs(dx) > 4) movio = true;
      if (movio) {
        const corr = (-dx / pw) * (ini.v.x1 - ini.v.x0);
        vistaPeso = ajustarVista({ x0: ini.v.x0 + corr, x1: ini.v.x1 + corr });
        document.querySelectorAll(".g-r").forEach((x) => x.classList.remove("sel"));
        redibujar();
      }
    }
  });
  const fin = (e) => {
    const eraMover = ini && ini.tipo === "mover";
    ptrs.delete(e.pointerId);
    if (eraMover && !movio) marcarCerca(e.clientX);
    if (ptrs.size === 1) { const [x] = [...ptrs.values()]; ini = { tipo: "mover", x, v: { ...vistaPeso } }; movio = true; }
    else if (!ptrs.size) ini = null;
  };
  el.addEventListener("pointerup", fin);
  el.addEventListener("pointercancel", fin);
  el.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse" && !ptrs.size) { marcaPeso = null; redibujar(); } });
  el.addEventListener("dblclick", () => { vistaPeso = rangoPeso(30); redibujar(); });
}

const MEDIDAS = [["cintura", "Cintura"], ["panza", "Panza (ombligo)"], ["cadera", "Cadera"]];
function medidasOrdenadas() {
  return Object.entries(reg.medidas || {}).filter(([, m]) => m && MEDIDAS.some(([k]) => m[k] > 0)).sort(([a], [b]) => (a < b ? -1 : 1));
}
function siluetaMedidas(val) {
  // y de cada medida, semiancho del cuerpo a esa altura y altura de la etiqueta
  const C = 95;
  const L = [
    ["cintura", "Cintura", "la más angosta, sobre el ombligo", 136, 33, 120],
    ["panza", "Panza", "a la altura del ombligo", 158, 36, 162],
    ["cadera", "Cadera", "la parte más ancha de la cola", 184, 35, 204],
  ];
  const cuerpo = "M102,44 Q104,54 140,58 Q156,62 150,100 Q142,118 128,136 Q131,146 131,158 Q131,170 130,184 Q130,200 127,216 L121,252 L100,252 L96,216 L95,212 L94,216 L90,252 L69,252 L63,216 Q60,200 60,184 Q59,170 59,158 Q59,146 62,136 Q48,118 40,100 Q34,62 50,58 Q86,54 88,44 Z";
  const marcas = L.map(([k, nom, donde, y, rx, ly]) => {
    const v = val(k);
    return `<g class="medida" data-k="${k}">
      <ellipse cx="${C}" cy="${y}" rx="${rx}" ry="4" class="cinta"/>
      <path d="M${C + rx},${y} L${158},${ly} L${164},${ly}" class="guia"/>
      <circle cx="${C + rx}" cy="${y}" r="3" class="punto-med"/>
      <text x="168" y="${ly - 2}" class="m-nom">${nom}${v != null ? ` <tspan class="m-val">${n1(v)} cm</tspan>` : ""}</text>
      <text x="168" y="${ly + 12}" class="m-donde">${donde}</text>
    </g>`;
  }).join("");
  return `<svg class="silueta" viewBox="0 0 360 262" role="img" aria-label="Dónde medir cintura, panza y cadera">
    <circle cx="${C}" cy="24" r="17" class="cuerpo"/>
    <path d="${cuerpo}" class="cuerpo"/>
    ${marcas}
  </svg>`;
}

function renderMedidas() {
  const cont = document.getElementById("medidas"), f = iso(sel), act = (reg.medidas || {})[f] || {};
  const hist = medidasOrdenadas(), primera = hist.length ? hist[0][1] : null;
  const dif = (k, v) => {
    if (!primera || primera[k] == null || v == null || hist[0][0] === f) return "";
    const d = Math.round((v - primera[k]) * 10) / 10;
    return `<span class="${d < 0 ? "baja" : d > 0 ? "sube" : ""}">${d > 0 ? "+" : ""}${n1(d)}</span>`;
  };
  const fecha = sel.toLocaleDateString("es-AR", { day: "numeric", month: "short" });
  const ult = hist.length ? hist[hist.length - 1][1] : {};
  const val = (k) => (act[k] ?? ult[k]);
  cont.innerHTML = `
    ${siluetaMedidas(val)}
    <p class="sutil">Medite una vez por semana, a la mañana en ayunas, con la cinta apenas apoyada y sin apretar.</p>
    <form id="medidas-form" class="medidas-form">
      ${MEDIDAS.map(([k, nom]) => `<label>${nom}<input name="${k}" inputmode="decimal" placeholder="cm" value="${act[k] ?? ""}"></label>`).join("")}
      <button class="btn" type="submit">Guardar ${esc(fecha)}</button>
    </form>
    ${hist.length ? `<table class="medidas-tabla"><thead><tr><th>Fecha</th>${MEDIDAS.map(([, n]) => `<th>${n.split(" ")[0]}</th>`).join("")}</tr></thead><tbody>
      ${hist.slice(-8).reverse().map(([d, m]) => `<tr><td>${deIso(d).toLocaleDateString("es-AR", { day: "numeric", month: "short" })}</td>${MEDIDAS.map(([k]) => `<td>${m[k] != null ? n1(m[k]) : "–"} ${d === hist[hist.length - 1][0] ? dif(k, m[k]) : ""}</td>`).join("")}</tr>`).join("")}
    </tbody></table>${hist.length > 1 ? `<p class="sutil">Los números en color son el cambio desde la primera medición.</p>` : ""}` : ""}`;
  cont.querySelectorAll(".medida").forEach((g) => g.addEventListener("click", () => cont.querySelector(`input[name="${g.dataset.k}"]`).focus()));
  document.getElementById("medidas-form").addEventListener("submit", (ev) => {
    ev.preventDefault();
    const d = new FormData(ev.target), m = {};
    for (const [k] of MEDIDAS) { const v = parseFloat(String(d.get(k) || "").replace(",", ".")); m[k] = v > 0 ? Math.round(v * 10) / 10 : null; }
    (reg.medidas = reg.medidas || {})[f] = m;
    guardarRegistro(); renderMedidas();
  });
}

function renderPasos() {
  const cont = document.getElementById("grafico-pasos");
  const meta = metaPasos();
  const dias = [...Array(14)].map((_, i) => sumarDias(hoy, i - 13));
  const vals = dias.map((d) => reg.pasos[iso(d)]);
  const cargados = vals.filter((v) => v != null);
  const W = 360, H = 190, ml = 30, mr = 8, mt = 12, mb = 22;
  const top = Math.max(meta * 1.2, ...cargados);
  const yMax = Math.ceil(top / 2000) * 2000;
  const y = (v) => mt + (1 - v / yMax) * (H - mt - mb);
  const paso = (W - ml - mr) / dias.length, ancho = Math.max(6, paso - 4);
  let g = "";
  for (let v = 0; v <= yMax; v += yMax > 12000 ? 4000 : 2000) {
    g += `<line class="grid" x1="${ml}" x2="${W - mr}" y1="${y(v)}" y2="${y(v)}"/><text class="eje" x="${ml - 5}" y="${y(v) + 3}" text-anchor="end">${v ? v / 1000 + "k" : "0"}</text>`;
  }
  dias.forEach((d, i) => {
    const x = ml + i * paso + (paso - ancho) / 2, v = vals[i];
    if (v == null || v === 0) {
      g += `<rect class="vacio-dia${mismaFecha(d, sel) ? " sel" : ""}" x="${x}" y="${H - mb - 4}" width="${ancho}" height="4" rx="2"/>`;
    } else {
      const y0 = y(v), alto = H - mb - y0, r = Math.min(4, alto / 2);
      g += `<path class="barra-pasos${mismaFecha(d, sel) ? " sel" : ""}" d="M${x},${H - mb} V${y0 + r} Q${x},${y0} ${x + r},${y0} H${x + ancho - r} Q${x + ancho},${y0} ${x + ancho},${y0 + r} V${H - mb} Z"/>`;
    }
    if (i % 2 === 1 || dias.length <= 7) g += `<text class="eje" x="${x + ancho / 2}" y="${H - 7}" text-anchor="middle">${d.getDate()}</text>`;
    g += `<rect class="hit" x="${ml + i * paso}" y="${mt}" width="${paso}" height="${H - mt - mb}" data-f="${iso(d)}" data-t="${CORTO[d.getDay()]} ${d.getDate()}: ${v != null ? n0(v) + " pasos" : "sin cargar"}"/>`;
  });
  g += `<line class="meta" x1="${ml}" x2="${W - mr}" y1="${y(meta)}" y2="${y(meta)}"/>`;
  const ult7 = dias.slice(7).map((d) => reg.pasos[iso(d)]).filter((v) => v != null);
  const prom = ult7.length ? ult7.reduce((a, b) => a + b, 0) / ult7.length : null;
  const cumplidos = ult7.filter((v) => v >= meta).length;
  cont.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Pasos de los últimos 14 días">${g}</svg>
    <div class="ref"><span><i class="m"></i>Meta ${n0(meta)}</span>${prom != null ? `<span>Promedio 7 días: <b>${n0(prom)}</b></span><span>Meta cumplida: ${cumplidos}/7</span>` : `<span>Todavía no cargaste pasos: hacelo en la vista del día.</span>`}</div>`;
  const tip = document.getElementById("tooltip");
  cont.querySelectorAll(".hit").forEach((c) => {
    const mostrar = () => { const r = c.getBoundingClientRect(); tip.textContent = c.dataset.t; tip.style.left = r.left + r.width / 2 + "px"; tip.style.top = r.top + 20 + "px"; tip.hidden = false; };
    c.addEventListener("mouseenter", mostrar);
    c.addEventListener("click", () => { mostrar(); });
    c.addEventListener("mouseleave", () => (tip.hidden = true));
  });
}

/* ---------- gráfico de calorías y proteína ---------- */
let modoKcal = "kcal";
function renderKcal() {
  const cont = document.getElementById("grafico-kcal");
  if (!cont.dataset.listo) {
    cont.dataset.listo = "1";
    cont.innerHTML = `<div class="g-barra" role="group" aria-label="Qué mostrar">
        <button class="chip k-m sel" data-m="kcal">Calorías</button><button class="chip k-m" data-m="p">Proteína</button></div>
      <div id="k-lienzo"></div>`;
    cont.querySelectorAll(".k-m").forEach((b) => b.addEventListener("click", () => {
      modoKcal = b.dataset.m;
      cont.querySelectorAll(".k-m").forEach((x) => x.classList.toggle("sel", x === b));
      renderKcal();
    }));
  }
  const lienzo = document.getElementById("k-lienzo");
  const esK = modoKcal === "kcal";
  const metas = S.objetivo.metas || {};
  const dias = [...Array(14)].map((_, i) => sumarDias(hoy, i - 13));
  const datos = dias.map((d) => {
    const t = totalesDia(d), tipo = planDe(d).tipo, m = metas[tipo] || {};
    const cargado = t.kcal > 0;
    return { d, tipo, v: cargado ? (esK ? t.kcal : t.p) : null, kcal: t.kcal, p: t.p, meta: esK ? m.kcal || 2000 : m.p || 170, curso: mismaFecha(d, hoy) };
  });
  const W = 360, H = 200, ml = 34, mr = 8, mt = 12, mb = 22;
  const paso2 = esK ? 500 : 25;
  const top = Math.max(...datos.map((x) => x.meta * 1.15), ...datos.map((x) => x.v || 0));
  const yMax = Math.ceil(top / paso2) * paso2;
  const y = (v) => mt + (1 - v / yMax) * (H - mt - mb);
  const paso = (W - ml - mr) / dias.length, ancho = Math.max(6, paso - 4);
  const lineas = esK ? (yMax > 3000 ? 1000 : 500) : (yMax > 150 ? 50 : 25);
  let g = "";
  for (let v = 0; v <= yMax; v += lineas) {
    g += `<line class="grid" x1="${ml}" x2="${W - mr}" y1="${y(v)}" y2="${y(v)}"/><text class="eje" x="${ml - 5}" y="${y(v) + 3}" text-anchor="end">${esK ? (v ? (v / 1000).toLocaleString("es-AR") + "k" : "0") : v}</text>`;
  }
  datos.forEach((x, i) => {
    const bx = ml + i * paso + (paso - ancho) / 2, sel = mismaFecha(x.d, sel_()) ? " sel" : "";
    if (x.v == null) {
      g += `<rect class="vacio-dia${sel}" x="${bx}" y="${H - mb - 4}" width="${ancho}" height="4" rx="2"/>`;
    } else {
      const y0 = y(x.v), alto = H - mb - y0, r = Math.min(4, alto / 2);
      const pasado = esK && x.v > x.meta * 1.05 ? " exceso" : "";
      g += `<path class="barra-kcal${pasado}${sel}${x.curso ? " curso" : ""}" d="M${bx},${H - mb} V${y0 + r} Q${bx},${y0} ${bx + r},${y0} H${bx + ancho - r} Q${bx + ancho},${y0} ${bx + ancho},${y0 + r} V${H - mb} Z"/>`;
    }
    g += `<line class="meta-dia" x1="${bx - 1}" x2="${bx + ancho + 1}" y1="${y(x.meta)}" y2="${y(x.meta)}"/>`;
    if (i % 2 === 1) g += `<text class="eje" x="${bx + ancho / 2}" y="${H - 7}" text-anchor="middle">${x.d.getDate()}</text>`;
    const det = x.v == null ? "sin cargar" : `${n0(x.kcal)} kcal · ${n0(x.p)} g prot (meta ${n0(x.meta)}${esK ? " kcal" : " g"})${x.curso ? " · en curso" : ""}`;
    g += `<rect class="hit" x="${ml + i * paso}" y="${mt}" width="${paso}" height="${H - mt - mb}" data-f="${iso(x.d)}" data-t="${CORTO[x.d.getDay()]} ${x.d.getDate()}: ${det}"/>`;
  });
  // Estadísticas de los últimos 7 días cerrados (sin contar hoy) con datos.
  const semana = datos.slice(6, 13).filter((x) => x.kcal > 0);
  const mant = S.objetivo.mantenimiento || 2800;
  let stats = "";
  if (semana.length) {
    const prom = (k) => semana.reduce((a, x) => a + x[k], 0) / semana.length;
    const enMeta = semana.filter((x) => x.kcal <= (metas[x.tipo] || {}).kcal * 1.05).length;
    const deficit = semana.reduce((a, x) => a + (mant - x.kcal), 0);
    stats = esK
      ? `<div class="g-stats tres"><div class="g-st"><b>${n0(prom("kcal"))}</b><span>kcal promedio (7 días)</span></div><div class="g-st"><b>${enMeta}/${semana.length}</b><span>días en la meta</span></div><div class="g-st"><b>${deficit >= 0 ? "−" : "+"}${n0(Math.abs(deficit))}</b><span>kcal vs. gasto (~${n1(Math.abs(deficit) / 7700)} kg ${deficit >= 0 ? "de grasa menos" : "de más"})</span></div></div>`
      : `<div class="g-stats tres"><div class="g-st"><b>${n0(prom("p"))} g</b><span>proteína promedio (7 días)</span></div><div class="g-st"><b>${semana.filter((x) => x.p >= x.meta * 0.9).length}/${semana.length}</b><span>días cerca de la meta</span></div><div class="g-st"><b>${n0(prom("p") / (metas.entreno || {}).p * 100 || 0)}%</b><span>de la meta de ${n0((metas.entreno || {}).p || 170)} g</span></div></div>`;
  }
  lienzo.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esK ? "Calorías" : "Proteína"} de los últimos 14 días">${g}</svg>
    <div class="ref"><span><i class="b"></i>${esK ? "Dentro de la meta" : "Proteína del día"}</span>${esK ? `<span><i class="b x"></i>Más de la meta</span>` : ""}<span><i class="md"></i>Meta del día</span></div>
    ${stats}${esK && semana.length ? `<p class="sutil g-ayuda">El gasto es una estimación (~${n0(mant)} kcal por día) y cuenta solo los días con comidas cargadas; hoy no entra porque está en curso.</p>` : ""}`;
  const tip = document.getElementById("tooltip");
  lienzo.querySelectorAll(".hit").forEach((c) => {
    const mostrar = () => { const r = c.getBoundingClientRect(); tip.textContent = c.dataset.t; tip.style.left = r.left + r.width / 2 + "px"; tip.style.top = r.top + 20 + "px"; tip.hidden = false; };
    c.addEventListener("mouseenter", mostrar);
    c.addEventListener("click", mostrar);
    c.addEventListener("mouseleave", () => (tip.hidden = true));
  });
}
function sel_() { return sel; }

function elegir(d) {
  sel = soloFecha(d);
  if (sel.getMonth() !== mes.getMonth() || sel.getFullYear() !== mes.getFullYear()) mes = new Date(sel.getFullYear(), sel.getMonth(), 1);
  render();
  document.getElementById("dia").scrollIntoView({ behavior: "smooth", block: "start" });
}

/* ---------- avisos en pantalla ---------- */
function aviso(txt) {
  const el = document.getElementById("aviso");
  el.textContent = txt; el.hidden = false;
  clearTimeout(aviso.t); aviso.t = setTimeout(() => (el.hidden = true), 4000);
}
/* ---------- nota de cómo venís ---------- */
const HORAS_DEF = { desayuno: "08:00", almuerzo: "12:40", merienda: "18:00", cena: "21:00" };
function horaComida(slot, dow) {
  const a = AV && AV.avisos.find((x) => (x.id === slot || x.id === `${slot}-dom`) && x.dias.includes(dow));
  return (a && a.hora) || HORAS_DEF[slot];
}
const aMin = (h) => { const [a, b] = h.split(":").map(Number); return a * 60 + b; };
function rachaCompleta() {
  let n = 0, d = sumarDias(hoy, -1);
  if (cantHechos(hoy) === S.comidas.length) n++;
  while (cantHechos(d) === S.comidas.length) { n++; d = sumarDias(d, -1); }
  return n;
}
function promedio(desde, hasta) {
  const v = pesosOrdenados().filter(([f]) => f >= iso(desde) && f <= iso(hasta)).map(([, x]) => x);
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
}
function renderNota() {
  if (!S.comidas) return;
  const ahora = new Date(), min = ahora.getHours() * 60 + ahora.getMinutes(), f = iso(hoy), h = hechosDe(hoy);
  const vencidas = S.comidas.filter((c) => !h[c.id] && min >= aMin(horaComida(c.id, hoy.getDay())) + 30).map((c) => ({ desayuno: "el desayuno", almuerzo: "el almuerzo", merienda: "la merienda", cena: "la cena" }[c.id] || c.nombre.toLowerCase()));
  const esperadas = S.comidas.filter((c) => min >= aMin(horaComida(c.id, hoy.getDay()))).length;
  const racha = rachaCompleta();
  let l1;
  if (vencidas.length) l1 = `⏰ Falta cargar ${vencidas.length > 1 ? vencidas.slice(0, -1).join(", ") + " y " + vencidas.at(-1) : vencidas[0]}`;
  else if (reg.pesos[f] == null && min < 13 * 60) l1 = "⚖️ Falta tu peso de hoy";
  else if (cantHechos(hoy) === S.comidas.length) l1 = racha > 1 ? `🔥 ${racha} días completos seguidos` : "✅ Día completo, ¡bien!";
  else if (esperadas > 0) l1 = racha > 1 ? `💪 Al día · racha de ${racha} días` : "💪 Vas al día con las comidas";
  else l1 = "☀️ Arrancá el día pesándote";

  const o = S.objetivo;
  const actual = promedio(sumarDias(hoy, -6), hoy);
  const anterior = promedio(sumarDias(hoy, -13), sumarDias(hoy, -7));
  const semanasRest = Math.max(0.1, (deIso(o.fechaObjetivo) - hoy) / 864e5 / 7);
  let l2 = "";
  if (actual != null) {
    const bajado = o.pesoInicial - actual;
    const necesita = Math.max(0, (actual - o.pesoObjetivo) / semanasRest);
    if (anterior != null) {
      const ritmo = anterior - actual;
      const estado = ritmo >= necesita * 0.9 ? "en ritmo" : ritmo > 0 ? "un poco lento" : "estancado";
      l2 = `${ritmo >= 0 ? "−" : "+"}${n1(Math.abs(ritmo))} kg esta semana · ${estado} (necesitás ${n1(necesita)})`;
    } else {
      l2 = `${bajado >= 0 ? "−" : "+"}${n1(Math.abs(bajado))} kg desde el inicio · faltan ${n1(Math.max(0, actual - o.pesoObjetivo))} kg`;
    }
  } else {
    l2 = `Meta: ${n1(o.pesoObjetivo)} kg el ${deIso(o.fechaObjetivo).toLocaleDateString("es-AR", { day: "numeric", month: "short" })}`;
  }
  document.getElementById("fecha-top").textContent = may(hoy.toLocaleDateString("es-AR", { weekday: "long", day: "numeric", month: "short" }));
  document.getElementById("nota-1").textContent = l1;
  document.getElementById("nota-2").textContent = l2;
}

/* ---------- notificaciones ---------- */
const Avisos = {
  b64aBytes(b64) {
    const p = "=".repeat((4 - (b64.length % 4)) % 4);
    const s = atob((b64 + p).replace(/-/g, "+").replace(/_/g, "/"));
    return Uint8Array.from(s, (c) => c.charCodeAt(0));
  },
  estado(txt, err) { const el = document.getElementById("avisos-estado"); el.textContent = txt; el.classList.toggle("error", !!err); },
  async pintar() {
    const btn = document.getElementById("avisos-activar");
    if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
      btn.hidden = true; return this.estado("Este navegador no permite notificaciones. Abrí la web instalada desde Chrome.", true);
    }
    if (Notification.permission === "denied") { btn.hidden = true; return this.estado("Bloqueaste las notificaciones. Activalas en Ajustes → Apps → Plan Salud → Notificaciones.", true); }
    const r = await navigator.serviceWorker.ready;
    const sub = await r.pushManager.getSubscription();
    if (sub && reg.push && reg.push.endpoint === sub.endpoint) { btn.textContent = "Volver a activar"; this.estado("Activadas en este celu. Te llegan según tu horario."); }
    else { btn.textContent = "Activar notificaciones"; this.estado(Sync.token ? "Desactivadas." : "Primero conectá GitHub (arriba): los avisos salen desde ahí."); }
    btn.hidden = false;
  },
  async activar() {
    if (!Sync.token) return this.estado("Primero conectá GitHub (arriba): los avisos salen desde ahí.", true);
    try {
      const perm = await Notification.requestPermission();
      if (perm !== "granted") return this.pintar();
      const cfg = await cargarJson("datos/recordatorios.json");
      const r = await navigator.serviceWorker.ready;
      let sub = await r.pushManager.getSubscription();
      if (sub) await sub.unsubscribe();
      sub = await r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: this.b64aBytes(cfg.vapidPublica) });
      reg.push = sub.toJSON();
      guardarRegistro(); clearTimeout(Sync.timer); await Sync.subir();
      r.showNotification("Plan Salud", { body: "Listo: desde ahora te aviso según tu horario.", icon: "iconos/icono-192.png" });
      this.pintar();
    } catch (e) { this.estado(`No se pudo activar: ${e.message}`, true); }
  },
  iniciar() {
    document.getElementById("avisos-activar").onclick = () => this.activar();
    this.pintar().catch(() => {});
  },
};

/* ---------- guardado en GitHub ---------- */
const Sync = {
  clave: "plan-salud-github",
  token: null, pendiente: false, timer: null, ocupado: false, ultimo: null,
  cfg() { return S.github || {}; },
  url() { const c = this.cfg(); return `https://api.github.com/repos/${c.repo}/contents/${c.archivo}`; },
  cargar() {
    try { const d = JSON.parse(localStorage.getItem(this.clave) || "null"); if (d) { this.token = d.token; this.pendiente = !!d.pendiente; this.ultimo = d.ultimo; } } catch (e) {}
  },
  persistir() { try { localStorage.setItem(this.clave, JSON.stringify({ token: this.token, pendiente: this.pendiente, ultimo: this.ultimo })); } catch (e) {} },
  head() { return { Authorization: `Bearer ${this.token}`, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28" }; },
  estado(txt, err) { const el = document.getElementById("sync-estado"); if (el) { el.textContent = txt; el.classList.toggle("error", !!err); } },
  pintar() {
    const con = !!this.token;
    document.getElementById("sync-form").hidden = con;
    document.getElementById("sync-acciones").hidden = !con;
    if (!con) return this.estado("Sin conectar. Pegá tu token una vez y todo lo que marques se guarda solo en el repo.");
    const h = this.ultimo ? new Date(this.ultimo).toLocaleString("es-AR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "todavía no";
    this.estado(this.pendiente ? `Cambios por guardar… (último guardado: ${h})` : `Conectado. Último guardado: ${h}`);
    Avisos.pintar().catch(() => {});
  },
  marcar() {
    this.pendiente = true; this.persistir();
    if (!this.token) return;
    clearTimeout(this.timer); this.timer = setTimeout(() => this.subir(), 2500);
    this.pintar();
  },
  async leer() {
    const r = await fetch(`${this.url()}?ref=${encodeURIComponent(this.cfg().rama)}&t=${Date.now()}`, { headers: this.head(), cache: "no-store" });
    if (r.status === 404) return { datos: null, sha: null };
    if (r.status === 401 || r.status === 403) throw new Error("El token no es válido o no tiene permiso de escritura en el repo.");
    if (!r.ok) throw new Error(`GitHub respondió ${r.status}.`);
    const j = await r.json();
    const txt = new TextDecoder().decode(Uint8Array.from(atob(j.content.replace(/\n/g, "")), (c) => c.charCodeAt(0)));
    return { datos: JSON.parse(txt), sha: j.sha };
  },
  mezclar(remoto, localGana) {
    const base = { pesos: {}, hechos: {}, tipo: {}, pasos: {}, ...(remoto || {}) };
    if (!localGana) { reg = { pesos: { ...base.pesos }, hechos: { ...base.hechos }, tipo: { ...base.tipo }, pasos: { ...base.pasos }, eleccion: { ...(base.eleccion || {}) }, agua: { ...(base.agua || {}) }, libre: { ...(base.libre || {}) }, medidas: { ...(base.medidas || {}) }, push: base.push || reg.push }; return; }
    reg.push = reg.push || base.push;
    reg.pesos = { ...base.pesos, ...reg.pesos };
    reg.pasos = { ...base.pasos, ...(reg.pasos || {}) };
    reg.agua = { ...(base.agua || {}), ...(reg.agua || {}) };
    reg.tipo = { ...base.tipo, ...reg.tipo };
    const h = { ...base.hechos };
    for (const [f, v] of Object.entries(reg.hechos)) h[f] = { ...(h[f] || {}), ...v };
    reg.hechos = h;
    const el = { ...(base.eleccion || {}) };
    for (const [f, v] of Object.entries(reg.eleccion || {})) el[f] = { ...(el[f] || {}), ...v };
    reg.eleccion = el;
    const lb = { ...(base.libre || {}) };
    for (const [f, v] of Object.entries(reg.libre || {})) lb[f] = { ...(lb[f] || {}), ...v };
    reg.libre = lb;
    const md = { ...(base.medidas || {}) };
    for (const [f, v] of Object.entries(reg.medidas || {})) md[f] = { ...(md[f] || {}), ...v };
    reg.medidas = md;
  },
  async bajar() {
    if (!this.token || this.ocupado) return;
    this.ocupado = true;
    try {
      const { datos } = await this.leer();
      if (datos) { this.mezclar(datos, this.pendiente); guardarLocal(); render(); }
      if (this.pendiente) { this.ocupado = false; return this.subir(); }
      this.pintar();
    } catch (e) { this.estado(e.message, true); }
    this.ocupado = false;
  },
  async subir(reintento) {
    if (!this.token) return;
    if (this.ocupado && !reintento) { clearTimeout(this.timer); this.timer = setTimeout(() => this.subir(), 1500); return; }
    this.ocupado = true;
    try {
      const { datos, sha } = await this.leer();
      if (datos) this.mezclar(datos, true);
      guardarLocal();
      const txt = JSON.stringify(reg, null, 2) + "\n";
      const b64 = btoa(String.fromCharCode(...new TextEncoder().encode(txt)));
      const ahora = new Date();
      const body = { message: `Registro ${iso(ahora)} ${ahora.toTimeString().slice(0, 5)}`, content: b64, branch: this.cfg().rama };
      if (sha) body.sha = sha;
      const r = await fetch(this.url(), { method: "PUT", headers: { ...this.head(), "Content-Type": "application/json" }, body: JSON.stringify(body), keepalive: txt.length < 60000 });
      if ((r.status === 409 || r.status === 422) && !reintento) { this.ocupado = false; return this.subir(true); }
      if (r.status === 401 || r.status === 403) throw new Error("El token no es válido o no tiene permiso de escritura en el repo.");
      if (!r.ok) throw new Error(`No se pudo guardar (GitHub ${r.status}).`);
      this.pendiente = false; this.ultimo = Date.now(); this.persistir(); this.pintar();
    } catch (e) {
      this.estado(navigator.onLine === false ? "Sin internet: se guarda cuando vuelvas a tener conexión." : e.message, navigator.onLine !== false);
    }
    this.ocupado = false;
  },
  iniciar() {
    this.cargar(); this.pintar();
    document.getElementById("sync-guardar").onclick = async () => {
      const t = document.getElementById("sync-token").value.trim();
      if (!t) return;
      this.token = t; this.persistir(); this.estado("Conectando…");
      try { await this.leer(); this.pendiente = true; this.persistir(); document.getElementById("sync-token").value = ""; this.pintar(); await this.bajar(); aviso("GitHub conectado."); }
      catch (e) { this.token = null; this.persistir(); this.pintar(); this.estado(e.message, true); }
    };
    document.getElementById("sync-ahora").onclick = () => (this.pendiente ? this.subir() : this.bajar());
    document.getElementById("sync-salir").onclick = () => { if (confirm("¿Desconectar GitHub en este celular? Tus datos quedan guardados en el repo.")) { this.token = null; this.persistir(); this.pintar(); } };
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden" && this.pendiente && this.token) { clearTimeout(this.timer); this.subir(); }
      if (document.visibilityState === "visible") this.bajar();
    });
    window.addEventListener("online", () => this.pendiente && this.subir());
    this.bajar();
  },
};

/* ---------- arranque ---------- */
async function cargarJson(ruta) {
  const r = await fetch(ruta, { cache: "no-cache" });
  if (!r.ok) throw new Error(`No se pudo leer ${ruta}`);
  return r.json();
}

async function iniciar() {
  cargarRegistro();
  try {
    [A, R, S] = await Promise.all([cargarJson("datos/alimentos.json"), cargarJson("datos/recetas.json"), cargarJson("datos/semana.json")]);
  } catch (e) {
    document.querySelector("main").innerHTML = `<section class="card"><p class="error">${esc(e.message)}. Si abriste el archivo directo desde la compu, usá la web publicada o un servidor local.</p></section>`;
    return;
  }
  document.getElementById("mes-ant").onclick = () => { mes = new Date(mes.getFullYear(), mes.getMonth() - 1, 1); renderCalendario(); };
  document.getElementById("mes-sig").onclick = () => { mes = new Date(mes.getFullYear(), mes.getMonth() + 1, 1); renderCalendario(); };
  document.getElementById("btn-hoy").onclick = () => elegir(hoy);
  const dlg = document.getElementById("ajustes");
  document.getElementById("btn-ajustes").onclick = () => { dlg.showModal(); Avisos.pintar().catch(() => {}); };
  document.getElementById("ajustes-cerrar").onclick = () => dlg.close();
  dlg.addEventListener("click", (e) => { if (e.target === dlg) dlg.close(); });
  const bc = document.getElementById("btn-claude");
  if (S.chat) bc.href = S.chat;
  const android = /Android/i.test(navigator.userAgent);
  if (android && S.chatApp) {
    // Android: intent:// abre la app de Claude (paquete com.anthropic.claude); si no puede, va al navegador.
    const ruta = S.chatApp.replace(/^claude:\/\//, "");
    bc.href = `intent://${ruta}#Intent;scheme=claude;package=com.anthropic.claude;S.browser_fallback_url=${encodeURIComponent(S.chat)};end`;
    bc.removeAttribute("target");
  }
  // Solo abre el chat, sin copiar nada. En Android el link intent:// abre la app directamente.
  bc.addEventListener("click", (ev) => {
    if (android || !S.chatApp) return; // comportamiento normal del link
    ev.preventDefault();
    let salio = false;
    const marcar = () => { if (document.visibilityState === "hidden") salio = true; };
    document.addEventListener("visibilitychange", marcar);
    window.addEventListener("pagehide", marcar);
    location.href = S.chatApp; // abre la app de Claude
    setTimeout(() => {
      document.removeEventListener("visibilitychange", marcar);
      window.removeEventListener("pagehide", marcar);
      if (!salio && document.visibilityState === "visible") window.open(S.chat, "_blank") || (location.href = S.chat);
    }, 1800);
  });
  document.getElementById("exportar").onclick = () => {
    const blob = new Blob([JSON.stringify(reg, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = `seguimiento-${iso(hoy)}.json`; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  document.getElementById("importar").onchange = async (ev) => {
    const file = ev.target.files[0]; if (!file) return;
    try {
      const r = JSON.parse(await file.text());
      reg.pesos = { ...reg.pesos, ...(r.pesos || {}) };
      reg.tipo = { ...reg.tipo, ...(r.tipo || {}) };
      reg.pasos = { ...reg.pasos, ...(r.pasos || {}) };
      reg.agua = { ...reg.agua, ...(r.agua || {}) };
      for (const [f, h] of Object.entries(r.hechos || {})) reg.hechos[f] = { ...(reg.hechos[f] || {}), ...h };
      for (const [f, h] of Object.entries(r.eleccion || {})) reg.eleccion[f] = { ...(reg.eleccion[f] || {}), ...h };
      for (const [f, h] of Object.entries(r.libre || {})) reg.libre[f] = { ...(reg.libre[f] || {}), ...h };
      for (const [f, h] of Object.entries(r.medidas || {})) reg.medidas[f] = { ...(reg.medidas[f] || {}), ...h };
      guardarRegistro(); render(); alert("Registros importados.");
    } catch (e) { alert("El archivo no es válido."); }
    ev.target.value = "";
  };
  document.addEventListener("click", (e) => { if (!e.target.closest(".hit")) document.getElementById("tooltip").hidden = true; });
  try { AV = await cargarJson("datos/recordatorios.json"); } catch (e) { AV = null; }
  render();
  setInterval(renderNota, 5 * 60 * 1000);
  Sync.iniciar();
  Avisos.iniciar();

  if ("serviceWorker" in navigator) {
    // Cuando se instala una versión nueva de la app, recargar una vez para mostrarla.
    const habia = !!navigator.serviceWorker.controller;
    let recargado = false;
    navigator.serviceWorker.addEventListener("controllerchange", () => { if (habia && !recargado) { recargado = true; location.reload(); } });
    navigator.serviceWorker.register("sw.js", { updateViaCache: "none" }).then((r) => r.update()).catch(() => {});
  }
}

iniciar();
