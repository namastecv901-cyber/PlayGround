'use strict';
/* ============================================================
   نظام محلل العملات الرقمية — Crypto Analyst Desk
   محاكاة سوق + مختبر مؤشرات + لعبة توقع وتداول
   ============================================================ */

/* ---------- helpers ---------- */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const rand = (a, b) => a + Math.random() * (b - a);
function randn() {
  let u = 0, v = 0;
  while (!u) u = Math.random();
  while (!v) v = Math.random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}
/* يعزل الأرقام والإشارات داخل نص عربي (RTL) عبر محددات يونيكود للاتجاه */
const iso = s => '\u2066' + s + '\u2069';
const rawN = (n, d = 2) => Number(n).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
const fmtN = (n, d = 2) => iso((Number(n) < 0 ? '-' : '') + rawN(Math.abs(Number(n)), d));
const usd = (n, d = 2) => iso((n < 0 ? '-' : '') + '$' + rawN(Math.abs(n), d));
const fmtCash = (n, d = 0) => iso((n >= 0 ? '+' : '-') + '$' + rawN(Math.abs(n), d));
const dec = p => p >= 1000 ? 2 : p >= 10 ? 2 : p >= 1 ? 3 : p >= 0.01 ? 4 : 5;
const fmtP = p => iso('$' + rawN(p, dec(p)));
const fmtPct = (v, d = 2) => iso((v >= 0 ? '+' : '-') + rawN(Math.abs(v), d) + '%');
const fmtVol = v => iso(v >= 1e6 ? rawN(v / 1e6, 1) + 'M' : v >= 1e3 ? rawN(v / 1e3, 1) + 'K' : rawN(v, 0));
const aColor = v => v >= 0 ? 'var(--up)' : 'var(--dn)';

const ASSETS = [
  { sym: 'BTC',  ar: 'بيتكوين',  unit: '₿', color: '#f7931a', p0: 67400, vol: 0.30, vbase: 1.0 },
  { sym: 'ETH',  ar: 'إيثيريوم', unit: 'Ξ', color: '#8b9dff', p0: 3520,  vol: 0.40, vbase: 1.6 },
  { sym: 'SOL',  ar: 'سولانا',   unit: '◎', color: '#b779ff', p0: 168,   vol: 0.58, vbase: 2.0 },
  { sym: 'BNB',  ar: 'بي إن بي', unit: 'B', color: '#f5c451', p0: 594,   vol: 0.35, vbase: 1.4 },
  { sym: 'XRP',  ar: 'ريبل',     unit: 'X', color: '#43d9ff', p0: 0.62,  vol: 0.50, vbase: 2.4 },
  { sym: 'DOGE', ar: 'دوجكوين',  unit: 'Ð', color: '#d6b75a', p0: 0.145, vol: 0.70, vbase: 3.0 }
];
const A = Object.fromEntries(ASSETS.map(a => [a.sym, a]));
const INTERVAL = 4; // ثواني لكل شمعة
const CANDLE_LIMIT = 140;

const LEVELS = [0, 100, 260, 480, 780, 1180, 1680, 2300, 3050, 3950, 5000, 6300, 7900];
const RANKS = ['متدرب غرفة التحليل', 'محلل مبتدئ', 'محلل أسواق', 'محلل أول', 'خبير فني', 'مدير مخاطر', 'كبير المحللين', 'أسطورة السوق'];

const TIPS = [
  'لا تتداول ضد الترند. انتظر تأكيد EMA + MACD قبل أي دخول، وحدد الوقف قبل الهدف.',
  'التشبع الشرائي ليس إشارة بيع فورية — السعر قد يبقى متشبعاً طويلاً. انتظر انعكاس الزخم.',
  'الحجم هو وقود الحركة. اختراق بدون حجم غالباً فخ.',
  'أفضل الصفقات تأتي عندما يتفق السعر والمؤشرات والحجم — لا تعتمد على مؤشر واحد.',
  'حدد خسارتك القصوى قبل الدخول. المحلل المحترف يخطط للخسارة كما يخطط للربح.',
  'الشمعة المغلقة أهم من الشمعة الجارية. لا تتسرع قبل الإغلاق.',
  'الأسواق تميل للعرض الجانبي أكثر من الترند. أحياناً أفضل صفقة هي عدم الدخول.',
  'كل خسارة معلومة. سجّل السبب وراجع قرارك بدل مطاردة السعر.'
];

/* ---------- state ---------- */
const KEY = 'crypto_analyst_desk_v1';

function defaultState() {
  return {
    v: 1, xp: 0, cash: 10000,
    positions: {}, history: [], predLog: [],
    claimed: [], ach: [], equity: [],
    counters: { opened: 0, closed: 0, wins: 0, realized: 0, preds: 0, correct: 0, streak: 0, best: 0, stopUsed: 0, viewed: [], traded: [] },
    settings: { ema: true, bb: false, vol: true, mute: false },
    tipIdx: 0, seen: false
  };
}

function loadState() {
  const d = defaultState();
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return d;
    const s = JSON.parse(raw);
    if (!s || typeof s !== 'object') return d;
    const out = { ...d, ...s };
    out.counters = { ...d.counters, ...(s.counters || {}) };
    out.settings = { ...d.settings, ...(s.settings || {}) };
    out.positions = (s.positions && typeof s.positions === 'object') ? s.positions : {};
    out.history = Array.isArray(s.history) ? s.history.slice(0, 60) : [];
    out.predLog = Array.isArray(s.predLog) ? s.predLog.slice(0, 12) : [];
    out.claimed = Array.isArray(s.claimed) ? s.claimed : [];
    out.ach = Array.isArray(s.ach) ? s.ach : [];
    out.equity = Array.isArray(s.equity) ? s.equity.slice(-90) : [];
    out.cash = Number.isFinite(out.cash) ? out.cash : 10000;
    out.xp = Number.isFinite(out.xp) ? out.xp : 0;
    out.counters.realized = Number.isFinite(out.counters.realized) ? out.counters.realized : 0;
    out.counters.viewed = Array.isArray(out.counters.viewed) ? out.counters.viewed : [];
    out.counters.traded = Array.isArray(out.counters.traded) ? out.counters.traded : [];
    return out;
  } catch (e) { return d; }
}

let S = loadState();
let skipSave = false;
let selected = 'BTC';
let activeTab = 'market';
let activePred = null;
let hoverIdx = null;
let chartGeo = null;
let predDraft = { dir: 'up', conf: 3 };
let mk = {};
let tickN = 0;
let actx = null;
let lastPortfolioDraw = 0;

function save() {
  if (skipSave) return;
  try {
    if (mk && Object.keys(mk).length) {
      S.lastPrices = {};
      ASSETS.forEach(a => { if (mk[a.sym]) S.lastPrices[a.sym] = mk[a.sym].price; });
    }
    localStorage.setItem(KEY, JSON.stringify(S));
  } catch (e) { /* ignore */ }
}

function hardReset() {
  skipSave = true;
  try { localStorage.removeItem(KEY); } catch (e) { /* ignore */ }
  location.reload();
}
window.hardReset = hardReset;

function equity() {
  let v = S.cash;
  for (const sym in S.positions) {
    const p = S.positions[sym], m = mk[sym];
    if (p && m) v += p.qty * m.price;
  }
  return v;
}

/* ---------- levels ---------- */
function levelInfo(xp = S.xp) {
  let lvl = 1;
  for (let i = 0; i < LEVELS.length; i++) if (xp >= LEVELS[i]) lvl = i + 1;
  const cur = LEVELS[lvl - 1] ?? 0;
  const next = LEVELS[lvl] ?? (LEVELS[LEVELS.length - 1] + 1500);
  return { lvl, cur, next, rank: RANKS[Math.min(RANKS.length - 1, lvl - 1)] };
}

function addXp(n, silent = false) {
  if (!n) return;
  const before = levelInfo().lvl;
  S.xp = Math.max(0, S.xp + Math.round(n));
  const after = levelInfo().lvl;
  if (after > before) {
    toast(`ترقية! المستوى ${after} — ${levelInfo().rank}`, 'level', '🏆');
    confetti();
    sfx('level');
    checkAch();
  } else if (!silent) {
    sfx('xp');
  }
  save();
  renderHeader();
}

function addCash(n) {
  S.cash = Math.max(0, S.cash + n);
  save();
  renderHeader();
}

/* ---------- missions / achievements ---------- */
const MISSIONS = [
  { id: 'open1',   icon: '🛒', title: 'أول خطوة',       desc: 'افتح صفقة شراء واحدة',            target: 1,   metric: 'opened',   xp: 50,  cash: 50 },
  { id: 'profit1', icon: '💰', title: 'طعم الربح',       desc: 'أغلق صفقة على ربح',               target: 1,   metric: 'wins',     xp: 90,  cash: 100 },
  { id: 'pred3',   icon: '🎯', title: 'عين ثاقبة',       desc: '٣ توقعات صحيحة للاتجاه',          target: 3,   metric: 'correct',  xp: 120, cash: 120 },
  { id: 'streak3', icon: '🔥', title: 'سلسلة ساخنة',     desc: '٣ توقعات صحيحة متتالية',          target: 3,   metric: 'best',     xp: 150, cash: 150 },
  { id: 'coins3',  icon: '🧭', title: 'جولة السوق',      desc: 'افتح التحليل على ٣ عملات مختلفة', target: 3,   metric: 'viewed',   xp: 80,  cash: 60 },
  { id: 'trades10',icon: '📚', title: 'معدن الخبرة',     desc: 'أغلق ١٠ صفقات',                   target: 10,  metric: 'closed',   xp: 200, cash: 200 },
  { id: 'stop1',   icon: '🛡️', title: 'درع الحماية',     desc: 'نفّذ وقف خسارة مرة واحدة',        target: 1,   metric: 'stopUsed', xp: 100, cash: 80 },
  { id: 'profit200',icon:'📈', title: 'أداء البنك',      desc: 'حقق ٢٠٠$ أرباحاً محققة',          target: 200, metric: 'realized', xp: 250, cash: 250 },
  { id: 'lvl4',    icon: '⭐', title: 'محلل أول',        desc: 'اصل إلى المستوى الرابع',          target: 4,   metric: 'level',    xp: 0,   cash: 300 }
];

const ACHS = [
  { id: 'first',   icon: '🐣', name: 'البداية',      desc: 'أول صفقة',            test: () => S.counters.opened >= 1 },
  { id: 'profit',  icon: '💵', name: 'أول ربح',      desc: 'صفقة رابحة',           test: () => S.counters.wins >= 1 },
  { id: 'streak3', icon: '🔥', name: 'سلسلة ٣',      desc: '٣ توقعات متتالية',     test: () => S.counters.best >= 3 },
  { id: 'streak5', icon: '⚡', name: 'سلسلة ٥',      desc: '٥ توقعات متتالية',     test: () => S.counters.best >= 5 },
  { id: 'acc60',   icon: '🦅', name: 'عين الصقر',    desc: 'دقة ٦٠٪ بعد ١٠ توقعات', test: () => S.counters.preds >= 10 && S.counters.correct / S.counters.preds >= 0.6 },
  { id: 'level5',  icon: '🎖️', name: 'خبير فني',     desc: 'المستوى الخامس',       test: () => levelInfo().lvl >= 5 },
  { id: 'capital', icon: '💎', name: 'رأس مال ١٢K',  desc: 'قيمة ١٢٫٠٠٠$',         test: () => equity() >= 12000 },
  { id: 'trades10',icon: '📚', name: 'محلل ميداني',   desc: '١٠ صفقات مغلقة',       test: () => S.counters.closed >= 10 },
  { id: 'diverse', icon: '🌐', name: 'متنوع',        desc: 'تداول ٤ عملات',         test: () => S.counters.traded.length >= 4 },
  { id: 'stop1',   icon: '🛡️', name: 'منضبط',        desc: 'استخدم وقف خسارة',      test: () => S.counters.stopUsed >= 1 }
];

function missionValue(metric) {
  switch (metric) {
    case 'opened': return S.counters.opened;
    case 'closed': return S.counters.closed;
    case 'wins': return S.counters.wins;
    case 'correct': return S.counters.correct;
    case 'best': return S.counters.best;
    case 'viewed': return S.counters.viewed.length;
    case 'traded': return S.counters.traded.length;
    case 'stopUsed': return S.counters.stopUsed;
    case 'realized': return Math.max(0, S.counters.realized);
    case 'level': return levelInfo().lvl;
    case 'preds': return S.counters.preds;
    case 'equity': return equity();
    default: return 0;
  }
}

function missionDone(m) { return missionValue(m.metric) >= m.target; }

function claimMission(id) {
  const m = MISSIONS.find(x => x.id === id);
  if (!m || S.claimed.includes(id) || !missionDone(m)) return;
  S.claimed.push(id);
  addCash(m.cash);
  addXp(m.xp, true);
  toast(`تم استلام مكافأة «${m.title}»: ${iso('+' + m.xp + ' XP')} · ${fmtCash(m.cash)}`, 'ach', '🎁');
  sfx('reward');
  checkAch();
  renderMissions();
  save();
}

function checkAch() {
  let changed = false;
  for (const a of ACHS) {
    if (S.ach.includes(a.id)) continue;
    let ok = false;
    try { ok = a.test(); } catch (e) { ok = false; }
    if (ok) {
      S.ach.push(a.id);
      changed = true;
      toast(`وسام جديد: ${a.name} ${a.icon}`, 'ach', '🏅');
      sfx('ach');
      confetti(14);
    }
  }
  if (changed) { renderMissions(); save(); }
}

/* ============================================================
   Market simulation
   ============================================================ */
function initMarkets() {
  mk = {};
  ASSETS.forEach(a => {
    const candles = [];
    const anchor = (S.lastPrices && Number.isFinite(S.lastPrices[a.sym])) ? S.lastPrices[a.sym] : a.p0;
    let price = anchor * rand(0.985, 1.015);
    let drift = (Math.random() - 0.48) * 0.30;
    let volM = rand(0.8, 1.35);
    let left = 8 + Math.floor(Math.random() * 12);
    const now = Date.now();
    for (let i = 0; i < 110; i++) {
      const o = i ? candles[i - 1].c : price;
      const ch = drift + randn() * a.vol * volM;
      const c = Math.max(o * (1 + ch / 100), a.p0 * 0.2);
      const hi = Math.max(o, c) * (1 + Math.abs(randn()) * a.vol * volM * 0.3 / 100);
      const lo = Math.min(o, c) * (1 - Math.abs(randn()) * a.vol * volM * 0.28 / 100);
      const v = (35 + Math.random() * 65) * a.vbase * (0.7 + volM * 0.5);
      candles.push({ o, h: hi, l: lo, c, v, t: now - (110 - i) * INTERVAL * 1000 });
      left--;
      if (left <= 0) {
        drift = (Math.random() - 0.47) * 0.34;
        volM = rand(0.75, 1.45);
        left = 8 + Math.floor(Math.random() * 14);
      }
    }
    const last0 = candles[candles.length - 1];
    const factor = anchor / last0.c;
    candles.forEach(c => { c.o *= factor; c.h *= factor; c.l *= factor; c.c *= factor; });
    mk[a.sym] = { candles, price: anchor, drift, volM, left, dayOpen: candles[0].o };
  });
}

function loop() {
  tickN++;
  ASSETS.forEach(a => {
    const m = mk[a.sym];
    const movePct = (randn() * a.vol * m.volM + m.drift) / INTERVAL;
    m.price = Math.max(m.price * (1 + movePct / 100), a.p0 * 0.15);
    const cur = m.candles[m.candles.length - 1];
    cur.c = m.price;
    if (m.price > cur.h) cur.h = m.price;
    if (m.price < cur.l) cur.l = m.price;
    cur.v += (8 + Math.random() * 24) * a.vbase * m.volM;
  });
  checkStops();
  if (tickN % INTERVAL === 0) sealCandles();
  updateLive();
  if (tickN % 5 === 0) save();
}

function sealCandles() {
  ASSETS.forEach(a => {
    const m = mk[a.sym];
    const cur = m.candles[m.candles.length - 1];
    m.candles.push({ o: cur.c, h: cur.c, l: cur.c, c: cur.c, v: 0, t: Date.now() });
    if (m.candles.length > CANDLE_LIMIT) m.candles.shift();
    m.left--;
    if (m.left <= 0) {
      m.drift = (Math.random() - 0.47) * 0.38;
      m.volM = rand(0.75, 1.5);
      m.left = 8 + Math.floor(Math.random() * 14);
    }
  });
  S.equity.push({ t: Date.now(), eq: equity() });
  if (S.equity.length > 90) S.equity.shift();
  if (activePred) {
    activePred.left--;
    if (activePred.left <= 0) settlePrediction();
    else renderPredPanel();
  }
  save();
}

/* ============================================================
   Indicators
   ============================================================ */
function emaSeries(vals, p) {
  if (!vals.length) return [];
  const k = 2 / (p + 1);
  let e = vals[0];
  const out = [e];
  for (let i = 1; i < vals.length; i++) {
    e = vals[i] * k + e * (1 - k);
    out.push(e);
  }
  return out;
}

function rsiVal(closes, p = 14) {
  if (closes.length <= p) return 50;
  let g = 0, l = 0;
  for (let i = 1; i <= p; i++) {
    const d = closes[i] - closes[i - 1];
    if (d > 0) g += d; else l -= d;
  }
  let ag = g / p, al = l / p;
  for (let i = p + 1; i < closes.length; i++) {
    const d = closes[i] - closes[i - 1];
    ag = (ag * (p - 1) + Math.max(d, 0)) / p;
    al = (al * (p - 1) + Math.max(-d, 0)) / p;
  }
  return al === 0 ? 100 : 100 - 100 / (1 + ag / al);
}

function atrVal(candles, p = 14) {
  const n = candles.length;
  if (n < 2) return 0;
  let sum = 0, cnt = 0;
  for (let i = Math.max(1, n - p); i < n; i++) {
    const c = candles[i], prev = candles[i - 1].c;
    const tr = Math.max(c.h - c.l, Math.abs(c.h - prev), Math.abs(c.l - prev));
    sum += tr; cnt++;
  }
  return cnt ? sum / cnt : 0;
}

function signalOf(score) {
  if (score >= 45) return { text: 'شراء قوي', cls: 'sig-buy' };
  if (score >= 15) return { text: 'شراء', cls: 'sig-buy' };
  if (score > -15) return { text: 'محايد', cls: 'sig-mid' };
  if (score > -45) return { text: 'بيع', cls: 'sig-sell' };
  return { text: 'بيع قوي', cls: 'sig-sell' };
}

function analyze(sym) {
  const m = mk[sym];
  const cs = m.candles;
  const closes = cs.map(c => c.c);
  const price = m.price;
  const e12 = emaSeries(closes, 12), e26 = emaSeries(closes, 26), e20 = emaSeries(closes, 20);
  const ema12 = e12[e12.length - 1], ema26 = e26[e26.length - 1], ema20 = e20[e20.length - 1];
  const macdLine = closes.map((_, i) => e12[i] - e26[i]);
  const sigLine = emaSeries(macdLine, 9);
  const hist = macdLine[macdLine.length - 1] - sigLine[sigLine.length - 1];
  const rsi = rsiVal(closes, 14);
  const slice = closes.slice(-20);
  const mean = slice.reduce((s, v) => s + v, 0) / slice.length;
  const sd = Math.sqrt(slice.reduce((s, v) => s + (v - mean) ** 2, 0) / slice.length);
  const bbUp = mean + 2 * sd, bbLo = mean - 2 * sd, bbMid = mean;
  const pctB = (price - bbLo) / ((bbUp - bbLo) || 1);
  const atr = atrVal(cs, 14);
  const prevVols = cs.slice(-21, -1).map(c => c.v);
  const avgVol = prevVols.reduce((s, v) => s + v, 0) / Math.max(1, prevVols.length);
  const volRatio = avgVol > 0 ? (cs[cs.length - 2]?.v || 0) / avgVol : 1;
  const roc = closes.length > 10 ? (price / closes[closes.length - 11] - 1) * 100 : 0;

  const floor = Math.max(price * 0.0002, 1e-9);
  const trendScore = clamp((ema12 - ema26) / Math.max(atr * 0.6, floor), -1, 1);
  const pxEmaScore = clamp((price - ema20) / Math.max(atr * 0.9, floor), -1, 1);
  const macdScore = clamp(hist / Math.max(atr * 0.8, floor), -1, 1);
  let rsiScore = clamp((rsi - 50) / 25, -1, 1);
  if (rsi >= 72) rsiScore = -clamp((rsi - 68) / 14, 0, 1) * 0.8;
  if (rsi <= 28) rsiScore = clamp((32 - rsi) / 14, 0, 1) * 0.8;
  const bbScore = clamp((0.5 - pctB) * 1.6, -1, 1);
  const lastClosed = cs[cs.length - 2] || cs[cs.length - 1];
  const volDir = lastClosed.c >= lastClosed.o ? 1 : -1;
  const volScore = clamp((volRatio - 1) * 1.2, -1, 1) * volDir;
  const rocScore = clamp(roc / 3, -1, 1);

  const score = Math.round((
    trendScore * 0.22 + macdScore * 0.22 + pxEmaScore * 0.14 +
    rsiScore * 0.14 + bbScore * 0.10 + volScore * 0.09 + rocScore * 0.09
  ) * 100);

  const recent = cs.slice(-45);
  const support = Math.min(...recent.map(c => c.l));
  const resistance = Math.max(...recent.map(c => c.h));
  const sig = signalOf(score);

  return {
    sym, price, ema12, ema26, ema20, macd: macdLine[macdLine.length - 1], hist, rsi,
    bbUp, bbLo, bbMid, pctB, atr, atrPct: atr / price * 100, volRatio, roc,
    support, resistance, score, signal: sig.text, cls: sig.cls,
    comps: { trendScore, macdScore, pxEmaScore, rsiScore, bbScore, volScore, rocScore }
  };
}

/* ============================================================
   Trading
   ============================================================ */
function buySelected() {
  const amt = parseFloat($('#buyAmt').value);
  if (!Number.isFinite(amt) || amt < 50) { toast('أدخل مبلغاً لا يقل عن ٥٠$', 'warn', '⚠️'); return; }
  if (amt > S.cash + 1e-9) { toast('النقد المتاح لا يكفي لهذه الصفقة', 'bad', '🚫'); return; }
  const price = mk[selected].price;
  let stop = null;
  if ($('#stopOn').checked) {
    stop = parseFloat($('#stopPrice').value);
    if (!Number.isFinite(stop) || stop <= 0) { toast('أدخل سعر وقف صحيح أو اضغط ATR', 'warn', '🛑'); return; }
    if (stop >= price) { toast('وقف الخسارة يجب أن يكون أقل من سعر الدخول', 'warn', '🛑'); return; }
  }
  const fee = amt * 0.001;
  const qty = (amt - fee) / price;
  const p = S.positions[selected] || { qty: 0, cost: 0, avg: 0, stop: null };
  const newQty = p.qty + qty;
  p.avg = newQty ? (p.avg * p.qty + price * qty) / newQty : price;
  p.qty = newQty;
  p.cost += amt;
  if (stop) p.stop = stop;
  S.positions[selected] = p;
  S.cash -= amt;
  S.counters.opened++;
  if (!S.counters.traded.includes(selected)) S.counters.traded.push(selected);
  S.equity.push({ t: Date.now(), eq: equity() });
  if (S.equity.length > 90) S.equity.shift();
  toast(`شراء ${selected} بقيمة ${usd(amt, 0)} @ ${fmtP(price)}`, 'ok', '🛒');
  sfx('buy');
  checkAch();
  renderTrade();
  renderHeader();
  renderMissions();
  save();
}

function sellPosition(sym, reason = 'manual') {
  const p = S.positions[sym];
  if (!p || !mk[sym]) return;
  const price = mk[sym].price;
  const proceeds = p.qty * price * 0.999;
  const pnl = proceeds - p.cost;
  const pct = p.cost ? pnl / p.cost * 100 : 0;
  S.cash += proceeds;
  S.counters.closed++;
  S.counters.realized += pnl;
  if (pnl > 0) S.counters.wins++;
  if (reason === 'stop') S.counters.stopUsed++;
  S.history.unshift({ sym, avg: p.avg, exit: price, pnl, pct, t: Date.now(), reason });
  if (S.history.length > 60) S.history.pop();
  delete S.positions[sym];
  S.equity.push({ t: Date.now(), eq: equity() });
  if (S.equity.length > 90) S.equity.shift();
  if (reason === 'stop') {
    toast(`وقف خسارة: بيع ${sym} عند ${fmtP(price)} (${fmtPct(pct)})`, 'warn', '🛡️');
  } else {
    toast(`بيع ${sym} — ${pnl >= 0 ? 'ربح' : 'خسارة'} ${usd(Math.abs(pnl))} (${fmtPct(pct)})`, pnl >= 0 ? 'ok' : 'bad', pnl >= 0 ? '💰' : '📉');
  }
  sfx(pnl >= 0 ? 'win' : 'lose');
  checkAch();
  renderAll();
  save();
}

function checkStops() {
  for (const sym in S.positions) {
    const p = S.positions[sym];
    if (p.stop && mk[sym] && mk[sym].price <= p.stop) {
      sellPosition(sym, 'stop');
      break;
    }
  }
}

/* ============================================================
   Prediction challenge
   ============================================================ */
function startPrediction() {
  if (activePred) { toast('لديك توقع قيد الانتظار — انتظر إغلاق الشموع', 'warn', '⏳'); return; }
  const an = analyze(selected);
  activePred = { sym: selected, dir: predDraft.dir, start: mk[selected].price, left: 3, conf: predDraft.conf, score: an.score };
  sfx('lock');
  toast(`توقع ${predDraft.dir === 'up' ? 'الصعود' : 'الهبوط'} على ${selected} — بعد ٣ شموع`, 'info', '🔒');
  renderPredPanel();
  save();
}

function settlePrediction() {
  if (!activePred) return;
  const p = activePred;
  activePred = null;
  const end = mk[p.sym].price;
  const chg = (end / p.start - 1) * 100;
  const won = p.dir === 'up' ? end > p.start : end < p.start;
  const streakBefore = S.counters.streak;
  S.counters.preds++;
  if (won) { S.counters.correct++; S.counters.streak = streakBefore + 1; }
  else S.counters.streak = 0;
  S.counters.best = Math.max(S.counters.best, S.counters.streak);
  const xp = won ? 20 + p.conf * 7 + Math.min(streakBefore, 5) * 4 : 6;
  const cash = won ? 120 + p.conf * 40 : -40;
  addCash(cash);
  addXp(xp, true);
  const rec = { sym: p.sym, dir: p.dir, start: p.start, end, won, chg, t: Date.now(), xp, cash };
  S.predLog.unshift(rec);
  if (S.predLog.length > 12) S.predLog.pop();
  S.equity.push({ t: Date.now(), eq: equity() });
  if (S.equity.length > 90) S.equity.shift();
  sfx(won ? 'win' : 'lose');
  checkAch();
  renderPredPanel();
  renderMissions();
  renderHeader();
  save();
  showModal(predResultHTML(rec));
}

function newTip() {
  S.tipIdx = (S.tipIdx + 1) % TIPS.length;
  const el = $('#tipText');
  if (el) el.textContent = TIPS[S.tipIdx];
  save();
}

/* ============================================================
   Sound
   ============================================================ */
function sfx(kind) {
  if (S.settings.mute) return;
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    if (actx.state === 'suspended') actx.resume();
    const map = {
      buy: [[520, .07], [780, .09]], sell: [[420, .08], [300, .1]],
      win: [[523, .08], [659, .08], [784, .14]], lose: [[220, .12], [160, .16]],
      xp: [[740, .05]], lock: [[600, .06], [900, .08]],
      reward: [[660, .07], [880, .07], [1100, .12]],
      level: [[523, .08], [659, .08], [784, .08], [1046, .18]],
      ach: [[784, .07], [1046, .1]]
    };
    const seq = map[kind] || [[600, .06]];
    let t = actx.currentTime;
    seq.forEach(([f, d]) => {
      const o = actx.createOscillator(), g = actx.createGain();
      o.type = 'sine'; o.frequency.value = f;
      g.gain.setValueAtTime(.0001, t);
      g.gain.exponentialRampToValueAtTime(.055, t + .012);
      g.gain.exponentialRampToValueAtTime(.0001, t + d);
      o.connect(g).connect(actx.destination);
      o.start(t); o.stop(t + d + .02);
      t += d * .75;
    });
  } catch (e) { /* audio unavailable */ }
}

/* ============================================================
   Canvas drawing
   ============================================================ */
function fitCanvas(cv) {
  if (!cv) return null;
  const w = cv.clientWidth || 0;
  const h = cv.clientHeight || 0;
  if (!w || !h) return null;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const W = Math.round(w * dpr), H = Math.round(h * dpr);
  if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
  const ctx = cv.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  return { ctx, w, h };
}

function rrect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function timeStr(t) {
  const d = new Date(t);
  return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0') + ':' + String(d.getSeconds()).padStart(2, '0');
}

function drawMainChart() {
  const cv = $('#mainChart');
  if (!cv || activeTab !== 'market') return;
  const f = fitCanvas(cv);
  if (!f) return;
  const { ctx, w, h } = f;
  const m = mk[selected];
  if (!m) return;
  const all = m.candles;
  const padT = 16, padB = 21, padR = 62, padL = 18;
  const volH = S.settings.vol ? Math.min(66, h * 0.19) : 0;
  const volGap = volH ? 8 : 0;
  const priceH = h - padT - padB - volH - volGap;
  const plotW = w - padL - padR;
  const n = clamp(Math.floor(plotW / 9.2), 28, Math.min(all.length, 82));
  const start = all.length - n;
  const vis = all.slice(start);
  const step = plotW / n;
  chartGeo = { start, n, step, padL, padR, plotW };
  const closes = all.map(c => c.c);
  const e20 = emaSeries(closes, 20);
  const e50 = emaSeries(closes, 50);
  const bbU = [], bbL = [];
  for (let i = 0; i < closes.length; i++) {
    if (i < 19) { bbU.push(null); bbL.push(null); continue; }
    const sl = closes.slice(i - 19, i + 1);
    const mean = sl.reduce((s, v) => s + v, 0) / sl.length;
    const sd = Math.sqrt(sl.reduce((s, v) => s + (v - mean) ** 2, 0) / sl.length);
    bbU.push(mean + 2 * sd); bbL.push(mean - 2 * sd);
  }

  let min = Infinity, max = -Infinity;
  vis.forEach(c => { min = Math.min(min, c.l); max = Math.max(max, c.h); });
  if (S.settings.bb) {
    for (let i = start; i < all.length; i++) {
      if (bbU[i] != null) { min = Math.min(min, bbL[i]); max = Math.max(max, bbU[i]); }
    }
  }
  const range = (max - min) || Math.max(m.price * 0.01, 1e-9);
  min -= range * 0.07; max += range * 0.07;
  const priceBot = padT + priceH;
  const xFor = i => padL + (i - start + 0.5) * step;
  const yFor = p => priceBot - (p - min) / (max - min) * priceH;

  // grid
  ctx.font = '9px system-ui';
  ctx.textBaseline = 'middle';
  for (let g = 0; g <= 4; g++) {
    const y = padT + priceH * g / 4;
    ctx.strokeStyle = '#ffffff09'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(w - padR, y); ctx.stroke();
    const val = max - (max - min) * g / 4;
    ctx.fillStyle = '#66789c';
    ctx.textAlign = 'left';
    ctx.fillText(fmtP(val), w - padR + 7, y);
  }
  ctx.textAlign = 'center';
  for (let g = 0; g <= 4; g++) {
    const i = start + Math.floor((n - 1) * g / 4);
    if (!all[i]) continue;
    const x = xFor(i);
    ctx.strokeStyle = '#ffffff06';
    ctx.beginPath(); ctx.moveTo(x, padT); ctx.lineTo(x, priceBot); ctx.stroke();
    ctx.fillStyle = '#526486';
    ctx.fillText(timeStr(all[i].t), x, h - 9);
  }

  // bollinger band
  if (S.settings.bb) {
    ctx.beginPath();
    let began = false;
    for (let i = start; i < all.length; i++) {
      if (bbU[i] == null) continue;
      const x = xFor(i), y = yFor(bbU[i]);
      if (!began) { ctx.moveTo(x, y); began = true; } else ctx.lineTo(x, y);
    }
    for (let i = all.length - 1; i >= start; i--) {
      if (bbU[i] == null) continue;
      ctx.lineTo(xFor(i), yFor(bbL[i]));
    }
    ctx.closePath();
    ctx.fillStyle = '#8b7bff12';
    ctx.fill();
    ctx.strokeStyle = '#8b7bff55'; ctx.lineWidth = 1;
    ctx.beginPath(); began = false;
    for (let i = start; i < all.length; i++) {
      if (bbU[i] == null) continue;
      const x = xFor(i), y = yFor(bbU[i]);
      if (!began) { ctx.moveTo(x, y); began = true; } else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.beginPath(); began = false;
    for (let i = start; i < all.length; i++) {
      if (bbL[i] == null) continue;
      const x = xFor(i), y = yFor(bbL[i]);
      if (!began) { ctx.moveTo(x, y); began = true; } else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  // candles
  const bw = Math.max(2.4, step * 0.58);
  vis.forEach((c, k) => {
    const i = start + k, x = xFor(i);
    const bull = c.c >= c.o;
    const col = bull ? '#25d3a0' : '#f24b6c';
    const yH = yFor(c.h), yL = yFor(c.l), yO = yFor(c.o), yC = yFor(c.c);
    ctx.strokeStyle = col; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(x, yH); ctx.lineTo(x, yL); ctx.stroke();
    const top = Math.min(yO, yC), bh = Math.max(1.2, Math.abs(yC - yO));
    ctx.fillStyle = col;
    ctx.globalAlpha = .92;
    ctx.fillRect(x - bw / 2, top, bw, bh);
    ctx.globalAlpha = 1;
  });

  // EMA
  function drawLine(series, color, lw) {
    ctx.strokeStyle = color; ctx.lineWidth = lw;
    ctx.beginPath();
    let began = false;
    for (let i = start; i < all.length; i++) {
      const x = xFor(i), y = yFor(series[i]);
      if (!began) { ctx.moveTo(x, y); began = true; } else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  if (S.settings.ema) {
    drawLine(e20, '#43d9ffcc', 1.5);
    drawLine(e50, '#f5c451bb', 1.2);
  }

  // support / resistance
  const rec = all.slice(-40);
  const sup = Math.min(...rec.map(c => c.l));
  const res = Math.max(...rec.map(c => c.h));
  [['الدعم', sup, '#2ee6a877'], ['المقاومة', res, '#ff5c7a77']].forEach(([lbl, val, col]) => {
    if (val < min || val > max) return;
    const y = yFor(val);
    ctx.strokeStyle = col; ctx.setLineDash([4, 5]); ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(w - padR, y); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = col; ctx.font = '8px system-ui'; ctx.textAlign = 'left';
    ctx.fillText(lbl, padL + 4, y - 7);
  });

  // last price
  const yp = yFor(m.price);
  const day = (m.price / m.dayOpen - 1) * 100;
  const pcol = day >= 0 ? '#2ee6a8' : '#ff5c7a';
  ctx.strokeStyle = pcol + 'aa'; ctx.lineWidth = 1; ctx.setLineDash([4, 4]);
  ctx.beginPath(); ctx.moveTo(padL, yp); ctx.lineTo(w - padR, yp); ctx.stroke();
  ctx.setLineDash([]);
  const tagY = clamp(yp - 8, padT - 4, priceBot - 8);
  ctx.fillStyle = day >= 0 ? '#0f9f78' : '#c93550';
  rrect(ctx, w - padR + 2, tagY, padR - 6, 16, 4);
  ctx.fill();
  ctx.fillStyle = '#fff'; ctx.font = 'bold 9px system-ui'; ctx.textAlign = 'center';
  ctx.fillText(fmtP(m.price), w - padR / 2, tagY + 8);

  // volume
  if (S.settings.vol) {
    const vy = h - padB - volH;
    const maxV = Math.max(...vis.map(c => c.v), 1);
    vis.forEach((c, k) => {
      const x = xFor(start + k);
      const bh = Math.max(1, c.v / maxV * (volH - 4));
      const bull = c.c >= c.o;
      ctx.fillStyle = bull ? '#2ee6a840' : '#ff5c7a3d';
      const bwd = Math.max(1.8, bw * 0.9);
      ctx.fillRect(x - bwd / 2, h - padB - bh, bwd, bh);
    });
    ctx.fillStyle = '#526486'; ctx.font = '8px system-ui'; ctx.textAlign = 'left';
    const volRef = vis[Math.max(0, vis.length - 2)];
    ctx.fillText('VOL ' + fmtVol(volRef.v), padL + 3, vy - 4);
  }

  // crosshair
  if (hoverIdx != null && hoverIdx >= start && hoverIdx < all.length) {
    const c = all[hoverIdx];
    const x = xFor(hoverIdx), y = yFor(c.c);
    ctx.strokeStyle = '#ffffff35'; ctx.lineWidth = 1; ctx.setLineDash([3, 3]);
    ctx.beginPath(); ctx.moveTo(x, padT); ctx.lineTo(x, h - padB); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(w - padR, y); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#eef3ff';
    ctx.beginPath(); ctx.arc(x, y, 3, 0, Math.PI * 2); ctx.fill();
  }
}

function drawSpark(cv) {
  const f = fitCanvas(cv);
  if (!f) return;
  const { ctx, w, h } = f;
  const sym = cv.dataset.spark;
  if (!sym || !mk[sym]) return;
  const m = mk[sym];
  const vals = m.candles.map(c => c.c).slice(-38);
  const min = Math.min(...vals), max = Math.max(...vals);
  const rng = (max - min) || 1;
  const x = i => 2 + i * (w - 4) / (vals.length - 1 || 1);
  const y = v => h - 3 - (v - min) / rng * (h - 6);
  const up = vals[vals.length - 1] >= vals[0];
  const col = up ? '#2ee6a8' : '#ff5c7a';
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, up ? '#2ee6a833' : '#ff5c7a33');
  grad.addColorStop(1, '#00000000');
  ctx.beginPath();
  ctx.moveTo(x(0), h);
  vals.forEach((v, i) => ctx.lineTo(x(i), y(v)));
  ctx.lineTo(x(vals.length - 1), h);
  ctx.closePath();
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.beginPath();
  vals.forEach((v, i) => { if (i) ctx.lineTo(x(i), y(v)); else ctx.moveTo(x(i), y(v)); });
  ctx.strokeStyle = col; ctx.lineWidth = 1.4; ctx.stroke();
}

function drawGauge(cv, score) {
  const f = fitCanvas(cv);
  if (!f) return;
  const { ctx, w, h } = f;
  const cx = w / 2, cy = h - 10;
  const r = Math.min(w / 2 - 12, h - 22);
  ctx.lineCap = 'round';
  ctx.lineWidth = Math.max(7, h * 0.075);
  ctx.strokeStyle = '#ffffff0e';
  ctx.beginPath(); ctx.arc(cx, cy, r, Math.PI, 2 * Math.PI); ctx.stroke();
  const t = clamp((score + 100) / 200, 0.001, 0.999);
  const grad = ctx.createLinearGradient(cx - r, cy, cx + r, cy);
  grad.addColorStop(0, '#ff5c7a'); grad.addColorStop(.5, '#f5c451'); grad.addColorStop(1, '#2ee6a8');
  ctx.strokeStyle = grad;
  ctx.beginPath(); ctx.arc(cx, cy, r, Math.PI, Math.PI + t * Math.PI); ctx.stroke();
  // ticks
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI + i / 10 * Math.PI;
    const r1 = r + Math.max(5, h * 0.055), r2 = r1 + 3;
    ctx.strokeStyle = i <= Math.round(t * 10) ? '#ffffff38' : '#ffffff12';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
    ctx.lineTo(cx + Math.cos(a) * r2, cy + Math.sin(a) * r2);
    ctx.stroke();
  }
}

function scenarioOf(an) {
  let pUp = clamp(50 + an.score * 0.42, 10, 90);
  let pFlat = clamp(28 - Math.abs(an.score) * 0.14, 8, 28);
  let pDn = 100 - pUp - pFlat;
  if (pDn < 8) { pDn = 8; pUp = 100 - pDn - pFlat; }
  if (pUp < 8) { pUp = 8; pDn = 100 - pUp - pFlat; }
  return { pUp: Math.round(pUp), pDn: Math.round(pDn), pFlat: Math.round(pFlat) };
}

function drawProjection() {
  const cv = $('#projection');
  if (!cv || activeTab !== 'analyzer') return;
  const f = fitCanvas(cv);
  if (!f) return;
  const { ctx, w, h } = f;
  const m = mk[selected];
  if (!m) return;
  const an = analyze(selected);
  const hist = m.candles.map(c => c.c).slice(-26);
  const price = m.price;
  const atr = Math.max(an.atr, price * 0.0002);
  const steps = 5;
  const sc = scenarioOf(an);
  const bullEnd = price + atr * 2.3;
  const bearEnd = price - atr * 2.05;
  const baseEnd = price * (1 + an.score * 0.00018 * steps);
  const paths = [
    { pts: [price], color: '#2ee6a8', end: bullEnd, label: 'صعود', p: sc.pUp },
    { pts: [price], color: '#ff5c7a', end: bearEnd, label: 'هبوط', p: sc.pDn },
    { pts: [price], color: '#f5c451', end: baseEnd, label: 'عرضي', p: sc.pFlat }
  ];
  paths.forEach(path => {
    for (let k = 1; k <= steps; k++) path.pts.push(price + (path.end - price) * (k / steps));
  });
  let min = Math.min(...hist), max = Math.max(...hist);
  paths.forEach(p => p.pts.forEach(v => { min = Math.min(min, v); max = Math.max(max, v); }));
  const rng = (max - min) || 1;
  min -= rng * 0.1; max += rng * 0.1;
  const padL = 8, padR = 58, padT = 14, padB = 16;
  const histW = (w - padL - padR) * 0.63;
  const xh = i => padL + i * histW / (hist.length - 1 || 1);
  const xf = k => padL + histW + 10 + k * (w - padL - padR - histW - 10) / steps;
  const y = v => padT + (max - v) / (max - min) * (h - padT - padB);
  const sepX = padL + histW + 4;
  ctx.strokeStyle = '#ffffff12'; ctx.setLineDash([3, 4]);
  ctx.beginPath(); ctx.moveTo(sepX, padT); ctx.lineTo(sepX, h - padB); ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = '#64769a'; ctx.font = '8px system-ui'; ctx.textAlign = 'center';
  ctx.fillText('الآن', sepX, h - 4);
  // historical line
  ctx.beginPath();
  hist.forEach((v, i) => { if (i) ctx.lineTo(xh(i), y(v)); else ctx.moveTo(xh(i), y(v)); });
  ctx.strokeStyle = '#8ea7cc'; ctx.lineWidth = 1.6; ctx.stroke();
  // last price
  ctx.strokeStyle = '#ffffff1a'; ctx.setLineDash([3, 4]);
  ctx.beginPath(); ctx.moveTo(sepX, y(price)); ctx.lineTo(w - padR, y(price)); ctx.stroke();
  ctx.setLineDash([]);
  // projected paths
  paths.forEach(path => {
    ctx.beginPath();
    path.pts.forEach((v, k) => { if (k) ctx.lineTo(xf(k), y(v)); else ctx.moveTo(sepX, y(v)); });
    ctx.strokeStyle = path.color + 'dd'; ctx.lineWidth = 1.4; ctx.setLineDash([4, 4]);
    ctx.stroke(); ctx.setLineDash([]);
    const ly = y(path.pts[steps]);
    ctx.fillStyle = path.color;
    ctx.beginPath(); ctx.arc(xf(steps), ly, 2.6, 0, Math.PI * 2); ctx.fill();
    ctx.font = 'bold 9px system-ui'; ctx.textAlign = 'left';
    ctx.fillText(path.label + ' ' + path.p + '%', w - padR + 4, clamp(ly, padT + 6, h - padB - 4));
  });
  // current price tag
  ctx.fillStyle = '#aebfe0'; ctx.font = '9px system-ui'; ctx.textAlign = 'right';
  ctx.fillText(fmtP(price), sepX - 4, y(price) - 5);
}

function drawEquity() {
  const cv = $('#equityChart');
  if (!cv || activeTab !== 'portfolio') return;
  const f = fitCanvas(cv);
  if (!f) return;
  const { ctx, w, h } = f;
  let data = S.equity.map(e => e.eq);
  if (data.length < 2) data = [10000, equity()];
  if (data.length === 2 && data[0] === data[1]) data = [data[0] * 0.999, data[1]];
  const padL = 8, padR = 54, padT = 14, padB = 16;
  const min0 = Math.min(...data, 10000), max0 = Math.max(...data, 10000);
  const rng = (max0 - min0) || 100;
  const min = min0 - rng * 0.12, max = max0 + rng * 0.12;
  const x = i => padL + i * (w - padL - padR) / (data.length - 1);
  const y = v => padT + (max - v) / (max - min) * (h - padT - padB);
  // grid
  ctx.font = '8px system-ui'; ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
  for (let g = 0; g <= 3; g++) {
    const gy = padT + (h - padT - padB) * g / 3;
    ctx.strokeStyle = '#ffffff08';
    ctx.beginPath(); ctx.moveTo(padL, gy); ctx.lineTo(w - padR, gy); ctx.stroke();
    const val = max - (max - min) * g / 3;
    ctx.fillStyle = '#64769a';
    ctx.fillText('$' + fmtN(val, 0), w - padR + 6, gy);
  }
  // baseline 10k
  if (10000 >= min && 10000 <= max) {
    ctx.strokeStyle = '#ffffff22'; ctx.setLineDash([3, 4]);
    ctx.beginPath(); ctx.moveTo(padL, y(10000)); ctx.lineTo(w - padR, y(10000)); ctx.stroke();
    ctx.setLineDash([]);
  }
  const up = data[data.length - 1] >= 10000;
  const col = up ? '#2ee6a8' : '#ff5c7a';
  ctx.beginPath();
  ctx.moveTo(x(0), h - padB);
  data.forEach((v, i) => ctx.lineTo(x(i), y(v)));
  ctx.lineTo(x(data.length - 1), h - padB);
  ctx.closePath();
  const grad = ctx.createLinearGradient(0, padT, 0, h - padB);
  grad.addColorStop(0, up ? '#2ee6a82e' : '#ff5c7a2e');
  grad.addColorStop(1, '#00000000');
  ctx.fillStyle = grad; ctx.fill();
  ctx.beginPath();
  data.forEach((v, i) => { if (i) ctx.lineTo(x(i), y(v)); else ctx.moveTo(x(i), y(v)); });
  ctx.strokeStyle = col; ctx.lineWidth = 1.8; ctx.stroke();
  const lx = x(data.length - 1), ly = y(data[data.length - 1]);
  ctx.fillStyle = col;
  ctx.beginPath(); ctx.arc(lx, ly, 3, 0, Math.PI * 2); ctx.fill();
  ctx.font = 'bold 9px system-ui'; ctx.textAlign = 'right';
  ctx.fillStyle = col;
  ctx.fillText('$' + fmtN(data[data.length - 1], 0), lx - 5, clamp(ly - 6, padT + 4, h - padB));
}

/* ============================================================
   UI rendering
   ============================================================ */
function avatarHTML(a, extra = '') {
  return `<span class="avatar" style="color:${a.color};background:${a.color}1c;border:1px solid ${a.color}44;${extra}">${a.unit}</span>`;
}

function buildCoinRail() {
  $('#coinRail').innerHTML = ASSETS.map(a => `
    <button class="coin${a.sym === selected ? ' active' : ''}" data-sym="${a.sym}" aria-label="تحليل ${a.ar}">
      <div class="coin-top">
        ${avatarHTML(a)}
        <span class="cn"><b>${a.sym}</b><small>${a.ar}</small></span>
        <span class="chg" data-chg="${a.sym}">—</span>
      </div>
      <div class="coin-bot">
        <span class="px" data-px="${a.sym}">—</span>
        <canvas class="spark" data-spark="${a.sym}" width="120" height="28"></canvas>
      </div>
    </button>`).join('') +
    `<div class="rail-note">سوق محاكى مباشر · شمعة كل ٤ ثوانٍ<br>اختر عملة لتحليلها</div>`;
  $$('#coinRail canvas').forEach(drawSpark);
}

function buildTicker() {
  const item = a => `<span class="tk">${a.unit} <b>${a.sym}</b> <span data-tkp="${a.sym}"></span> <span data-tkc="${a.sym}"></span></span>`;
  $('#tickerTrack').innerHTML = ASSETS.map(item).join('') + ASSETS.map(item).join('');
}

function buildAnChips() {
  $('#anChips').innerHTML = ASSETS.map(a =>
    `<button class="chip${a.sym === selected ? ' active' : ''}" data-analyze="${a.sym}"><span style="color:${a.color}">${a.unit}</span>${a.sym}</button>`
  ).join('');
}

function renderHeader() {
  const eq = equity();
  const hEq = $('#hEquity');
  if (hEq) hEq.textContent = usd(eq, 0);
  const li = levelInfo();
  const hL = $('#hLevel');
  if (hL) hL.textContent = li.lvl;
  const pct = clamp((S.xp - li.cur) / Math.max(1, li.next - li.cur) * 100, 0, 100);
  const xf = $('#xpFill');
  if (xf) xf.style.width = pct + '%';
  const hx = $('#hXp');
  if (hx) hx.textContent = iso(`${S.xp} / ${li.next} XP`);
}

function renderAssetHead() {
  const a = A[selected];
  $('#assetHead').innerHTML = `${avatarHTML(a)}
    <span class="an"><b>${a.sym} / USD</b><small>${a.ar} · شارت ٤ ثوانٍ</small></span>`;
  const bs = $('#buySym');
  if (bs) bs.textContent = selected;
}

function updateLive() {
  renderHeader();
  ASSETS.forEach(a => {
    const m = mk[a.sym];
    if (!m) return;
    const chg = (m.price / m.dayOpen - 1) * 100;
    const up = chg >= 0;
    $$(`[data-px="${a.sym}"]`).forEach(el => el.textContent = fmtP(m.price));
    $$(`[data-chg="${a.sym}"]`).forEach(el => {
      el.textContent = fmtPct(chg);
      el.className = 'chg ' + (up ? 'up' : 'down');
    });
    $$(`[data-tkp="${a.sym}"]`).forEach(el => el.textContent = fmtP(m.price));
    $$(`[data-tkc="${a.sym}"]`).forEach(el => {
      el.textContent = fmtPct(chg);
      el.className = up ? 'up' : 'down';
    });
  });
  const sl = $('#secLeft');
  if (sl) sl.textContent = INTERVAL - (tickN % INTERVAL);
  if (activeTab === 'market') { renderMarketLive(); if (tickN % 2 === 0) renderRadar(); }
  if (activeTab === 'analyzer' && tickN % 2 === 0) renderAnalysis();
  if (activeTab === 'portfolio' && tickN - lastPortfolioDraw >= 3) { renderPortfolio(); lastPortfolioDraw = tickN; }
  if (tickN % 3 === 0) $$('#coinRail canvas').forEach(drawSpark);
  if (activePred) updatePredLive();
}

function renderMarketLive() {
  const m = mk[selected];
  if (!m) return;
  const chg = (m.price / m.dayOpen - 1) * 100;
  const bp = $('#bigPrice');
  if (bp) bp.textContent = fmtP(m.price);
  const bc = $('#bigChange');
  if (bc) { bc.textContent = fmtPct(chg); bc.className = 'chg ' + (chg >= 0 ? 'up' : 'down'); }
  const an = analyze(selected);
  const ms = $('#miniScore');
  if (ms) ms.textContent = iso((an.score > 0 ? '+' : '') + an.score);
  const mb = $('#miniBadge');
  if (mb) { mb.textContent = an.signal; mb.className = 'badge ' + an.cls; }
  drawGauge($('#miniGauge'), an.score);
  const rows = $('#miniRows');
  if (rows) {
    const rsiCol = an.rsi > 70 ? 'var(--gold)' : an.rsi < 30 ? 'var(--cy)' : 'var(--up)';
    const rsiState = an.rsi > 70 ? 'تشبع شرائي' : an.rsi < 30 ? 'تشبع بيعي' : 'متوازن';
    rows.innerHTML = `
      <div class="mrow"><span>RSI 14</span><b style="color:${rsiCol}">${an.rsi.toFixed(1)} · ${rsiState}</b></div>
      <div class="mrow"><span>MACD</span><b style="color:${an.hist >= 0 ? 'var(--up)' : 'var(--dn)'}">${an.hist >= 0 ? 'زخم صاعد' : 'زخم هابط'}</b></div>
      <div class="mrow"><span>EMA 12/26</span><b style="color:${an.ema12 >= an.ema26 ? 'var(--up)' : 'var(--dn)'}">${an.ema12 >= an.ema26 ? 'تقاطع صاعد' : 'تقاطع هابط'}</b></div>`;
  }
  updatePositionLive();
  drawMainChart();
}

function renderRadar() {
  const el = $('#radarGrid');
  if (!el) return;
  const list = ASSETS.map(a => {
    const an = analyze(a.sym);
    const chg = (mk[a.sym].price / mk[a.sym].dayOpen - 1) * 100;
    return { a, an, chg };
  }).sort((x, y) => y.an.score - x.an.score);
  el.innerHTML = list.map(({ a, an, chg }) => `
    <button class="radar-item${a.sym === selected ? ' active' : ''}" data-sym="${a.sym}" aria-label="اختيار ${a.ar}">
      <div class="radar-top">${avatarHTML(a)}<b>${a.sym}</b>
        <span class="chg ${chg >= 0 ? 'up' : 'down'}">${fmtPct(chg)}</span></div>
      <div class="radar-score" style="color:${an.score >= 15 ? 'var(--up)' : an.score <= -15 ? 'var(--dn)' : 'var(--gold)'}">${iso((an.score > 0 ? '+' : '') + an.score)}</div>
      <span class="badge ${an.cls}">${an.signal}</span>
    </button>`).join('');
}

function renderTrade() {
  const p = S.positions[selected];
  const tag = $('#posTag');
  const sell = $('#sellBtn');
  if (tag) tag.textContent = p ? 'مركز مفتوح' : 'بدون مركز';
  if (sell) sell.classList.toggle('hidden', !p);
  updatePositionLive();
}

function updatePositionLive() {
  const p = S.positions[selected];
  const box = $('#posInfo');
  if (!box) return;
  if (!p) { box.innerHTML = ''; return; }
  const price = mk[selected].price;
  const val = p.qty * price;
  const pnl = val - p.cost;
  const pct = p.cost ? pnl / p.cost * 100 : 0;
  box.innerHTML = `
    <div class="pos-head"><b>${selected}</b><span class="pos-pnl ${pnl >= 0 ? 'up' : 'down'}">${fmtCash(pnl)} (${fmtPct(pct)})</span></div>
    <div class="pos-line"><span>الكمية</span><b>${fmtN(p.qty, 4)}</b></div>
    <div class="pos-line"><span>متوسط الدخول</span><b>${fmtP(p.avg)}</b></div>
    <div class="pos-line"><span>القيمة الآن</span><b>${usd(val)}</b></div>
    ${p.stop ? `<div class="pos-line"><span>وقف الخسارة</span><b style="color:var(--gold)">${fmtP(p.stop)}</b></div>` : ''}`;
  const tag = $('#posTag');
  if (tag) tag.textContent = 'مركز مفتوح';
}

function renderAnalysis() {
  if (activeTab !== 'analyzer') return;
  const an = analyze(selected);
  const a = A[selected];
  $$('#anChips .chip').forEach(c => c.classList.toggle('active', c.dataset.analyze === selected));
  $('#anCoin').innerHTML = `${avatarHTML(a)}
    <span class="nm"><b>${a.sym} / USD</b><small>${a.ar} · ${fmtP(an.price)}</small></span>`;
  const badge = $('#anBadge');
  badge.textContent = an.signal;
  badge.className = 'badge big ' + an.cls;
  $('#anSummary').textContent = `درجة الميل ${iso((an.score > 0 ? '+' : '') + an.score)} · RSI ${iso(an.rsi.toFixed(0))} · تقلب ${iso(an.atrPct.toFixed(2) + '%')}`;
  $('#anScore').textContent = iso((an.score > 0 ? '+' : '') + an.score);
  drawGauge($('#scoreGauge'), an.score);

  const entry = mk[selected].price;
  const stop = entry - an.atr * 1.3;
  const tp1 = entry + an.atr * 1.3;
  const tp2 = entry + an.atr * 2.6;
  const rec = an.score >= 15 ? 'ميل شرائي — دخول تدريجي مع تأكيد' : an.score <= -15 ? 'ميل بيعي — الأفضل الانتظار' : 'حياد — تداول النطاق فقط';
  $('#anLevels').innerHTML = `
    <div class="lvl-row entry"><small>🎯 منطقة الدخول</small><b>${fmtP(entry)}</b></div>
    <div class="lvl-row stop"><small>🛑 وقف الخسارة (1R)</small><b>${fmtP(stop)}</b></div>
    <div class="lvl-row target"><small>🥇 الهدف الأول (1R)</small><b>${fmtP(tp1)}</b></div>
    <div class="lvl-row target"><small>🥈 الهدف الثاني (2R)</small><b>${fmtP(tp2)}</b></div>
    <div style="font-size:.63rem;color:var(--mut2);line-height:1.7;padding:1px 3px">${rec} · عائد/مخاطرة 2:1 · ATR ${an.atrPct.toFixed(2)}%</div>`;

  const sc = scenarioOf(an);
  $('#anScenarios').innerHTML = `
    <div class="scen"><div class="scen-top"><span>📈 صعود</span><b style="color:var(--up)">${sc.pUp}%</b></div>
      <div class="scen-bar"><i style="width:${sc.pUp}%;background:var(--up)"></i></div><small>${fmtP(entry + an.atr * 2.3)}</small></div>
    <div class="scen"><div class="scen-top"><span>➖ عرضي</span><b style="color:var(--gold)">${sc.pFlat}%</b></div>
      <div class="scen-bar"><i style="width:${sc.pFlat}%;background:var(--gold)"></i></div><small>${fmtP(entry)}</small></div>
    <div class="scen"><div class="scen-top"><span>📉 هبوط</span><b style="color:var(--dn)">${sc.pDn}%</b></div>
      <div class="scen-bar"><i style="width:${sc.pDn}%;background:var(--dn)"></i></div><small>${fmtP(entry - an.atr * 2.05)}</small></div>`;

  $('#anNarrative').innerHTML = narrativeOf(an);
  $('#indGrid').innerHTML = indicatorCards(an);
  drawProjection();
  renderPredPanel();
}

function narrativeOf(an) {
  const bits = [];
  bits.push(`RSI عند <b>${an.rsi.toFixed(0)}</b> ${an.rsi > 70 ? '(تشبع شرائي — حذر من تصحيح)' : an.rsi < 30 ? '(تشبع بيعي — احتمال ارتداد)' : 'في المنطقة المتوازنة'}.`);
  bits.push(`MACD ${an.hist >= 0 ? 'فوق' : 'تحت'} خط الإشارة (${an.hist >= 0 ? 'زخم صاعد' : 'زخم هابط'})، والسعر ${an.price > an.ema20 ? 'أعلى' : 'أدنى'} من EMA20 بنسبة ${Math.abs((an.price / an.ema20 - 1) * 100).toFixed(2)}%.`);
  bits.push(`حجم التداول ${an.volRatio >= 1.2 ? 'يدعم الحركة' : an.volRatio < 0.8 ? 'ضعيف ولا يؤكد الاتجاه' : 'قريب من المتوسط'} (${an.volRatio.toFixed(2)}×).`);
  bits.push(`الخلاصة: <b>${an.signal}</b> بدرجة ${iso((an.score > 0 ? '+' : '') + an.score)} — ${an.score >= 15 ? 'ابحث عن دخول مع وقف واضح' : an.score <= -15 ? 'الأفضل الانتظار أو تقليل المخاطرة' : 'السوق عرضي؛ تداول النطاق فقط'}.`);
  return bits.join(' ');
}

function indicatorCards(an) {
  const price = an.price;
  const rsiState = an.rsi > 70 ? 'تشبع شرائي' : an.rsi < 30 ? 'تشبع بيعي' : 'متوازن';
  const rsiCol = an.rsi > 70 ? 'var(--gold)' : an.rsi < 30 ? 'var(--cy)' : 'var(--up)';
  const macdPct = clamp(50 + an.hist / Math.max(an.atr, price * 0.0001) * 50, 2, 98);
  const emaDiff = (an.ema12 / an.ema26 - 1) * 100;
  const emaCol = an.ema12 >= an.ema26 ? 'var(--up)' : 'var(--dn)';
  const bbCol = an.pctB > 0.9 ? 'var(--gold)' : an.pctB < 0.1 ? 'var(--cy)' : 'var(--vi)';
  const volCol = an.volRatio >= 1 ? 'var(--cy)' : 'var(--mut)';
  const rocCol = an.roc >= 0 ? 'var(--up)' : 'var(--dn)';
  return [
    indCard('RSI 14', an.rsi.toFixed(1), '', rsiCol, `${rsiState} · 70/30 حدود التشبع`, an.rsi, rsiCol),
    indCard('MACD', (an.hist >= 0 ? '+' : '') + fmtN(an.hist, Math.abs(an.hist) < 1 ? 4 : 2), '', an.hist >= 0 ? 'var(--up)' : 'var(--dn)', an.hist >= 0 ? 'هيستوجرام فوق الصفر — زخم صاعد' : 'هيستوجرام تحت الصفر — زخم هابط', macdPct, an.hist >= 0 ? 'var(--up)' : 'var(--dn)'),
    indCard('EMA 12/26', fmtPct(emaDiff), '', emaCol, emaCol === 'var(--up)' ? 'تقاطع المتوسطات صاعد' : 'تقاطع المتوسطات هابط', clamp(50 + emaDiff * 20, 3, 97), emaCol),
    indCard('بولينجر %B', (an.pctB * 100).toFixed(0), '%', bbCol, an.pctB > 1 ? 'السعر فوق الحد العلوي' : an.pctB < 0 ? 'السعر تحت الحد السفلي' : 'السعر داخل النطاق', clamp(an.pctB * 100, 2, 98), 'var(--vi)'),
    indCard('حجم التداول', an.volRatio.toFixed(2), '×', volCol, 'مقارنة بمتوسط آخر ٢٠ شمعة', clamp(an.volRatio * 40, 2, 100), volCol),
    indCard('التقلب ATR', an.atrPct.toFixed(2), '%', 'var(--gold)', 'متوسط المدى الحقيقي — حجم الوقف', clamp(an.atrPct * 18, 2, 100), 'var(--gold)'),
    indCard('الزخم ROC', fmtPct(an.roc), '', rocCol, 'تغير السعر خلال آخر ١٠ شموع', clamp(50 + an.roc * 7, 2, 98), rocCol),
    indCard('الدعم / المقاومة', fmtP(an.support), '', 'var(--cy)', `المقاومة عند ${fmtP(an.resistance)}`, clamp((price - an.support) / Math.max(an.resistance - an.support, price * 0.0001) * 100, 2, 98), 'var(--cy)')
  ].join('');
}

function indCard(title, value, unit, dot, desc, barW, barC) {
  return `<div class="ind">
    <div class="top"><span>${title}</span><span class="dot" style="background:${dot}"></span></div>
    <div class="val"><span dir="ltr">${value}</span>${unit ? `<small>${unit}</small>` : ''}</div>
    <div class="desc">${desc}</div>
    <div class="bar"><i style="width:${clamp(barW, 0, 100)}%;background:${barC}"></i></div>
  </div>`;
}

function renderPredPanel() {
  const streakEl = $('#predStreak');
  if (streakEl) streakEl.textContent = `سلسلة ${S.counters.streak} 🔥`;
  const activeWrap = $('#predActive');
  const form = $('#predForm');
  if (!activeWrap || !form) return;
  if (activePred) {
    const m = mk[activePred.sym];
    const cur = m ? m.price : activePred.start;
    const chg = (cur / activePred.start - 1) * 100;
    activeWrap.innerHTML = `
      <div class="pred-active">
        <div class="pa-top"><b>${activePred.sym} · ${activePred.dir === 'up' ? '📈 صعود' : '📉 هبوط'}</b>
          <span class="pa-count">⏳ ${activePred.left} شموع</span></div>
        <div class="pa-line"><span>سعر البداية</span><b>${fmtP(activePred.start)}</b></div>
        <div class="pa-line"><span>السعر الآن</span><b style="color:${chg >= 0 ? 'var(--up)' : 'var(--dn)'}">${fmtP(cur)} (${fmtPct(chg)})</b></div>
        <div class="pa-line"><span>الثقة</span><b>${'★'.repeat(activePred.conf)}${'☆'.repeat(5 - activePred.conf)}</b></div>
        <div class="pa-bar"><i style="width:${(3 - activePred.left) / 3 * 100}%"></i></div>
      </div>`;
    form.classList.add('hidden');
  } else {
    activeWrap.innerHTML = '';
    form.classList.remove('hidden');
    $$('.dir').forEach(b => b.classList.toggle('active', b.dataset.dir === predDraft.dir));
    const sl = $('#confSlider');
    if (sl) sl.value = predDraft.conf;
    updateConfUI();
  }
  const log = $('#predLog');
  if (!log) return;
  if (!S.predLog.length) {
    log.innerHTML = '<div class="empty-sm">لا توقعات بعد — ابدأ أول تحدٍ.</div>';
  } else {
    log.innerHTML = S.predLog.slice(0, 5).map(r => `
      <div class="plog">
        <span class="pd">${r.won ? '✅' : '❌'}</span>
        <span class="pn">${r.sym} ${r.dir === 'up' ? 'صعود' : 'هبوط'}</span>
        <b class="${r.won ? 'ok' : 'no'}">${fmtPct(r.chg)}</b>
        <small>${iso('+' + r.xp + ' XP')}</small>
      </div>`).join('');
  }
}

function updateConfUI() {
  const labels = ['منخفضة', 'متوسطة', 'عالية', 'عالية جداً', 'قصوى'];
  const conf = predDraft.conf;
  const lbl = $('#confLbl');
  if (lbl) lbl.textContent = labels[conf - 1];
  const xp = 20 + conf * 7 + Math.min(S.counters.streak, 5) * 4;
  const cash = 120 + conf * 40;
  const rp = $('#rewardPreview');
  if (rp) rp.innerHTML = `نجاح: <b dir="ltr">+${xp} XP</b> · <b>${fmtCash(cash)}</b> مكافأة بحثية<br><span class="bad">خطأ: <span dir="ltr">+6 XP</span> · ${fmtCash(-40)}</span>`;
}

function updatePredLive() {
  if (!activePred) return;
  const m = mk[activePred.sym];
  const cur = m ? m.price : activePred.start;
  const chg = (cur / activePred.start - 1) * 100;
  const el = $('.pa-count');
  if (el) el.textContent = `⏳ ${activePred.left} شموع`;
  const lines = $$('.pred-active .pa-line b');
  if (lines[1]) {
    lines[1].textContent = `${fmtP(cur)} (${fmtPct(chg)})`;
    lines[1].style.color = chg >= 0 ? 'var(--up)' : 'var(--dn)';
  }
  const bar = $('.pred-active .pa-bar i');
  if (bar) bar.style.width = `${(3 - activePred.left) / 3 * 100}%`;
}

function predResultHTML(r) {
  const dirTxt = r.dir === 'up' ? 'الصعود 📈' : 'الهبوط 📉';
  return `<div class="modal-big">${r.won ? '🎯' : '🧊'}</div>
    <div class="modal-title">${r.won ? 'توقع صحيح!' : 'التوقع لم يتحقق'}</div>
    <div class="modal-sub">${r.sym} — توقعت ${dirTxt} خلال ٣ شموع، وكان التغير الفعلي ${fmtPct(r.chg)}.</div>
    <div class="result-grid">
      <div><small>سعر البداية</small><b>${fmtP(r.start)}</b></div>
      <div><small>سعر النهاية</small><b>${fmtP(r.end)}</b></div>
      <div><small>نقاط الخبرة</small><b>${iso('+' + r.xp + ' XP')}</b></div>
      <div><small>مكافأة بحثية</small><b style="color:${r.cash >= 0 ? 'var(--up)' : 'var(--dn)'}">${fmtCash(r.cash)}</b></div>
    </div>
    <button class="btn primary full" data-close-modal>متابعة التحليل</button>`;
}

function renderPortfolio() {
  if (activeTab !== 'portfolio') return;
  const eq = equity();
  const pnl = eq - 10000;
  const openSyms = Object.keys(S.positions);
  const acc = S.counters.preds ? Math.round(S.counters.correct / S.counters.preds * 100) : null;
  $('#pfStats').innerHTML = `
    <div class="stat"><small>💎 صافي القيمة</small><b>${usd(eq)}</b><span class="sub" style="color:${pnl >= 0 ? 'var(--up)' : 'var(--dn)'}">${fmtPct(pnl / 10000 * 100)} من البداية</span></div>
    <div class="stat"><small>💵 نقد متاح</small><b>${usd(S.cash)}</b><span class="sub">${(S.cash / Math.max(eq, 1) * 100).toFixed(0)}% من المحفظة</span></div>
    <div class="stat"><small>📈 أرباح محققة</small><b style="color:${S.counters.realized >= 0 ? 'var(--up)' : 'var(--dn)'}">${fmtCash(S.counters.realized)}</b><span class="sub">${S.counters.closed} صفقة مغلقة</span></div>
    <div class="stat"><small>🎯 دقة التوقع</small><b>${acc == null ? '—' : acc + '%'}</b><span class="sub">${iso(S.counters.correct + ' / ' + S.counters.preds)} توقع</span></div>`;

  const posList = $('#posList');
  if (!openSyms.length) {
    posList.innerHTML = '<div class="empty-sm">لا مراكز مفتوحة — اختر عملة واشترِ من تبويب السوق.</div>';
  } else {
    posList.innerHTML = openSyms.map(sym => {
      const p = S.positions[sym], a = A[sym], price = mk[sym].price;
      const val = p.qty * price, pn = val - p.cost, pct = p.cost ? pn / p.cost * 100 : 0;
      return `<div class="pos-item">
        <div class="pi-top">${avatarHTML(a)}
          <b>${sym}</b>
          ${p.stop ? `<span class="sl-chip">وقف ${fmtP(p.stop)}</span>` : ''}
          <div class="pi-val"><b>${usd(val)}</b><small style="color:${pn >= 0 ? 'var(--up)' : 'var(--dn)'}">${fmtCash(pn)} (${fmtPct(pct)})</small></div>
        </div>
        <div class="pi-grid">
          <div>الكمية<b>${fmtN(p.qty, 4)}</b></div>
          <div>الدخول<b>${fmtP(p.avg)}</b></div>
          <div>السعر<b>${fmtP(price)}</b></div>
        </div>
        <div class="pi-actions">
          <button class="mini-btn" data-sell="${sym}">بيع المركز</button>
          <button class="mini-btn" data-analyze="${sym}">فتح التحليل</button>
        </div>
      </div>`;
    }).join('');
  }
  $('#posCount').textContent = openSyms.length;

  const hist = $('#histTable');
  const rows = S.history.slice(0, 15);
  hist.innerHTML = `<thead><tr><th>العملة</th><th>الدخول</th><th>الخروج</th><th>النتيجة</th><th>النسبة</th><th>السبب</th></tr></thead>
    <tbody>${rows.length ? rows.map(r => {
      const reason = r.reason === 'stop' ? '<span class="tag-reason">وقف</span>' : '<span class="tag-reason">يدوي</span>';
      return `<tr>
        <td><b>${r.sym}</b></td>
        <td>${fmtP(r.avg)}</td>
        <td>${fmtP(r.exit)}</td>
        <td class="${r.pnl >= 0 ? 'up' : 'down'}">${fmtCash(r.pnl)}</td>
        <td class="${r.pct >= 0 ? 'up' : 'down'}">${fmtPct(r.pct)}</td>
        <td>${reason}</td>
      </tr>`;
    }).join('') : '<tr><td colspan="6" style="text-align:center;color:var(--mut2);padding:18px">لا صفقات مغلقة بعد — أول صفقة تنتظرك.</td></tr>'}</tbody>`;
  $('#histCount').textContent = S.history.length;

  drawEquity();

  const cashPct = eq ? S.cash / eq * 100 : 100;
  let alloc = `<div class="alloc-row"><span class="an">💵 نقد</span><span class="ab"><i style="width:${clamp(cashPct, 0, 100)}%;background:#64769a"></i></span><b>${cashPct.toFixed(0)}%</b></div>`;
  openSyms.forEach(sym => {
    const p = S.positions[sym], val = p.qty * mk[sym].price;
    const pct = eq ? val / eq * 100 : 0;
    alloc += `<div class="alloc-row"><span class="an" style="color:${A[sym].color}">${sym}</span><span class="ab"><i style="width:${clamp(pct, 0, 100)}%;background:${A[sym].color}"></i></span><b>${pct.toFixed(0)}%</b></div>`;
  });
  $('#allocList').innerHTML = alloc;
}

function renderMissions() {
  if (activeTab !== 'missions') return;
  const li = levelInfo();
  $('#lvlOrb').textContent = li.lvl;
  $('#lvlRank').textContent = li.rank;
  const pct = clamp((S.xp - li.cur) / Math.max(1, li.next - li.cur) * 100, 0, 100);
  $('#xpFill2').style.width = pct + '%';
  $('#xpTxt2').innerHTML = `${iso(S.xp + ' XP')} · التالي عند ${iso(li.next + ' XP')}`;
  $('#lvlHint').textContent = li.lvl >= 6 ? 'أنت الآن من نخبة مكتب التحليل — حافظ على الدقة.' : 'أكمل المهام وثبّت توقعات صحيحة لترتفع في رتب مكتب التحليل.';
  $('#msAcc').textContent = S.counters.preds ? Math.round(S.counters.correct / S.counters.preds * 100) + '%' : '—';
  $('#msBest').textContent = S.counters.best;
  $('#msDone').textContent = iso(`${S.claimed.length} / ${MISSIONS.length}`);

  $('#missionList').innerHTML = MISSIONS.map(m => {
    const cur = Math.min(missionValue(m.metric), m.target);
    const done = missionValue(m.metric) >= m.target;
    const claimed = S.claimed.includes(m.id);
    const p = m.target ? clamp(cur / m.target * 100, 0, 100) : 0;
    return `<div class="mission${done ? ' done' : ''}">
      <div class="mic">${m.icon}</div>
      <div class="mbody">
        <b>${m.title}</b>
        <small>${m.desc}</small>
        <div class="mprog"><i style="width:${p}%"></i></div>
        <small style="margin-top:3px">${iso(cur + ' / ' + m.target)}</small>
      </div>
      <div class="m-end">
        <span class="mreward" dir="ltr">+${m.xp} XP · +$${m.cash}</span>
        ${claimed ? `<button class="claim claimed" disabled>تم ✓</button>` :
          done ? `<button class="claim" data-claim="${m.id}">استلم</button>` :
            `<button class="claim" disabled>قيد التنفيذ</button>`}
      </div>
    </div>`;
  }).join('');

  $('#achCount').textContent = iso(`${S.ach.length} / ${ACHS.length}`);
  $('#achGrid').innerHTML = ACHS.map(a => {
    const on = S.ach.includes(a.id);
    return `<div class="ach${on ? ' on' : ''}">
      <span class="ai">${a.icon}</span><b>${a.name}</b><small>${a.desc}</small>
    </div>`;
  }).join('');
}

/* ============================================================
   Feedback / overlays
   ============================================================ */
function toast(msg, kind = 'info', icon = '💡') {
  const box = $('#toasts');
  if (!box) return;
  const el = document.createElement('div');
  el.className = 'toast ' + kind;
  el.innerHTML = `<span class="ticon">${icon}</span><span>${msg}</span>`;
  box.appendChild(el);
  while (box.children.length > 4) box.firstChild.remove();
  setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 320); }, 3400);
}

function confetti(n = 26) {
  const colors = ['#43d9ff', '#2ee6a8', '#f5c451', '#8b7bff', '#ff5c7a'];
  for (let i = 0; i < n; i++) {
    const el = document.createElement('span');
    el.className = 'confetti';
    el.style.left = rand(4, 96) + 'vw';
    el.style.background = colors[Math.floor(Math.random() * colors.length)];
    el.style.setProperty('--dx', rand(-70, 70) + 'px');
    el.style.animationDelay = rand(0, .3) + 's';
    el.style.animationDuration = rand(1.3, 2.1) + 's';
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 2500);
  }
}

function showModal(html) {
  $('#modalBody').innerHTML = html;
  $('#modal').classList.add('open');
}
function closeModal() { $('#modal').classList.remove('open'); }

function askReset() {
  showModal(`<div class="modal-big">⚠️</div>
    <div class="modal-title">تصفير الحساب؟</div>
    <div class="modal-sub">سيتم حذف كل الصفقات والمهام والأوسمة ونقاط الخبرة. لا يمكن التراجع.</div>
    <div class="confirm-actions">
      <button class="btn ghost" data-close-modal>إلغاء</button>
      <button class="btn danger" data-confirm-reset>نعم، صفّر</button>
    </div>`);
}

/* ============================================================
   Navigation & selection
   ============================================================ */
function setTab(tab) {
  if (!['market', 'analyzer', 'portfolio', 'missions'].includes(tab)) return;
  activeTab = tab;
  $$('.navbtn[data-tab]').forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
  $$('.tab').forEach(s => s.classList.toggle('active', s.id === 'tab-' + tab));
  if (tab === 'market') { renderAssetHead(); renderMarketLive(); renderRadar(); }
  if (tab === 'analyzer') { buildAnChips(); renderAnalysis(); }
  if (tab === 'portfolio') { renderPortfolio(); }
  if (tab === 'missions') { renderMissions(); }
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function selectAsset(sym) {
  if (!A[sym] || !mk[sym]) return;
  selected = sym;
  if (!S.counters.viewed.includes(sym)) {
    S.counters.viewed.push(sym);
    toast(`تمت إضافة ${sym} إلى قائمة التحليل`, 'info', '🧭');
  }
  predDraft.dir = analyze(sym).score >= 0 ? 'up' : 'down';
  hoverIdx = null;
  const tip = $('#chartTip');
  if (tip) tip.style.display = 'none';
  $$('.coin[data-sym], .radar-item[data-sym]').forEach(c => c.classList.toggle('active', c.dataset.sym === sym));
  renderAssetHead();
  renderMarketLive();
  renderTrade();
  renderAnalysis();
  renderPredPanel();
  checkAch();
  save();
}

function renderAll() {
  renderHeader();
  renderAssetHead();
  renderTrade();
  if (activeTab === 'market') renderMarketLive();
  if (activeTab === 'analyzer') renderAnalysis();
  if (activeTab === 'portfolio') renderPortfolio();
  if (activeTab === 'missions') renderMissions();
  renderPredPanel();
}

/* ============================================================
   Events
   ============================================================ */
function handleInspect(e) {
  const cv = $('#mainChart');
  if (!cv || activeTab !== 'market' || !chartGeo) return;
  const m = mk[selected];
  if (!m) return;
  const rect = cv.getBoundingClientRect();
  const x = e.clientX - rect.left;
  const idx = clamp(chartGeo.start + Math.floor((x - chartGeo.padL) / chartGeo.step), chartGeo.start, chartGeo.start + chartGeo.n - 1);
  const c = m.candles[idx];
  if (!c) return;
  hoverIdx = idx;
  drawMainChart();
  const tip = $('#chartTip');
  if (!tip) return;
  tip.style.display = 'block';
  tip.innerHTML = `<b>${timeStr(c.t)}</b>
    <div class="r"><span>افتتاح</span><b>${fmtP(c.o)}</b></div>
    <div class="r"><span>أعلى</span><b>${fmtP(c.h)}</b></div>
    <div class="r"><span>أدنى</span><b>${fmtP(c.l)}</b></div>
    <div class="r"><span>إغلاق</span><b style="color:${c.c >= c.o ? 'var(--up)' : 'var(--dn)'}">${fmtP(c.c)}</b></div>
    <div class="r"><span>الحجم</span><b>${fmtVol(c.v)}</b></div>`;
  const tw = tip.offsetWidth;
  tip.style.left = clamp(x + 14, 4, rect.width - tw - 4) + 'px';
  tip.style.top = clamp(e.clientY - rect.top - 82, 4, rect.height - 140) + 'px';
}

function hideInspect() {
  hoverIdx = null;
  const tip = $('#chartTip');
  if (tip) tip.style.display = 'none';
  drawMainChart();
}

function bindEvents() {
  document.addEventListener('click', e => {
    const nav = e.target.closest('[data-tab]');
    if (nav) { setTab(nav.dataset.tab); return; }

    const go = e.target.closest('[data-goto]');
    if (go) { setTab(go.dataset.goto); return; }

    const closeBtn = e.target.closest('[data-close-modal]');
    if (closeBtn) { closeModal(); return; }

    const confirmReset = e.target.closest('[data-confirm-reset]');
    if (confirmReset) {
      hardReset();
      return;
    }

    const coin = e.target.closest('.coin[data-sym], .radar-item[data-sym]');
    if (coin) { selectAsset(coin.dataset.sym); return; }

    const analyzeBtn = e.target.closest('[data-analyze]');
    if (analyzeBtn) { selectAsset(analyzeBtn.dataset.analyze); setTab('analyzer'); return; }

    const tool = e.target.closest('[data-tool]');
    if (tool) {
      const k = tool.dataset.tool;
      S.settings[k] = !S.settings[k];
      tool.classList.toggle('on', !!S.settings[k]);
      save();
      drawMainChart();
      return;
    }

    const pct = e.target.closest('[data-pct]');
    if (pct) {
      const v = Math.max(50, Math.floor(S.cash * Number(pct.dataset.pct) / 100));
      const inp = $('#buyAmt');
      if (inp) inp.value = Math.min(v, Math.floor(S.cash));
      return;
    }

    const dir = e.target.closest('.dir[data-dir]');
    if (dir) {
      predDraft.dir = dir.dataset.dir;
      $$('.dir').forEach(b => b.classList.toggle('active', b.dataset.dir === predDraft.dir));
      return;
    }

    const claim = e.target.closest('[data-claim]');
    if (claim) { claimMission(claim.dataset.claim); return; }

    const sell = e.target.closest('[data-sell]');
    if (sell) { sellPosition(sell.dataset.sell); return; }
  });

  const modal = $('#modal');
  if (modal) modal.addEventListener('click', e => { if (e.target === modal) closeModal(); });

  const buyBtn = $('#buyBtn');
  if (buyBtn) buyBtn.addEventListener('click', buySelected);
  const sellBtn = $('#sellBtn');
  if (sellBtn) sellBtn.addEventListener('click', () => sellPosition(selected));

  const stopOn = $('#stopOn');
  if (stopOn) stopOn.addEventListener('change', () => {
    const row = $('#stopRow');
    if (row) row.classList.toggle('hidden', !stopOn.checked);
    if (stopOn.checked) {
      const an = analyze(selected);
      const inp = $('#stopPrice');
      if (inp) inp.value = (mk[selected].price - an.atr * 1.3).toFixed(dec(mk[selected].price));
    }
  });

  const stopAuto = $('#stopAuto');
  if (stopAuto) stopAuto.addEventListener('click', () => {
    const an = analyze(selected);
    const inp = $('#stopPrice');
    if (inp) inp.value = (mk[selected].price - an.atr * 1.3).toFixed(dec(mk[selected].price));
  });

  const conf = $('#confSlider');
  if (conf) conf.addEventListener('input', () => {
    predDraft.conf = clamp(Number(conf.value) || 3, 1, 5);
    updateConfUI();
  });

  const predBtn = $('#predBtn');
  if (predBtn) predBtn.addEventListener('click', startPrediction);

  const newTipBtn = $('#newTip');
  if (newTipBtn) newTipBtn.addEventListener('click', newTip);

  const helpBtn = $('#helpBtn');
  if (helpBtn) helpBtn.addEventListener('click', () => {
    const intro = $('#intro');
    if (intro) intro.classList.add('open');
  });

  const muteBtn = $('#muteBtn');
  if (muteBtn) muteBtn.addEventListener('click', () => {
    S.settings.mute = !S.settings.mute;
    muteBtn.textContent = S.settings.mute ? '🔇' : '🔊';
    save();
    if (!S.settings.mute) sfx('xp');
  });

  const resetBtn = $('#resetBtn');
  if (resetBtn) resetBtn.addEventListener('click', askReset);

  const introBtn = $('#introBtn');
  if (introBtn) introBtn.addEventListener('click', () => {
    S.seen = true;
    save();
    const intro = $('#intro');
    if (intro) intro.classList.remove('open');
    sfx('lock');
    toast('مرحباً بك في مكتب التحليل — السوق يتحرك الآن!', 'ok', '🚀');
  });

  const chart = $('#mainChart');
  if (chart) {
    chart.addEventListener('pointermove', e => {
      if (e.pointerType === 'mouse' || e.buttons || e.pointerType === 'pen') handleInspect(e);
    });
    chart.addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse') handleInspect(e); });
    chart.addEventListener('pointerleave', hideInspect);
    chart.addEventListener('pointerup', e => { if (e.pointerType === 'mouse') return; setTimeout(hideInspect, 900); });
  }

  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') closeModal();
  });

  let rzT = null;
  window.addEventListener('resize', () => {
    clearTimeout(rzT);
    rzT = setTimeout(() => {
      drawMainChart(); drawProjection(); drawEquity();
      $$('.spark').forEach(drawSpark);
      if (activeTab === 'market') renderMarketLive();
      if (activeTab === 'analyzer') renderAnalysis();
    }, 160);
  });

  window.addEventListener('beforeunload', save);
}

/* ============================================================
   Boot
   ============================================================ */
function init() {
  initMarkets();
  buildCoinRail();
  buildTicker();
  buildAnChips();
  const tipEl = $('#tipText');
  if (tipEl) tipEl.textContent = TIPS[S.tipIdx % TIPS.length];
  const muteBtn = $('#muteBtn');
  if (muteBtn) muteBtn.textContent = S.settings.mute ? '🔇' : '🔊';
  if (!S.counters.viewed.includes(selected)) S.counters.viewed.push(selected);
  if (!S.equity.length) S.equity.push({ t: Date.now(), eq: equity() });
  renderHeader();
  renderAssetHead();
  renderTrade();
  renderPredPanel();
  renderMarketLive();
  renderRadar();
  ($('#stopOn') || {}).checked = false;
  const intro = $('#intro');
  if (S.seen) {
    if (intro) intro.classList.remove('open');
  }
  buildAnChips();
  $$('.tool').forEach(t => t.classList.toggle('on', !!S.settings[t.dataset.tool]));
  bindEvents();
  save();
  requestAnimationFrame(() => {
    drawMainChart();
    drawGauge($('#miniGauge'), analyze(selected).score);
  });
  setInterval(loop, 1000);
}

init();
