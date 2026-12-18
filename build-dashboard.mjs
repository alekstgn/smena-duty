// dashboard.html builder: собирает snapshots/, runs.jsonl, state.json, report.md
// в автономный HTML (данные встроены, открывается без сети). Подпись: «Снимок отчёта».
import fs from "node:fs";
import path from "node:path";

const BASE = "C:/Users/Алексей/myai/openai_lessons/lesson-11-cdav02-duty/homework/Смена";
const snapDir = path.join(BASE, "snapshots");
const snaps = fs.readdirSync(snapDir).filter((f) => f.endsWith(".json")).map((f) => ({
  file: f, ...JSON.parse(fs.readFileSync(path.join(snapDir, f), "utf8")),
})).sort((a, b) => (a.checked_at < b.checked_at ? -1 : 1));
const runs = fs.existsSync(path.join(BASE, "runs.jsonl"))
  ? fs.readFileSync(path.join(BASE, "runs.jsonl"), "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l))
  : [];
const state = JSON.parse(fs.readFileSync(path.join(BASE, "state.json"), "utf8"));
const report = fs.readFileSync(path.join(BASE, "..", "report.md"), "utf8");

const data = {
  generated_at: new Date().toISOString(),
  sources: ["Маяк", "Пункт", "Сосны"],
  snapshots: snaps,
  runs,
  lastSuccessful: state.lastSuccessful,
  report_excerpt: report.split("## Следующее действие")[0].slice(0, 1500),
};

const html = `<!doctype html>
<html lang="ru">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Панель дежурного «Смена» — снимок отчёта</title>
<style>
:root{--bg:#141821;--p:#1d222c;--l:#2c333f;--t:#e9edf2;--m:#9aa4b2;--g:#7ee2a8;--a:#ffc86b;--r:#ff9d9d;--b:#8ab8ff}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--t);font:15px/1.5 "Segoe UI",system-ui,sans-serif}
header{padding:22px 26px;border-bottom:1px solid var(--l)}
h1{margin:0 0 6px;font-size:21px}h2{font-size:16px;margin:22px 0 8px}
.sub{color:var(--m);font-size:13px}
main{padding:18px 26px 30px}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:14px}
.card{background:var(--p);border:1px solid var(--l);border-radius:12px;padding:14px 16px}
.card .k{color:var(--m);font-size:12.5px}.card .v{font-size:24px;font-weight:600;margin-top:4px}
table{width:100%;border-collapse:collapse;font-size:14px}
th,td{text-align:left;padding:8px 10px;border-bottom:1px solid var(--l)}
th{color:var(--m);font-size:12.5px}
select{background:var(--p);color:var(--t);border:1px solid var(--l);border-radius:8px;padding:6px 10px;font:inherit}
.evt{padding:8px 12px;border-radius:8px;background:var(--p);border:1px solid var(--l);margin:6px 0;font-size:13.5px}
.ok{color:var(--g)}.warn{color:var(--a)}.err{color:var(--r)}
.note{color:var(--m);font-size:12.5px;margin-top:14px}
canvas{max-width:100%}
@media(max-width:700px){.grid{grid-template-columns:1fr 1fr}}
</style>
</head>
<body>
<header>
<h1>Панель дежурного «Смена»</h1>
<div class="sub">Снимок отчёта, не мониторинг в реальном времени · данные встроены в файл</div>
</header>
<main>
<div class="grid">
<div class="card"><div class="k">Источников в последней проверке</div><div class="v" id="k-src"></div></div>
<div class="card"><div class="k">Запусков в журнале</div><div class="v" id="k-runs"></div></div>
<div class="card"><div class="k">Значимых событий</div><div class="v" id="k-evt"></div></div>
<div class="card"><div class="k">Последняя проверка</div><div class="v" style="font-size:15px" id="k-time"></div></div>
</div>

<h2>Значимые события (по правилу ≥10% или доступность)</h2>
<div id="events"></div>

<h2>История цен (успешные наблюдения)</h2>
<div style="display:flex;gap:12px;align-items:center;margin:8px 0"><label>Источник: <select id="src"></select></label></div>
<canvas id="chart" width="640" height="220"></canvas>

<h2>Журнал запусков</h2>
<table id="runs"><thead><tr><th>Запуск</th><th>Фаза</th><th>Время</th><th>Источники</th><th>События</th></tr></thead><tbody></tbody></table>

<h2>Отчёт дежурного (фрагмент)</h2>
<pre id="report" style="white-space:pre-wrap;background:var(--p);border:1px solid var(--l);border-radius:10px;padding:14px;font-size:13px"></pre>

<div class="note">Снимок отчёта, не мониторинг в реальном времени. Данные встроены при сборке панели; обновление — повторный запуск дежурного и пересборка.</div>
</main>
<script>
const DATA = __DATA_PLACEHOLDER__;
const snaps = DATA.snapshots || [];
document.getElementById('k-src').textContent = (snaps.length ? snaps[snaps.length-1].observations.length : 0) + ' / 3';
document.getElementById('k-runs').textContent = (DATA.runs || []).length;
const evts = [];
(DATA.runs || []).forEach(r => (r.events || []).forEach(e => { if (e.type && e.type !== 'baseline') evts.push({run: r.run_id, ...e}); }));
document.getElementById('k-evt').textContent = evts.length;
document.getElementById('k-time').textContent = snaps.length ? snaps[snaps.length-1].checked_at.replace('T',' ').slice(0,16) + ' UTC' : '—';
const evBox = document.getElementById('events');
(evts.length ? evts : [{run:'—', type:'нет событий', note:''}]).forEach(e => {
  const d = document.createElement('div'); d.className = 'evt';
  d.innerHTML = '<b>' + e.run + '</b> — ' + (e.type || '') + (e.note ? ': ' + e.note : '') + (e.was !== undefined ? ' (' + e.was + ' → ' + (e.now !== undefined ? e.now : '?') + ')' : '');
  evBox.appendChild(d);
});
const tb = document.querySelector('#runs tbody');
(DATA.runs || []).forEach(r => {
  const tr = document.createElement('tr');
  tr.innerHTML = '<td>' + r.run_id + '</td><td>' + (r.phase || '') + '</td><td>' + r.checked_at.replace('T',' ').slice(0,16) + ' UTC</td><td>' + r.sources_ok + '/' + r.sources_total + '</td><td>' + (r.events || 0) + '</td>';
  tb.appendChild(tr);
});
document.getElementById('report').textContent = DATA.report_excerpt || '';

const sel = document.getElementById('src');
const ids = [];
snaps.forEach(s => s.observations.forEach(o => { if (!ids.includes(o.id)) ids.push(o.id); }));
ids.forEach(id => { const o = document.createElement('option'); o.value = id; o.textContent = id; sel.appendChild(o); });
sel.value = ids[0];
function drawChart() {
  const id = sel.value;
  const pts = [];
  snaps.forEach(s => s.observations.filter(o => o.id === id && o.price !== null).forEach(o => pts.push({ t: s.checked_at.slice(5,16).replace('T',' '), p: o.price })));
  const c = document.getElementById('chart'), ctx = c.getContext('2d');
  ctx.clearRect(0, 0, c.width, c.height);
  if (!pts.length) { ctx.fillStyle = '#9aa4b2'; ctx.fillText('Нет успешных наблюдений цены', 10, 30); return; }
  const max = Math.max(...pts.map(p => p.p)) * 1.1, min = Math.min(...pts.map(p => p.p)) * 0.9;
  ctx.strokeStyle = '#2c333f'; ctx.beginPath(); ctx.moveTo(40, 10); ctx.lineTo(40, 190); ctx.lineTo(620, 190); ctx.stroke();
  ctx.fillStyle = '#7ee2a8'; ctx.font = '12px sans-serif';
  pts.forEach((p, i) => {
    const x = 50 + i * (560 / Math.max(1, pts.length - 1 || 1));
    const y = 180 - ((p.p - min) / (max - min || 1)) * 160;
    ctx.beginPath(); ctx.arc(x, y, 5, 0, 7); ctx.fill();
    ctx.fillText(p.p + ' ₽', x - 18, y - 10);
    ctx.fillStyle = '#9aa4b2'; ctx.fillText(p.t, x - 24, 205); ctx.fillStyle = '#7ee2a8';
  });
}
sel.addEventListener('change', drawChart);
drawChart();
</script>
</body>
</html>
`;
fs.writeFileSync(path.join(BASE, "..", "dashboard.html"), html.replace("__DATA_PLACEHOLDER__", JSON.stringify(data)), "utf8");
console.log("dashboard.html собран: снимков", snaps.length, ", запусков", runs.length);
