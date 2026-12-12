// GoalWatch Live server: no dependencies, Node 18+.  Run: API_KEY=xxx node server.js
const http = require('http'), fs = require('fs'), path = require('path');
const PORT = process.env.PORT || 3000;
const KEY = process.env.API_KEY || '';
const POLL = +(process.env.POLL_SECONDS || 60) * 1000;
const STATS_TOP = +(process.env.STATS_TOP || 0);
const API = 'https://v3.football.api-sports.io';
const cache = new Map();

async function api(p, ttl) {
  const c = cache.get(p);
  if (c && Date.now() - c.t < ttl) return c.v;
  const r = await fetch(API + p, { headers: { 'x-apisports-key': KEY } });
  if (!r.ok) throw new Error('API HTTP ' + r.status);
  const j = await r.json();
  const e = j.errors;
  if (e && !Array.isArray(e) && Object.keys(e).length) throw new Error(JSON.stringify(e));
  cache.set(p, { t: Date.now(), v: j });
  return j;
}

// ---- goal-chance model (transparent heuristic, not a guarantee) ----
function chance(m) {
  const e = Math.max(m.min || 1, 1), g = m.gh + m.ga;
  let r = (g + 0.03 * 20) / (e + 20);                       // goals/min, shrunk to a 2.7 goals/90 prior
  if (m.stats) {
    const s = m.stats, sum = a => a[0] + a[1];
    const sr = (sum(s.sot) * .08 + sum(s.shots) * .02 + sum(s.corners) * .015) / Math.max(e, 10) * 2.1;
    r = .5 * r + .5 * sr;                                    // blend with pressure from shots/corners
  }
  if (m.min >= 75) r *= 1.15;                                // late-game push
  if (m.red) r *= 1.1;                                       // red card opens the game
  r = Math.min(Math.max(r, .005), .12);
  let nh = .5;
  if (m.stats) {
    const s = m.stats, h = s.sot[0] * 3 + s.shots[0] + s.corners[0], a = s.sot[1] * 3 + s.shots[1] + s.corners[1];
    nh = (h + 1) / (h + a + 2);
  } else if (m.gh < m.ga) nh = .55; else if (m.gh > m.ga) nh = .45;
  return { p5: 1 - Math.exp(-5 * r), p10: 1 - Math.exp(-10 * r), nh };
}
function finish(m) {
  const c = chance(m), live = ['1H', '2H', 'ET'].includes(m.status);
  return { id: m.id, league: m.league, country: m.country, home: m.home, away: m.away, gh: m.gh, ga: m.ga,
    min: m.min, status: m.status, p5: live ? c.p5 : null, p10: live ? c.p10 : null, nh: c.nh, stats: m.stats || null };
}
function parseStats(r) {
  if (!r || r.length < 2) return null;
  const v = (t, ty) => { const x = t.statistics.find(s => s.type === ty); return Number(x && x.value) || 0; };
  const pair = ty => [v(r[0], ty), v(r[1], ty)];
  return { sot: pair('Shots on Goal'), shots: pair('Total Shots'), corners: pair('Corner Kicks') };
}

// ---- demo mode (used when API_KEY is empty) ----
const MOCK = [['Red Lions','Blue Hawks','Premier League'],['Gold Bulls','Green Owls','La Liga'],['Iron Wolves','Sun Eagles','Serie A'],
  ['North Stars','Sea Sharks','Bundesliga'],['Sky Foxes','Stone Bears','Ligue 1']].map((x, i) => ({ id: 9000 + i, home: x[0], away: x[1],
  league: x[2], country: 'Demo', gh: 0, ga: 0, min: 10 + i * 14, status: '1H', red: 0, stats: { sot: [0, 0], shots: [0, 0], corners: [0, 0] } }));
if (!KEY) setInterval(() => MOCK.forEach(m => {
  if (m.min < 90) m.min++; else { m.min = 1; m.gh = m.ga = 0; m.stats = { sot: [0, 0], shots: [0, 0], corners: [0, 0] }; }
  m.status = m.min > 45 ? '2H' : '1H';
  const side = () => Math.random() < .5 ? 0 : 1;
  if (Math.random() < .4) m.stats.sot[side()]++;
  if (Math.random() < .6) m.stats.shots[side()]++;
  if (Math.random() < .3) m.stats.corners[side()]++;
  if (Math.random() < .03) side() ? m.ga++ : m.gh++;
}), 3000);

async function getLive() {
  if (!KEY) return { mock: true, matches: MOCK.map(finish) };
  const j = await api('/fixtures?live=all', POLL);
  const done = ['FT', 'AET', 'PEN', 'PST', 'CANC', 'ABD', 'AWD', 'WO'];
  const ms = j.response.map(f => ({
    id: f.fixture.id, league: f.league.name, country: f.league.country, home: f.teams.home.name, away: f.teams.away.name,
    gh: f.goals.home || 0, ga: f.goals.away || 0, min: f.fixture.status.elapsed || 1, status: f.fixture.status.short,
    red: (f.events || []).filter(e => e.type === 'Card' && e.detail === 'Red Card').length, stats: null
  })).filter(m => !done.includes(m.status));
  if (STATS_TOP > 0) {
    const top = ms.filter(m => m.status === '1H' || m.status === '2H').sort((a, b) => chance(b).p10 - chance(a).p10).slice(0, STATS_TOP);
    await Promise.all(top.map(async m => {
      try { m.stats = parseStats((await api('/fixtures/statistics?fixture=' + m.id, 90000)).response); } catch (e) {}
    }));
  }
  return { mock: false, matches: ms.map(finish) };
}
async function getUpcoming() {
  if (!KEY) return [0, 1, 2, 3].map(i => ({ id: 8000 + i, league: MOCK[i].league, country: 'Demo', home: MOCK[i].home, away: MOCK[i].away, time: new Date(Date.now() + (i + 1) * 3600e3).toISOString() }));
  const d = new Date().toISOString().slice(0, 10);
  const j = await api('/fixtures?date=' + d, 600000);
  return j.response.filter(f => f.fixture.status.short === 'NS').map(f => ({ id: f.fixture.id, league: f.league.name, country: f.league.country,
    home: f.teams.home.name, away: f.teams.away.name, time: f.fixture.date }));
}
async function getPredict(id) {
  if (!KEY) { const h = 20 + (id * 37) % 45, d = 20 + (id * 11) % 15; return { home: h, draw: d, away: 100 - h - d, advice: 'Demo prediction' }; }
  const j = await api('/predictions?fixture=' + id, 3600e3), p = j.response[0] && j.response[0].predictions;
  if (!p) return null;
  return { home: parseFloat(p.percent.home), draw: parseFloat(p.percent.draw), away: parseFloat(p.percent.away), advice: p.advice || '' };
}

const send = (res, code, body, type = 'application/json') => { res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store' }); res.end(type === 'application/json' ? JSON.stringify(body) : body); };
http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x');
  try {
    if (u.pathname === '/api/live') { const r = await getLive(); return send(res, 200, { ...r, updated: Date.now() }); }
    if (u.pathname === '/api/upcoming') return send(res, 200, await getUpcoming());
    if (u.pathname === '/api/predict') return send(res, 200, await getPredict(+u.searchParams.get('id')));
    if (u.pathname === '/' || u.pathname === '/index.html') return send(res, 200, fs.readFileSync(path.join(__dirname, 'index.html')), 'text/html; charset=utf-8');
    send(res, 404, { error: 'not found' });
  } catch (e) { send(res, 500, { error: String(e.message || e) }); }
}).listen(PORT, () => console.log('GoalWatch running on http://localhost:' + PORT + (KEY ? '' : '  (DEMO mode: set API_KEY for real data)')));

// ---- Telegram alerts (optional): set TELEGRAM_TOKEN to enable ----
const TG = process.env.TELEGRAM_TOKEN || '';
const THR = +(process.env.ALERT_THRESHOLD || 0.45);
const subs = new Set((process.env.TELEGRAM_CHAT_ID || '').split(',').map(s => s.trim()).filter(Boolean));
const tgSeen = {}, tgLast = {};
async function tg(method, body) {
  const r = await fetch('https://api.telegram.org/bot' + TG + '/' + method, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  return r.json();
}
const say = (chat, text) => tg('sendMessage', { chat_id: chat, text }).catch(() => {});
const pct = x => Math.round(x * 100) + '%';
function line(m) {
  const who = m.nh >= .5 ? m.home : m.away, p = m.nh >= .5 ? m.nh : 1 - m.nh;
  return `🔥 ${who} likely to score next (${pct(p)})\n${m.home} ${m.gh}-${m.ga} ${m.away} · ${m.min}′ · ${m.league}\nGoal chance: ${pct(m.p5)} in 5 min · ${pct(m.p10)} in 10 min`;
}
async function alertCycle() {
  if (!TG || !subs.size) return;                       // no subscribers = no API calls used
  try {
    const { matches } = await getLive();
    for (const m of matches) {
      const tot = m.gh + m.ga, prev = tgSeen[m.id];
      tgSeen[m.id] = tot;
      if (prev !== undefined && tot > prev) for (const c of subs) say(c, `⚽ GOAL! ${m.home} ${m.gh}-${m.ga} ${m.away} (${m.min}′)`);
    }
    const hot = matches.filter(m => m.p10 != null && m.p10 >= THR && Date.now() - (tgLast[m.id] || 0) > 10 * 60000)
      .sort((a, b) => b.p10 - a.p10).slice(0, 3);
    for (const m of hot) { tgLast[m.id] = Date.now(); for (const c of subs) say(c, line(m)); }
  } catch (e) { console.log('alert error', e.message); }
}
let tgOffset = 0;
async function tgLoop() {
  for (;;) {
    try {
      const j = await tg('getUpdates', { offset: tgOffset, timeout: 25 });
      for (const u of j.result || []) {
        tgOffset = u.update_id + 1;
        const m = u.message; if (!m || !m.text) continue;
        const id = String(m.chat.id), t = m.text.trim().toLowerCase();
        if (t.startsWith('/start')) { subs.add(id); say(id, `✅ Connected. You will get goal alerts here.\nYour chat id: ${id}\nTo keep it after restarts, add TELEGRAM_CHAT_ID=${id} in Render → Environment.\nCommands: /top = hottest matches now, /stop = stop alerts`); }
        else if (t.startsWith('/stop')) { subs.delete(id); say(id, '🔕 Alerts stopped. Send /start to turn them on again.'); }
        else if (t.startsWith('/top')) {
          const { matches } = await getLive();
          const top = matches.filter(x => x.p10 != null).sort((a, b) => b.p10 - a.p10).slice(0, 5);
          say(id, top.length ? top.map(line).join('\n\n') : 'No live matches right now.');
        }
      }
    } catch (e) { await new Promise(r => setTimeout(r, 5000)); }
  }
}
if (TG) { console.log('Telegram alerts ON (threshold ' + pct(THR) + ')'); tgLoop(); setInterval(alertCycle, POLL); setTimeout(alertCycle, 5000); }
