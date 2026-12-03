/* Plan Salud: muestra el plan semanal y guarda el seguimiento en este navegador.
   Los datos del plan están en /datos (alimentos, recetas, semana). Este archivo no hace falta tocarlo
   para cambiar recetas, comidas o días. */

const DIAS = ["domingo", "lunes", "martes", "miercoles", "jueves", "viernes", "sabado"];
const CAB = ["L", "M", "M", "J", "V", "S", "D"];
const CORTO = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
const CLAVE = "plan-salud-v1";

let A = {}, R = {}, S = {};
let reg = { pesos: {}, hechos: {}, tipo: {} };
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
  try { const r = JSON.parse(localStorage.getItem(CLAVE) || "null"); if (r) reg = { pesos: {}, hechos: {}, tipo: {}, ...r }; } catch (e) {}
}
function guardarRegistro() { try { localStorage.setItem(CLAVE, JSON.stringify(reg)); } catch (e) {} }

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
  const forzado = reg.tipo[iso(fecha)];
  if (forzado && d.alternativa && d.alternativa.tipo === forzado) {
    return { tipo: d.alternativa.tipo, menu: d.alternativa.menu, nota: d.alternativa.nota || d.nota, video: d.alternativa.video || d.video, alt: d };
  }
  return { tipo: d.tipo, menu: d.menu, nota: d.nota, video: d.video, alt: d.alternativa ? d.alternativa : null };
}
function totalesDia(fecha) {
  const p = planDe(fecha);
  const t = { kcal: 0, p: 0, c: 0, g: 0, f: 0 };
  for (const c of S.comidas) {
    const m = macrosReceta(p.menu[c.id]);
    for (const k in t) t[k] += m[k];
  }
  return t;
}
function hechosDe(fecha) { return reg.hechos[iso(fecha)] || {}; }
function cantHechos(fecha) { return Object.values(hechosDe(fecha)).filter(Boolean).length; }

/* ---------- render ---------- */
function render() { renderProgreso(); renderCalendario(); renderSemana(); renderDia(); renderGrafico(); }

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
      <span class="k">${n0(t.kcal)}</span>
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

function linkVideo(r) {
  const url = r.video || `https://www.youtube.com/results?search_query=${encodeURIComponent(r.nombre + " receta")}`;
  const txt = r.video ? "Ver cómo se prepara" : "Buscar en YouTube";
  return `<a class="yt" href="${esc(url)}" target="_blank" rel="noopener"><span aria-hidden="true">▶</span> ${txt}</a>
    <p class="sutil yt-nota">El video muestra la preparación y cómo queda. Las cantidades son las de la tabla.</p>`;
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
      <div class="tot"><b>${n0(t.kcal)}</b><span>kcal${meta.kcal ? ` / ${n0(meta.kcal)}` : ""}</span></div>
      <div class="tot"><b>${n0(t.p)}</b><span>prot${meta.p ? ` / ${meta.p}` : " g"}</span></div>
      <div class="tot"><b>${n0(t.c)}</b><span>carb. g</span></div>
      <div class="tot"><b>${n0(t.g)}</b><span>grasas g</span></div>
      <div class="tot"><b>${n0(t.f)}</b><span>fibra g</span></div>
    </div>
    <div class="peso-dia">
      <label for="peso">Peso en ayunas</label>
      <input id="peso" type="number" inputmode="decimal" step="0.1" min="30" max="250" placeholder="kg" value="${reg.pesos[f] ?? ""}">
      <span class="ok" id="peso-ok"></span>
    </div>`;
  for (const c of S.comidas) {
    const id = p.menu[c.id], r = R[id];
    if (!r) { html += `<div class="comida"><div class="comida-cab"><span class="error">Falta la receta "${esc(id)}"</span></div></div>`; continue; }
    const m = macrosReceta(id);
    const filas = r.ingredientes.map((ing) => {
      const a = A[ing.alimento];
      const k = a ? (a.kcal * gramos(ing)) / 100 : 0;
      return `<tr><td>${a ? esc(a.nombre) : `<span class="error">${esc(ing.alimento)}?</span>`}</td><td class="r">${fmtCantidad(ing)}</td><td class="r">${n0(k)} kcal</td></tr>`;
    }).join("");
    html += `
      <div class="comida ${h[c.id] ? "hecha" : ""}">
        <div class="comida-cab">
          <button class="check" data-c="${c.id}" aria-pressed="${!!h[c.id]}" aria-label="Marcar ${c.nombre} como hecha">${h[c.id] ? "✓" : ""}</button>
          <div class="comida-info">
            <div class="slot">${esc(c.nombre)}</div>
            <div class="nom">${esc(r.nombre)}</div>
            <div class="mac">${n0(m.kcal)} kcal · ${n0(m.p)} g prot · ${n0(m.c)} g carb · ${n0(m.g)} g grasa</div>
          </div>
        </div>
        <details><summary>Ver ingredientes y preparación</summary>
          <div class="detalle"><table>${filas}</table><p>${esc(r.preparacion || "")}</p>${linkVideo(r)}</div>
        </details>
      </div>`;
  }
  const el = document.getElementById("dia");
  el.innerHTML = html;

  el.querySelectorAll(".check").forEach((b) => b.addEventListener("click", () => {
    const hs = (reg.hechos[f] = reg.hechos[f] || {});
    hs[b.dataset.c] = !hs[b.dataset.c];
    guardarRegistro(); renderCalendario(); renderSemana(); renderDia();
  }));
  const tb = document.getElementById("cambiar-tipo");
  if (tb) tb.addEventListener("click", () => {
    const base = S.dias[DIAS[sel.getDay()]];
    if (reg.tipo[f]) delete reg.tipo[f]; else reg.tipo[f] = base.alternativa.tipo;
    guardarRegistro(); render();
  });
  const inp = document.getElementById("peso");
  inp.addEventListener("change", () => {
    const v = parseFloat(String(inp.value).replace(",", "."));
    if (v > 0) reg.pesos[f] = Math.round(v * 10) / 10; else delete reg.pesos[f];
    guardarRegistro(); renderProgreso(); renderGrafico();
    document.getElementById("peso-ok").textContent = v > 0 ? "Guardado" : "";
  });
}

function renderGrafico() {
  const o = S.objetivo, cont = document.getElementById("grafico");
  const pesos = pesosOrdenados().filter(([f]) => f >= o.inicio);
  if (!pesos.length) {
    cont.innerHTML = `<p class="vacio">Cargá tu peso en ayunas en el día de hoy para ver la evolución.</p>`;
    return;
  }
  const W = 360, H = 200, ml = 30, mr = 10, mt = 10, mb = 24;
  const t0 = deIso(o.inicio).getTime(), t1 = deIso(o.fechaObjetivo).getTime();
  const vals = pesos.map(([, v]) => v).concat([o.pesoInicial, o.pesoObjetivo]);
  const yMin = Math.floor(Math.min(...vals) - 1), yMax = Math.ceil(Math.max(...vals) + 1);
  const x = (t) => ml + ((t - t0) / (t1 - t0)) * (W - ml - mr);
  const y = (v) => mt + ((yMax - v) / (yMax - yMin)) * (H - mt - mb);
  let g = "";
  const paso = yMax - yMin > 10 ? 4 : 2;
  for (let v = Math.ceil(yMin / paso) * paso; v <= yMax; v += paso) {
    g += `<line class="grid" x1="${ml}" x2="${W - mr}" y1="${y(v)}" y2="${y(v)}"/><text class="eje" x="${ml - 6}" y="${y(v) + 3}" text-anchor="end">${v}</text>`;
  }
  const meses = [];
  for (let d = new Date(deIso(o.inicio).getFullYear(), deIso(o.inicio).getMonth() + 1, 1); d.getTime() <= t1; d = new Date(d.getFullYear(), d.getMonth() + 1, 1)) meses.push(d);
  for (const d of meses) g += `<text class="eje" x="${x(d.getTime())}" y="${H - 6}" text-anchor="middle">${d.toLocaleDateString("es-AR", { month: "short" })}</text>`;
  g += `<path class="meta" d="M${x(t0)},${y(o.pesoInicial)} L${x(t1)},${y(o.pesoObjetivo)}"/>`;
  const pts = pesos.map(([f, v]) => [x(deIso(f).getTime()), y(v), f, v]);
  g += `<path class="serie" d="${pts.map((p, i) => `${i ? "L" : "M"}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(" ")}"/>`;
  g += pts.map((p) => `<circle class="pt" cx="${p[0]}" cy="${p[1]}" r="4"/>`).join("");
  g += pts.map((p) => `<circle class="hit" cx="${p[0]}" cy="${p[1]}" r="14" data-t="${deIso(p[2]).toLocaleDateString("es-AR", { day: "numeric", month: "short" })}: ${n1(p[3])} kg"/>`).join("");
  cont.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Evolución del peso">${g}</svg>
    <div class="ref"><span><i></i>Tu peso</span><span><i class="m"></i>Ritmo para llegar a ${n1(o.pesoObjetivo)} kg</span></div>`;
  const tip = document.getElementById("tooltip");
  cont.querySelectorAll(".hit").forEach((c) => {
    const mostrar = () => { const r = c.getBoundingClientRect(); tip.textContent = c.dataset.t; tip.style.left = r.left + r.width / 2 + "px"; tip.style.top = r.top + "px"; tip.hidden = false; };
    c.addEventListener("mouseenter", mostrar); c.addEventListener("click", mostrar);
    c.addEventListener("mouseleave", () => (tip.hidden = true));
  });
}

function elegir(d) {
  sel = soloFecha(d);
  if (sel.getMonth() !== mes.getMonth() || sel.getFullYear() !== mes.getFullYear()) mes = new Date(sel.getFullYear(), sel.getMonth(), 1);
  render();
  document.getElementById("dia").scrollIntoView({ behavior: "smooth", block: "start" });
}

/* ---------- hablar con Claude ---------- */
function resumenParaClaude() {
  const f = iso(sel), p = planDe(sel), h = hechosDe(sel);
  const comidas = S.comidas.map((c) => `${c.nombre}: ${R[p.menu[c.id]]?.nombre || p.menu[c.id]} (${h[c.id] ? "hecha" : "pendiente"})`).join("; ");
  const desde = iso(sumarDias(hoy, -13));
  const pesos = pesosOrdenados().filter(([d]) => d >= desde).map(([d, v]) => `${d.slice(8)}/${d.slice(5, 7)}: ${n1(v)}`).join(", ");
  const semana = [...Array(7)].map((_, i) => sumarDias(lunesDe(hoy), i)).filter((d) => d <= hoy)
    .map((d) => `${CORTO[d.getDay()]} ${cantHechos(d)}/${S.comidas.length}`).join(", ");
  return [
    `[Plan Salud] ${sel.toLocaleDateString("es-AR", { weekday: "long", day: "numeric", month: "long" })} (${p.tipo})`,
    `Comidas: ${comidas}.`,
    `Peso ese día: ${reg.pesos[f] != null ? n1(reg.pesos[f]) + " kg" : "sin cargar"}.`,
    `Pesos últimos 14 días: ${pesos || "ninguno"}.`,
    `Comidas cumplidas esta semana: ${semana}.`,
    "",
    "Mi consulta: ",
  ].join("\n");
}
function aviso(txt) {
  const el = document.getElementById("aviso");
  el.textContent = txt; el.hidden = false;
  clearTimeout(aviso.t); aviso.t = setTimeout(() => (el.hidden = true), 4000);
}
async function abrirClaude() {
  const url = S.chat;
  const win = window.open(url, "_blank", "noopener");
  try {
    await navigator.clipboard.writeText(resumenParaClaude());
    aviso("Copié tus datos: pegalos en el mensaje y escribí tu consulta.");
  } catch (e) {
    aviso("Abrí el chat. No pude copiar tus datos: usá Exportar si los necesito.");
  }
  if (!win) location.href = url;
}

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
  document.getElementById("btn-claude").onclick = abrirClaude;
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
      for (const [f, h] of Object.entries(r.hechos || {})) reg.hechos[f] = { ...(reg.hechos[f] || {}), ...h };
      guardarRegistro(); render(); alert("Registros importados.");
    } catch (e) { alert("El archivo no es válido."); }
    ev.target.value = "";
  };
  document.addEventListener("click", (e) => { if (!e.target.closest(".hit")) document.getElementById("tooltip").hidden = true; });
  render();

  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
}

iniciar();
