// Lo corre GitHub Actions cada 10 minutos: manda los avisos que ya tocan y todavía no se mandaron hoy.
// Lee el plan de ./main/datos y los registros (suscripción, comidas, pasos) de ./registro.
import fs from "node:fs";
import webpush from "web-push";

const leer = (p, def) => { try { return JSON.parse(fs.readFileSync(p, "utf8")); } catch { return def; } };
const REC = leer("main/datos/recordatorios.json");
const SEM = leer("main/datos/semana.json");
const RECETAS = leer("main/datos/recetas.json");
const REG = leer("registro/registro.json", {});
const ENV_PATH = "registro/enviados.json";
const enviados = leer(ENV_PATH, {});

const DIAS = ["domingo", "lunes", "martes", "miercoles", "jueves", "viernes", "sabado"];
const prueba = process.env.PRUEBA === "true";

function ahoraEn(zona) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", {
    timeZone: zona, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false, weekday: "short",
  }).formatToParts(new Date()).map((x) => [x.type, x.value]));
  const dow = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(p.weekday);
  return { fecha: `${p.year}-${p.month}-${p.day}`, min: (+p.hour % 24) * 60 + +p.minute, dow };
}
const aMin = (h) => { const [a, b] = h.split(":").map(Number); return a * 60 + b; };

const ahora = ahoraEn(REC.zonaHoraria);
const dia = SEM.dias[DIAS[ahora.dow]];
const forzado = (REG.tipo || {})[ahora.fecha];
const plan = forzado && dia.alternativa && dia.alternativa.tipo === forzado ? dia.alternativa : dia;
const nombre = (slot) => RECETAS[plan.menu[slot]]?.nombre || plan.menu[slot];
const hechos = Object.values((REG.hechos || {})[ahora.fecha] || {}).filter(Boolean).length;
const pasos = (REG.pasos || {})[ahora.fecha];
const vars = {
  desayuno: nombre("desayuno"), almuerzo: nombre("almuerzo"), merienda: nombre("merienda"), cena: nombre("cena"),
  agua: (((REG.agua || {})[ahora.fecha] || 0) / 1000).toLocaleString("es-AR", { maximumFractionDigits: 2 }),
  kcal: Object.values((REG.libre || {})[ahora.fecha] || {}).reduce((s, l) => s + ((l && +l.kcal) || 0), 0).toLocaleString("es-AR"),
  prot: Object.values((REG.libre || {})[ahora.fecha] || {}).reduce((s, l) => s + ((l && +l.p) || 0), 0).toLocaleString("es-AR"),
  tipo: plan.tipo, comidas: `${hechos}/${SEM.comidas.length}`, pasos: pasos != null ? pasos.toLocaleString("es-AR") : "0",
};
const llenar = (t) => t.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? `{${k}}`);

let toca;
if (prueba) {
  toca = [{ id: `prueba-${Date.now()}`, titulo: "🔔 Notificaciones activadas", texto: `Hoy es día de ${plan.tipo}. Desayuno: {desayuno}.` }];
} else {
  const ya = new Set(enviados[ahora.fecha] || []);
  toca = REC.avisos.filter((a) => a.dias.includes(ahora.dow) && !ya.has(a.id))
    .filter((a) => { const d = ahora.min - aMin(a.hora); return d >= 0 && d <= 60; });
}
console.log(`${ahora.fecha} ${Math.floor(ahora.min / 60)}:${String(ahora.min % 60).padStart(2, "0")} — avisos para mandar: ${toca.map((a) => a.id).join(", ") || "ninguno"}`);
if (!toca.length) process.exit(0);

const sub = REG.push;
if (!sub || !sub.endpoint) { console.log("No hay suscripción guardada: activá las notificaciones en la web."); process.exit(0); }
if (!process.env.VAPID_PRIVATE) { console.error("Falta el secreto VAPID_PRIVATE en el repo."); process.exit(1); }
webpush.setVapidDetails("https://emiliano-nunez.github.io/seguimiento-salud/", REC.vapidPublica, process.env.VAPID_PRIVATE);

let ok = 0;
for (const a of toca) {
  // El último aviso pendiente va con sonido; si se juntaron varios por demora, los anteriores se mandan igual.
  const cuerpo = JSON.stringify({ title: llenar(a.titulo), body: llenar(a.texto), tag: a.id, url: "./" });
  try {
    await webpush.sendNotification(sub, cuerpo, { TTL: 3600, urgency: "high" });
    ok++;
    if (!prueba) (enviados[ahora.fecha] = enviados[ahora.fecha] || []).push(a.id);
    console.log(`Enviado: ${a.id}`);
  } catch (e) {
    console.error(`Error con ${a.id}: ${e.statusCode || ""} ${e.body || e.message}`);
    if (e.statusCode === 404 || e.statusCode === 410) { console.error("La suscripción venció: volvé a activar las notificaciones en la web."); break; }
  }
}
// Guardar solo los últimos 7 días.
for (const f of Object.keys(enviados).sort().slice(0, -7)) delete enviados[f];
if (!prueba && ok) fs.writeFileSync(ENV_PATH, JSON.stringify(enviados, null, 2) + "\n");
