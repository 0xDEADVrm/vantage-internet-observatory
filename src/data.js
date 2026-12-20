// Data layer. Default source is a deterministic synthetic generator so the
// dashboard works offline and anywhere. A live adapter can be enabled by
// setting VITE_API_BASE to a proxy (see worker/proxy.js).
import { COUNTRY_WEIGHTS, CAPITALS } from './geo.js';

const API_BASE = import.meta.env?.VITE_API_BASE || '';
export const SOURCE = API_BASE ? 'live' : 'demo';

// ---------- seeded randomness ----------
function hash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
export function rng(seed) {
  let a = typeof seed === 'string' ? hash(seed) : seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const pick = (r, arr) => arr[Math.floor(r() * arr.length)];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export const RANGES = {
  '24h': { label: 'Last 24 hours', points: 96, stepMin: 15 },
  '7d': { label: 'Last 7 days', points: 168, stepMin: 60 },
  '30d': { label: 'Last 30 days', points: 180, stepMin: 240 },
  '1y': { label: 'Last 12 months', points: 365, stepMin: 1440 }
};

const NOW = () => { const d = new Date(); d.setSeconds(0, 0); return d; };

// ---------- country-level values ----------
let countryNames = [];
export function setCountries(names) { countryNames = names; }
export function countries() { return countryNames; }

export function trafficShare(name) {
  const w = COUNTRY_WEIGHTS[name];
  if (w) return w;
  return 0.2 + rng('share' + name)() * 1.8;
}

export function countryMetric(name, metric) {
  const r = rng(metric + ':' + name);
  const w = trafficShare(name);
  switch (metric) {
    case 'traffic': return w;
    case 'ipv6': return clamp(5 + r() * 55 + (w > 20 ? 12 : 0), 0, 78);
    case 'bots': return clamp(18 + r() * 30, 8, 62);
    case 'attacks': return Math.pow(r(), 2.2) * w * 1.4;
    case 'http3': return clamp(20 + r() * 25, 10, 55);
    case 'pq': return clamp(25 + r() * 35 + (w > 20 ? 8 : 0), 5, 70);
    case 'mobile': return clamp(35 + r() * 45, 20, 88);
    case 'speed': return Math.round(15 + r() * 220 + w * 0.6);
    default: return r() * 100;
  }
}

export const METRICS = {
  traffic: { label: 'Traffic share', unit: '', desc: 'Share of traffic by total bytes.', fmt: v => v.toFixed(1) },
  ipv6: { label: 'IPv6 adoption', unit: '%', desc: 'Share of requests over IPv6.', fmt: v => v.toFixed(1) + '%' },
  bots: { label: 'Bot traffic', unit: '%', desc: 'Share of HTML requests from automated clients.', fmt: v => v.toFixed(1) + '%' },
  attacks: { label: 'Attack origin', unit: '', desc: 'Relative volume of mitigated attack traffic by source.', fmt: v => v.toFixed(2) },
  pq: { label: 'Post-quantum TLS', unit: '%', desc: 'Share of TLS 1.3 handshakes using hybrid PQ key agreement.', fmt: v => v.toFixed(1) + '%' },
  speed: { label: 'Median speed', unit: 'Mbps', desc: 'Median download throughput (Mbps).', fmt: v => Math.round(v) + ' Mbps' }
};

// ---------- time series ----------
export function timeseries(key, scope = 'Worldwide', range = '7d', opts = {}) {
  const R = RANGES[range];
  const r = rng(`${key}|${scope}|${range}`);
  const now = NOW().getTime();
  const out = [];
  const base = opts.base ?? 100;
  const amp = opts.amp ?? 0.28;
  const tzShift = scope === 'Worldwide' ? 0 : (CAPITALS[scope]?.[0] ?? 0) / 15;
  const outages = scope === 'Worldwide' ? [] : outagesFor(scope);
  let drift = 0;
  for (let i = R.points - 1; i >= 0; i--) {
    const t = now - i * R.stepMin * 60000;
    const d = new Date(t);
    const hour = (d.getUTCHours() + d.getUTCMinutes() / 60 + tzShift + 24) % 24;
    const dow = d.getUTCDay();
    drift += (r() - 0.5) * 0.02;
    drift *= 0.97;
    let diurnal = range === '1y' ? 0 : Math.sin(((hour - 9) / 24) * Math.PI * 2) * amp;
    const weekend = dow === 0 || dow === 6 ? -0.05 : 0;
    const season = range === '1y' ? Math.sin((d.getUTCMonth() / 12) * Math.PI * 2) * 0.08 + (out.length / R.points) * 0.18 : 0;
    let v = base * (1 + diurnal + weekend + season + drift + (r() - 0.5) * (opts.noise ?? 0.05));
    for (const o of outages) if (t >= o.start && t <= (o.end ?? now)) v *= 1 - o.depth;
    out.push({ t: new Date(t), v: Math.max(0, v) });
  }
  return out;
}

export function compareSeries(scope, range) {
  // previous period overlay
  return timeseries('traffic-prev', scope, range, { noise: 0.06 }).map(d => ({ ...d, v: d.v * 0.93 }));
}

export function heatmap(scope) {
  const r = rng('heat' + scope);
  const cells = [];
  for (let d = 0; d < 7; d++) for (let h = 0; h < 24; h++) {
    const v = 0.5 + 0.5 * Math.sin(((h - 8) / 24) * Math.PI * 2) + (d >= 5 ? -0.15 : 0) + (r() - 0.5) * 0.15;
    cells.push({ d, h, v: clamp(v, 0, 1) });
  }
  return cells;
}

// ---------- AI & bots ----------
export function botBreakdown(scope) {
  const r = rng('bots' + scope);
  const bot = scope === 'Worldwide' ? 31.4 : countryMetric(scope, 'bots');
  const verified = bot * (0.35 + r() * 0.2);
  return { human: 100 - bot, bot, verified, unverified: bot - verified, score: (bot / 10).toFixed(1) };
}

export function crawlPurpose(scope) {
  const r = rng('crawl' + scope);
  const raw = { Training: 40 + r() * 20, Search: 20 + r() * 12, 'User action': 8 + r() * 10, Mixed: 5 + r() * 6, Undeclared: 4 + r() * 6 };
  const s = Object.values(raw).reduce((a, b) => a + b, 0);
  return Object.entries(raw).map(([k, v]) => ({ k, v: (v / s) * 100 }));
}

const CRAWLERS = ['Atlas Indexer', 'Lumen AI Crawler', 'Northwind Search', 'Quill Assistant', 'Halcyon Trainer', 'Corvid Archive', 'Meridian Ads Bot', 'Sable Preview'];
export function topCrawlers(scope) {
  const r = rng('crawlers' + scope);
  return CRAWLERS.map(k => ({ k, v: 2 + r() * 22, ratio: Math.round(5 + Math.pow(r(), 2) * 40000), trend: (r() - 0.4) * 30 }))
    .sort((a, b) => b.v - a.v);
}

export function aiTraffic(scope, range) {
  return {
    training: timeseries('ai-train', scope, range, { base: 55, amp: 0.1, noise: 0.1 }),
    search: timeseries('ai-search', scope, range, { base: 28, amp: 0.15, noise: 0.08 }),
    user: timeseries('ai-user', scope, range, { base: 17, amp: 0.4, noise: 0.08 })
  };
}

// ---------- outages ----------
const CAUSES = ['Power outage', 'Cable cut', 'Government directed', 'Severe weather', 'Technical problem', 'Military action', 'Maintenance'];
const OUTAGE_COUNTRIES = ['Syria', 'Iraq', 'Sudan', 'Pakistan', 'Cuba', 'Haiti', 'Venezuela', 'Kenya', 'Nigeria', 'Ukraine', 'Iran', 'Libya', 'Yemen', 'Myanmar', 'Afghanistan', 'Somalia', 'Bangladesh', 'Ethiopia', 'Senegal', 'Mozambique', 'Tanzania', 'Dem. Rep. Congo', 'Algeria', 'Ecuador'];
let _outages;
export function outages() {
  if (_outages) return _outages;
  const r = rng('outages-v2');
  const now = NOW().getTime();
  _outages = Array.from({ length: 26 }, (_, i) => {
    const country = pick(r, OUTAGE_COUNTRIES);
    const start = now - Math.floor(r() * 29 * 864e5) - 3600e3;
    const ongoing = i < 3;
    const dur = (0.5 + r() * 30) * 3600e3;
    const cause = pick(r, CAUSES);
    const scope = r() < 0.55 ? 'Nationwide' : pick(r, ['Regional', 'Single network', 'Multiple networks']);
    const depth = scope === 'Nationwide' ? 0.55 + r() * 0.4 : 0.15 + r() * 0.35;
    return {
      id: 'OUT-' + (1000 + i), country, cause, scope, depth,
      start: ongoing ? now - Math.floor((1 + r() * 10) * 3600e3) : start,
      end: ongoing ? null : Math.min(now, start + dur),
      asn: 64496 + Math.floor(r() * 15),
      verified: r() > 0.25
    };
  }).sort((a, b) => b.start - a.start);
  return _outages;
}
export function outagesFor(country) { return outages().filter(o => o.country === country); }

// ---------- popularity ----------
const DOMAINS = ['search', 'video', 'social', 'mail', 'shop', 'news', 'cloud', 'maps', 'music', 'chat', 'ai-assistant', 'docs', 'games', 'wiki', 'pay', 'travel', 'stream', 'photos', 'dev', 'learn'];
const CATS = { search: 'Search', video: 'Video', social: 'Social', mail: 'Email', shop: 'E-commerce', news: 'News', cloud: 'Technology', maps: 'Technology', music: 'Streaming', chat: 'Messaging', 'ai-assistant': 'AI', docs: 'Productivity', games: 'Gaming', wiki: 'Reference', pay: 'Finance', travel: 'Travel', stream: 'Streaming', photos: 'Social', dev: 'Technology', learn: 'Education' };
export function topDomains(scope, category = 'All') {
  const r = rng('dom' + scope);
  let list = DOMAINS.map(d => ({ k: d + '.example', cat: CATS[d], score: r(), move: Math.round((r() - 0.5) * 8) }))
    .sort((a, b) => b.score - a.score)
    .map((d, i) => ({ ...d, rank: i + 1 }));
  if (category !== 'All') list = list.filter(d => d.cat === category);
  return list;
}
export const DOMAIN_CATS = ['All', ...new Set(Object.values(CATS))];

// ---------- security ----------
export function attackStats(scope, range) {
  const r = rng('atk' + scope + range);
  return {
    l7: timeseries('l7', scope, range, { base: 60, amp: 0.1, noise: 0.35 }),
    l3: timeseries('l3', scope, range, { base: 40, amp: 0.05, noise: 0.6 }),
    vectors: [
      ['HTTP flood', 35 + r() * 10], ['UDP flood', 15 + r() * 8], ['SYN flood', 12 + r() * 6],
      ['DNS amplification', 6 + r() * 5], ['Credential stuffing', 6 + r() * 6], ['SQL injection', 3 + r() * 4],
      ['Path traversal', 2 + r() * 3], ['Other', 3 + r() * 3]
    ].map(([k, v]) => ({ k, v })),
    industries: ['Gaming', 'Finance', 'Telecom', 'Retail', 'Government', 'Healthcare', 'Media', 'Crypto']
      .map(k => ({ k, v: 3 + r() * 25 })).sort((a, b) => b.v - a.v),
    peak: { tbps: (2 + r() * 28).toFixed(1), mpps: Math.round(800 + r() * 4000), mrps: Math.round(50 + r() * 400) },
    mitigated: Math.round(1.2e9 + r() * 4e9)
  };
}

export function attackArcs(n = 14) {
  const r = rng('arcs' + Math.floor(Date.now() / 6000));
  const src = Object.keys(CAPITALS);
  return Array.from({ length: n }, () => {
    const a = pick(r, src); let b = pick(r, src);
    while (b === a) b = pick(r, src);
    return { from: CAPITALS[a], to: CAPITALS[b], fromName: a, toName: b, size: r() };
  });
}

// ---------- protocols ----------
export function protocols(scope) {
  const r = rng('proto' + scope);
  const h3 = scope === 'Worldwide' ? 31.2 : countryMetric(scope, 'http3');
  const h2 = 52 + r() * 8; const h1 = Math.max(2, 100 - h3 - h2);
  const ipv6 = scope === 'Worldwide' ? 38.6 : countryMetric(scope, 'ipv6');
  const pq = scope === 'Worldwide' ? 46.3 : countryMetric(scope, 'pq');
  return {
    http: [{ k: 'HTTP/3', v: h3 }, { k: 'HTTP/2', v: h2 }, { k: 'HTTP/1.x', v: h1 }],
    ip: [{ k: 'IPv6', v: ipv6 }, { k: 'IPv4', v: 100 - ipv6 }],
    tls: [{ k: 'TLS 1.3', v: 68 + r() * 8 }, { k: 'TLS 1.2', v: 20 + r() * 6 }, { k: 'QUIC', v: 4 + r() * 3 }, { k: 'TLS ≤1.1', v: 0.3 + r() }],
    pq, pqSeries: timeseries('pq', scope, '1y', { base: pq * 0.7, noise: 0.01 }),
    device: [{ k: 'Mobile', v: countryMetric(scope === 'Worldwide' ? 'India' : scope, 'mobile') }],
    browsers: ['Chromium-based', 'WebKit-based', 'Gecko-based', 'Other'].map((k, i) => ({ k, v: [64, 22, 6, 8][i] + (r() - 0.5) * 6 })),
    os: ['Android', 'Windows', 'iOS', 'macOS', 'Linux', 'Other'].map((k, i) => ({ k, v: [38, 27, 19, 8, 3, 5][i] + (r() - 0.5) * 4 }))
  };
}

// ---------- routing ----------
export function bgpEvents() {
  const r = rng('bgp');
  const now = Date.now();
  const kinds = ['Possible hijack', 'Route leak', 'Origin change', 'MOAS conflict', 'RPKI invalid'];
  return Array.from({ length: 14 }, (_, i) => {
    const k = pick(r, kinds);
    return {
      id: 'BGP-' + (5000 + i), kind: k,
      prefix: `${pick(r, ['192.0.2', '198.51.100', '203.0.113'])}.0/24`,
      origin: 64496 + Math.floor(r() * 15), victim: 64496 + Math.floor(r() * 15),
      confidence: Math.round(40 + r() * 60),
      t: now - Math.floor(r() * 7 * 864e5), duration: Math.round(1 + r() * 300)
    };
  }).sort((a, b) => b.t - a.t);
}
export function rpki(scope) {
  const r = rng('rpki' + scope);
  const valid = 48 + r() * 25; const invalid = 0.5 + r() * 1.5;
  return [{ k: 'Valid', v: valid }, { k: 'Not found', v: 100 - valid - invalid }, { k: 'Invalid', v: invalid }];
}

// ---------- headline insights ("Caught on Vantage") ----------
export function insights() {
  const o = outages();
  const big = o.filter(x => x.scope === 'Nationwide').slice(0, 2);
  const cards = big.map(x => ({
    tag: 'Outage', title: `${x.scope} disruption in ${x.country}`,
    body: `Traffic dropped about ${Math.round(x.depth * 100)}% below expected levels. Attributed cause: ${x.cause.toLowerCase()}.`,
    when: x.start, link: { tab: 'outages', loc: x.country }
  }));
  cards.push({ tag: 'AI', title: 'Training crawls keep outpacing referrals', body: 'For every visitor referred back by AI crawlers, thousands of pages are fetched for training. Crawl-to-refer ratios are widening.', when: Date.now() - 2 * 864e5, link: { tab: 'bots' } });
  cards.push({ tag: 'Security', title: `Record ${attackStats('Worldwide', '30d').peak.tbps} Tbps volumetric attack mitigated`, body: 'A short-lived UDP flood peaked in under a minute and was mitigated automatically at the edge.', when: Date.now() - 4 * 864e5, link: { tab: 'security' } });
  cards.push({ tag: 'Protocols', title: 'Post-quantum encryption crosses 46% of human traffic', body: 'Hybrid key agreement is now the default in major browsers, pushing PQ-protected handshakes to a new high.', when: Date.now() - 6 * 864e5, link: { tab: 'protocols' } });
  return cards;
}

// ---------- live adapter (optional) ----------
export async function liveTraffic(scope, range) {
  if (!API_BASE) return null;
  try {
    const p = new URLSearchParams({ range, location: scope });
    const res = await fetch(`${API_BASE}/traffic?${p}`);
    if (!res.ok) throw new Error(res.status);
    const j = await res.json();
    return j.series.map(d => ({ t: new Date(d.t), v: d.v }));
  } catch (e) {
    console.warn('[vantage] live adapter failed, using demo data', e);
    return null;
  }
}
