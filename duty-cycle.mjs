// Дежурный «Смена» — цикл наблюдения: HTTP-наблюдение страниц из sources.csv,
// снимок, сравнение с последним успешным наблюдением (state.json), журнал.
// Правила значимости — из rules.md: изменение цены ≥10% или изменение available.
// Чтение current.json/scenarios НЕ выполняется: наблюдение — только открытые страницы.
import fs from "node:fs";
import path from "node:path";

const BASE = "C:/Users/Алексей/myai/openai_lessons/lesson-11-cdav02-duty/homework/Смена";
const runId = "run-" + new Date().toISOString().replace(/[-:T]/g, "").slice(0, 14) + "-" + Math.random().toString(36).slice(2, 6);
const phase = process.argv[2] || "baseline"; // метка фазы для журнала

const sources = fs.readFileSync(path.join(BASE, "sources.csv"), "utf8")
  .split(/\r?\n/).filter((l) => l && !l.startsWith("id,"))
  .map((l) => { const [id, name, url, unit, currency] = l.split(","); return { id, name, url, unit, currency }; });

const statePath = path.join(BASE, "state.json");
const state = fs.existsSync(statePath)
  ? JSON.parse(fs.readFileSync(statePath, "utf8"))
  : { lastSuccessful: {} };

const snapDir = path.join(BASE, "snapshots");
fs.mkdirSync(snapDir, { recursive: true });

const urlReplacements = { "день": "", };
function parsePage(html, id) {
  // наблюдение видимых значений страницы (учебный сайт отдаёт статичный HTML)
  const name = (html.match(/<h2>([^<]+)<\/h2>/) || [])[1] || null;
  const price = (html.match(/<strong>([\d\s]+)<\/strong>/) || [])[1];
  const unavailable = html.includes("Источник недоступен") || html.includes("Тариф временно недоступен");
  const availNo = html.includes("Мест нет");
  const availYes = html.includes("Места есть");
  const priceNum = price ? parseInt(price.replace(/\s/g, ""), 10) : null;
  return {
    id,
    name,
    status: unavailable ? "unavailable" : "ok",
    price: unavailable ? null : priceNum,
    currency: priceNum !== null ? "RUB" : null,
    unit: priceNum !== null ? "день" : null,
    available: unavailable ? null : (availNo ? false : (availYes ? true : null)),
    evidence: (html.match(/<strong>[^<]+<\/strong> <span>[^<]+<\/span>/) || [null])[0]
      || (html.match(/<p>[^<]*₽[^<]*<\/p>/) || [null])[0]
      || (unavailable ? "Тариф временно недоступен" : null),
  };
}

const observations = [];
for (const s of sources) {
  try {
    const r = await fetch(s.url, { headers: { "Cache-Control": "no-cache" } });
    const html = await r.text();
    const obs = parsePage(html, s.id);
    observations.push({
      id: s.id, name: obs.name || s.name, url: s.url,
      checked_at: new Date().toISOString(),
      status: obs.status,
      price: obs.price, currency: obs.currency, unit: obs.unit || s.unit,
      available: obs.available,
      evidence: obs.evidence || null,
      http_status: r.status,
    });
  } catch (e) {
    observations.push({ id: s.id, name: s.name, url: s.url, checked_at: new Date().toISOString(), status: "unavailable", price: null, currency: s.currency || "RUB", unit: s.unit || "день", available: null, evidence: "Ошибка чтения страницы: " + String(e).slice(0, 80), http_status: 0 });
  }
}

// сравнение с последним успешным наблюдением по правилам rules.md
const events = [];
for (const o of observations) {
  if (o.status !== "ok") { events.push({ id: o.id, type: "unavailable", note: "источник недоступен — вручную проверить" }); continue; }
  const prev = state.lastSuccessful[o.id];
  if (!prev) { events.push({ id: o.id, type: "baseline", note: "точка отсчёта" }); continue; }
  if (prev.price === null || o.price === null) { events.push({ id: o.id, type: "manual_check", note: "сравнение цен требует ручной проверки (нулевая/отсутствующая старая или новая цена)" }); continue; }
  const pct = ((o.price - prev.price) / prev.price) * 100;
  const availChanged = prev.available !== o.available;
  if (Math.abs(pct) >= 10) events.push({ id: o.id, type: "price_change", pct: Math.round(pct * 100) / 100, was: prev.price, now: o.price, note: "изменение цены ≥10%" });
  else if (availChanged) events.push({ id: o.id, type: "availability_change", was: prev.available, now: o.available, note: "изменение доступности мест" });
}

// снимок и журнал
const snapshot = { run_id: runId, phase, checked_at: new Date().toISOString(), observations };
fs.writeFileSync(path.join(snapDir, runId + ".json"), JSON.stringify(snapshot, null, 2));
const runsPath = path.join(BASE, "runs.jsonl");
fs.appendFileSync(runsPath, JSON.stringify({ run_id: runId, phase, checked_at: snapshot.checked_at, sources_ok: observations.filter((o) => o.status === "ok").length, sources_total: observations.length, events: events.filter((e) => e.type !== "baseline").length }) + "\n");

// state.json — только для успешно прочитанных источников
for (const o of observations) {
  if (o.status !== "ok") continue;
  state.lastSuccessful[o.id] = { price: o.price, currency: o.currency, unit: o.unit, available: o.available, checked_at: o.checked_at, run_id: runId };
}
fs.writeFileSync(statePath, JSON.stringify(state, null, 2));

console.log(JSON.stringify({ runId, phase, observations, events }, null, 1));
process.exit(0);
