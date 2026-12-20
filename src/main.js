import './styles.css';
import * as d3 from 'd3';
import { createMap } from './map.js';
import * as D from './data.js';
import { lineChart, legend, donut, barList, stackBar, heatmap, sparkline, download, svgToPNG, tip } from './charts.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const fmtAgo = t => { const s = (Date.now() - t) / 1000; if (s < 3600) return Math.round(s / 60) + 'm ago'; if (s < 86400) return Math.round(s / 3600) + 'h ago'; return Math.round(s / 86400) + 'd ago'; };
const fmtDur = ms => { const h = ms / 3600e3; return h < 1 ? Math.round(h * 60) + 'm' : h < 48 ? h.toFixed(1) + 'h' : Math.round(h / 24) + 'd'; };
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const TABS = [
  ['traffic', 'Traffic'], ['bots', 'AI & Bots'], ['outages', 'Outages'], ['popularity', 'Popularity'],
  ['security', 'Security'], ['protocols', 'Protocols'], ['routing', 'Routing']
];

// ---------- state with URL sync ----------
const state = { tab: 'traffic', loc: 'Worldwide', range: '7d', metric: 'traffic', compare: '', live: true, cat: 'All' };
function readHash() {
  const p = new URLSearchParams(location.hash.slice(1));
  for (const k of Object.keys(state)) if (p.has(k)) state[k] = k === 'live' ? p.get(k) !== '0' : p.get(k);
  if (!TABS.some(t => t[0] === state.tab)) state.tab = 'traffic';
  if (!D.RANGES[state.range]) state.range = '7d';
}
function writeHash() {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(state)) if (v !== '' && v !== true && v !== 'All') p.set(k, v === false ? '0' : v);
  history.replaceState(null, '', '#' + p);
}
function set(patch) { Object.assign(state, patch); writeHash(); render(); }

// ---------- theme ----------
const theme = localStorage.getItem('vantage-theme') || (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark');
document.documentElement.dataset.theme = theme;
function toggleTheme() {
  const t = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = t; localStorage.setItem('vantage-theme', t);
  map.repaint(); render();
}

// ---------- layout ----------
$('#app').innerHTML = `
<a class="skip" href="#main">Skip to content</a>
<header class="top">
  <a class="brand" href="#" aria-label="Vantage home">
    <svg viewBox="0 0 32 32" width="26" height="26" aria-hidden="true"><defs><linearGradient id="lg" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stop-color="var(--c1)"/><stop offset="1" stop-color="var(--c2)"/></linearGradient></defs><circle cx="16" cy="16" r="14" fill="none" stroke="url(#lg)" stroke-width="2.5"/><circle cx="16" cy="16" r="8" fill="none" stroke="url(#lg)" stroke-width="2" opacity=".6"/><path d="M16 16 L27 8" stroke="url(#lg)" stroke-width="2.5" stroke-linecap="round"/><circle cx="16" cy="16" r="2.5" fill="var(--c1)"/></svg>
    <span>Vantage</span><small>Internet Observatory</small>
  </a>
  <nav class="tabs" role="tablist" aria-label="Sections">${TABS.map(([k, l], i) => `<button role="tab" data-tab="${k}" title="${l} (${i + 1})">${l}</button>`).join('')}</nav>
  <div class="top-actions">
    <button class="search-btn" id="openPalette" aria-label="Search (Ctrl+K)"><svg viewBox="0 0 24 24" width="16"><circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" stroke-width="2"/><path d="m20 20-4-4" stroke="currentColor" stroke-width="2"/></svg><span>Search countries, domains, ASNs…</span><kbd>⌘K</kbd></button>
    <button class="icon-btn" id="liveBtn" aria-pressed="true" title="Toggle live updates (L)"><span class="dot"></span>Live</button>
    <button class="icon-btn" id="themeBtn" title="Toggle theme (T)" aria-label="Toggle theme"><svg viewBox="0 0 24 24" width="18"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z" fill="currentColor"/></svg></button>
  </div>
</header>

<main id="main">
  <section class="hero">
    <div class="yir"><div><span class="eyebrow">Vantage Annual Report</span><h2>Year in Review <em>2026</em></h2><p>Twelve months of Internet trends, outages and attacks — in one interactive story.</p></div><button class="pill" data-go="range:1y">Explore the year →</button></div>
    <div class="hero-row">
      <div><h1 id="title">Worldwide</h1><p class="sub">Internet trends, outages and threats observed across a global edge network.</p></div>
      <div class="controls">
        <label class="sel"><span>Location</span><select id="locSel" aria-label="Location"></select></label>
        <div class="seg" id="rangeSeg" role="radiogroup" aria-label="Time range">${Object.keys(D.RANGES).map(r => `<button role="radio" data-range="${r}">${r}</button>`).join('')}</div>
      </div>
    </div>
    <div class="ask">
      <svg viewBox="0 0 24 24" width="18" aria-hidden="true"><path d="M12 2l2.4 6.6L21 11l-6.6 2.4L12 20l-2.4-6.6L3 11l6.6-2.4z" fill="var(--c2)"/></svg>
      <input id="askIn" placeholder="Ask anything — “outages in Pakistan”, “bot traffic in Germany”, “compare Japan and Brazil”" aria-label="Ask Vantage">
      <button id="askBtn" class="pill sm">Ask</button>
    </div>
    <div id="askOut" class="ask-out" aria-live="polite"></div>
  </section>

  <section class="kpis" id="kpis" aria-label="Key indicators"></section>

  <section class="card map-card">
    <div class="map-head">
      <div class="seg" id="metricSeg" role="radiogroup" aria-label="Map layer">${Object.entries(D.METRICS).map(([k, m]) => `<button role="radio" data-metric="${k}">${m.label}</button>`).join('')}</div>
      <div class="toggles">
        <label><input type="checkbox" data-layer="sites" checked> Edge sites</label>
        <label><input type="checkbox" data-layer="outages" checked> Outages</label>
        <label><input type="checkbox" data-layer="arcs"> Live attacks</label>
      </div>
    </div>
    <div class="map-wrap" id="mapWrap">
      <div class="hint">☝ Click a country to explore data</div>
      <div class="zoom"><button data-z="in" aria-label="Zoom in">+</button><button data-z="out" aria-label="Zoom out">−</button><button data-z="reset" aria-label="Reset view">⟲</button><button data-z="full" aria-label="Fullscreen">⛶</button><button data-z="png" aria-label="Download map as PNG">⇩</button></div>
      <div id="map"></div>
    </div>
    <div class="map-legend">
      <div><b id="lgTitle"></b><span id="lgDesc"></span></div>
      <div class="ramp"><span>0</span><i></i><span>Max</span></div>
      <div class="lg-keys"><span><b class="k-out">▲</b> Internet outage</span><span><b class="k-site">●</b> Edge location</span><span><b class="k-arc">⌒</b> Attack flow</span></div>
    </div>
  </section>

  <section class="ticker" id="ticker" aria-label="Live event feed"><span class="tk-l">LIVE</span><div class="tk-track" id="tkTrack"></div></section>

  <section class="explore">
    <div class="sec-h"><h2>Explore</h2><div class="sec-actions"><span id="cmpChip"></span><button class="pill sm ghost" id="cmpBtn">Compare…</button><button class="pill sm ghost" id="shareBtn">Copy link</button></div></div>
    <div id="panel" class="panel" role="tabpanel"></div>
  </section>

  <section class="caught">
    <div class="sec-h"><div><h2>Caught on Vantage</h2><p class="sub">Notable events detected across the network.</p></div></div>
    <div class="cards" id="insights"></div>
  </section>

  <section class="about">
    <div class="sec-h"><div><h2>How Vantage works</h2><p class="sub">Independent visibility from many vantage points.</p></div></div>
    <div class="about-grid">
      <article><svg viewBox="0 0 24 24" width="28"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18" fill="none" stroke="currentColor" stroke-width="1.5"/></svg><h3>Global coverage</h3><p>Measurements are aggregated from edge locations across every continent, revealing patterns across regions.</p></article>
      <article><svg viewBox="0 0 24 24" width="28"><path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21Z" fill="none" stroke="currentColor" stroke-width="1.5"/><circle cx="12" cy="9.5" r="2.5" fill="none" stroke="currentColor" stroke-width="1.5"/></svg><h3>Independent vantage points</h3><p>Comparing signals across locations distinguishes a local event from a broader, Internet-wide change.</p></article>
      <article><svg viewBox="0 0 24 24" width="28"><path d="M3 20h18M5 16l4-5 4 3 6-8" fill="none" stroke="currentColor" stroke-width="1.5"/></svg><h3>Real measurements</h3><p>Built on traffic and protocol signals — request volume, DNS behaviour, routing and reachability.</p></article>
      <article><svg viewBox="0 0 24 24" width="28"><path d="M4 6h16M4 12h10M4 18h6" stroke="currentColor" stroke-width="1.5"/><circle cx="18" cy="16" r="3" fill="none" stroke="currentColor" stroke-width="1.5"/></svg><h3>Open & exportable</h3><p>Every chart exports to CSV or PNG, every view has a shareable URL, and a pluggable adapter connects real data sources.</p></article>
    </div>
  </section>
</main>

<aside class="drawer" id="drawer" aria-hidden="true" aria-label="Country details"></aside>
<div class="scrim" id="scrim"></div>

<div class="palette" id="palette" role="dialog" aria-modal="true" aria-label="Search" hidden>
  <div class="pal-box"><input id="palIn" placeholder="Search countries, domains, outages, ASNs, or commands…" autocomplete="off"><ul id="palList" role="listbox"></ul><div class="pal-f"><kbd>↑↓</kbd> navigate <kbd>↵</kbd> open <kbd>esc</kbd> close</div></div>
</div>

<div class="palette" id="help" role="dialog" aria-modal="true" aria-label="Keyboard shortcuts" hidden>
  <div class="pal-box help"><h3>Keyboard shortcuts</h3>
  <dl><dt><kbd>⌘K</kbd> / <kbd>/</kbd></dt><dd>Search</dd><dt><kbd>1</kbd>–<kbd>7</kbd></dt><dd>Switch section</dd><dt><kbd>T</kbd></dt><dd>Toggle theme</dd><dt><kbd>L</kbd></dt><dd>Toggle live updates</dd><dt><kbd>W</kbd></dt><dd>Back to worldwide</dd><dt><kbd>?</kbd></dt><dd>This help</dd><dt><kbd>Esc</kbd></dt><dd>Close dialogs</dd></dl></div>
</div>

<footer class="foot">
  <div class="src">${D.SOURCE === 'demo' ? '⚠ Showing <b>synthetic demo data</b> generated in the browser. Connect a live adapter via <code>VITE_API_BASE</code> to show real measurements.' : 'Data source: live adapter'}</div>
  <div>© 2026 Vantage · Open-source Internet observatory · MIT License · <a href="#" data-help>Shortcuts</a></div>
</footer>`;

// ---------- map ----------
const map = createMap($('#map'), { onSelect: (name, tab) => openCountry(name, tab) });

// location select
$('#locSel').innerHTML = `<option>Worldwide</option>` + D.countries().map(c => `<option>${esc(c)}</option>`).join('');
$('#locSel').addEventListener('change', e => { set({ loc: e.target.value }); map.focus(state.loc === 'Worldwide' ? null : state.loc); });

$$('#rangeSeg button').forEach(b => b.onclick = () => set({ range: b.dataset.range }));
$$('#metricSeg button').forEach(b => b.onclick = () => { set({ metric: b.dataset.metric }); });
$$('.tabs button').forEach(b => b.onclick = () => set({ tab: b.dataset.tab }));
$$('[data-layer]').forEach(c => c.onchange = () => map.setLayer(c.dataset.layer, c.checked));
$$('.zoom button').forEach(b => b.onclick = () => {
  const z = b.dataset.z;
  if (z === 'in') map.zoomBy(1.6); else if (z === 'out') map.zoomBy(1 / 1.6); else if (z === 'reset') map.reset();
  else if (z === 'full') { const w = $('#mapWrap'); document.fullscreenElement ? document.exitFullscreen() : w.requestFullscreen?.(); }
  else if (z === 'png') svgToPNG(map.svg(), `vantage-map-${state.metric}.png`);
});
$('#themeBtn').onclick = toggleTheme;
$('#liveBtn').onclick = () => set({ live: !state.live });
$('#shareBtn').onclick = async () => { await navigator.clipboard?.writeText(location.href); toast('Link copied to clipboard'); };
$('#cmpBtn').onclick = () => openPalette('compare:');
$$('[data-go]').forEach(b => b.onclick = () => { const [k, v] = b.dataset.go.split(':'); set({ [k]: v }); $('.explore').scrollIntoView({ behavior: 'smooth' }); });
$('[data-help]').onclick = e => { e.preventDefault(); $('#help').hidden = false; };

function toast(msg) {
  const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg; document.body.appendChild(t);
  setTimeout(() => t.classList.add('out'), 1800); setTimeout(() => t.remove(), 2300);
}

// ---------- KPIs ----------
function renderKPIs() {
  const L = state.loc, R = state.range;
  const tr = D.timeseries('traffic', L, R);
  const half = Math.floor(tr.length / 2);
  const chg = (d3.mean(tr.slice(half), d => d.v) / d3.mean(tr.slice(0, half), d => d.v) - 1) * 100;
  const bots = D.botBreakdown(L);
  const live = D.outages().filter(o => !o.end && (L === 'Worldwide' || o.country === L)).length;
  const atk = D.attackStats(L, R);
  const pr = D.protocols(L);
  const k = [
    ['Traffic trend', (chg >= 0 ? '+' : '') + chg.toFixed(1) + '%', 'vs. first half of period', tr, chg >= 0 ? 'up' : 'down'],
    ['Bot share', bots.bot.toFixed(1) + '%', `${bots.verified.toFixed(1)}% verified bots`, D.timeseries('botk', L, R, { base: bots.bot, amp: 0.05 })],
    ['Active outages', live, live ? 'ongoing disruptions' : 'no ongoing disruptions', null, live ? 'warn' : 'ok'],
    ['Attacks mitigated', d3.format('.2s')(atk.mitigated).replace('G', 'B'), `peak ${atk.peak.tbps} Tbps`, atk.l3],
    ['HTTP/3', pr.http[0].v.toFixed(1) + '%', 'of HTTP requests', D.timeseries('h3k', L, R, { base: pr.http[0].v, amp: 0.03 })],
    ['Post-quantum', pr.pq.toFixed(1) + '%', 'of TLS 1.3 handshakes', pr.pqSeries]
  ];
  $('#kpis').innerHTML = k.map(([l, v, s, , c], i) => `<div class="kpi ${c || ''}"><span>${l}</span><b>${v}</b><small>${s}</small><div class="spark" id="sp${i}"></div></div>`).join('');
  k.forEach((x, i) => x[3] && sparkline($('#sp' + i), x[3], i % 2 ? 'var(--c2)' : 'var(--c1)'));
}

// ---------- panel helpers ----------
function card(id, title, desc, { wide = false, actions = true } = {}) {
  return `<div class="card c ${wide ? 'wide' : ''}"><div class="c-h"><div><h3>${title}</h3>${desc ? `<p>${desc}</p>` : ''}</div>${actions ? `<div class="c-a"><button data-csv="${id}" title="Download CSV" aria-label="Download ${title} as CSV">CSV</button><button data-png="${id}" title="Download PNG" aria-label="Download ${title} as PNG">PNG</button></div>` : ''}</div><div class="c-b" id="${id}"></div><div class="c-lg" id="${id}-lg"></div></div>`;
}
function wireExports() {
  $$('[data-csv]').forEach(b => b.onclick = () => { const el = $('#' + b.dataset.csv); el._export ? download(`vantage-${b.dataset.csv}.csv`, el._export()) : toast('Nothing to export'); });
  $$('[data-png]').forEach(b => b.onclick = () => { const s = $('#' + b.dataset.png + ' svg'); s ? svgToPNG(s, `vantage-${b.dataset.png}.png`) : toast('No chart to export'); });
}
const locLabel = () => state.loc === 'Worldwide' ? 'worldwide' : 'in ' + state.loc;
const rangeLabel = () => D.RANGES[state.range].label.toLowerCase();

// ---------- tab renderers ----------
const R = {
  traffic() {
    const L = state.loc, rg = state.range;
    const live = D.timeseries('traffic', L, rg);
    const series = [{ name: L, data: live }, { name: 'Previous period', data: D.compareSeries(L, rg), dashed: true, area: false, color: 'var(--muted)' }];
    if (state.compare) series.splice(1, 0, { name: state.compare, data: D.timeseries('traffic', state.compare, rg), color: 'var(--c2)' });
    $('#panel').innerHTML = `<div class="grid">
      ${card('trTs', 'HTTP traffic', `Normalized request volume ${locLabel()}, ${rangeLabel()}. Shaded areas mark detected outages.`, { wide: true })}
      ${card('trHeat', 'Weekly rhythm', 'Average traffic by hour of day (local time) and weekday.')}
      ${card('trDev', 'Device & platform', 'Share of human HTTP requests.')}
      ${card('trOs', 'Operating systems', 'Share of human HTTP requests by OS.')}
      ${card('trBrowser', 'Browser engines', 'Share of human HTTP requests by engine family.')}
    </div>`;
    D.liveTraffic(L, rg).then(real => { if (real) { series[0].data = real; draw(); } });
    const outs = L === 'Worldwide' ? [] : D.outagesFor(L).map(o => ({ start: o.start, end: o.end, label: `${o.cause} (${o.scope})` }));
    const draw = () => { lineChart($('#trTs'), series, { range: rg, normalize: true, bands: outs, yFmt: v => Math.round(v) }); legend($('#trTs-lg'), series); };
    draw();
    heatmap($('#trHeat'), D.heatmap(L));
    const pr = D.protocols(L); const mob = pr.device[0].v;
    donut($('#trDev'), [{ k: 'Mobile', v: mob }, { k: 'Desktop', v: 100 - mob }], { center: mob.toFixed(0) + '%', sub: 'mobile' });
    legend($('#trDev-lg'), [{ name: 'Mobile' }, { name: 'Desktop' }]);
    barList($('#trOs'), pr.os.sort((a, b) => b.v - a.v));
    barList($('#trBrowser'), pr.browsers.sort((a, b) => b.v - a.v), { });
  },

  bots() {
    const L = state.loc, rg = state.range, b = D.botBreakdown(L);
    $('#panel').innerHTML = `<div class="grid">
      <div class="card c score"><div class="c-h"><div><h3>Bot traffic</h3><p>Share of HTTP requests for HTML pages ${rangeLabel()}.</p></div></div>
        <div class="big"><b>${b.score}</b><span>in 10</span></div>
        <p class="lead"><b>${b.bot.toFixed(1)}%</b> of HTTP requests for HTML pages ${locLabel()} are generated by bots.</p>
        <div id="botStack"></div></div>
      ${card('crawlP', 'Crawl purpose', `Share of automated crawl traffic by declared purpose ${rangeLabel()}.`)}
      ${card('aiTs', 'AI crawler activity', 'Requests by AI crawlers, split by purpose.', { wide: true })}
      ${card('crawlers', 'Top AI & search crawlers', 'Share of crawler requests · crawl-to-refer ratio (pages crawled per visitor referred back).', { wide: true })}
    </div>`;
    stackBar($('#botStack'), [{ k: 'Human', v: b.human, color: 'var(--c1)' }, { k: 'Verified bots', v: b.verified, color: 'var(--c2)' }, { k: 'Unverified bots', v: b.unverified, color: 'var(--c4)' }]);
    const cp = D.crawlPurpose(L);
    donut($('#crawlP'), cp, { center: cp[0].v.toFixed(0) + '%', sub: 'training' });
    $('#crawlP-lg').innerHTML = cp.map((d, i) => `<span class="lg"><i style="background:var(--c${i + 1})"></i>${d.k} <b>${d.v.toFixed(1)}%</b></span>`).join('');
    const ai = D.aiTraffic(L, rg);
    const s = [{ name: 'Training', data: ai.training }, { name: 'Search', data: ai.search }, { name: 'User action', data: ai.user }];
    lineChart($('#aiTs'), s, { range: rg }); legend($('#aiTs-lg'), s);
    const cr = D.topCrawlers(L);
    barList($('#crawlers'), cr, {
      extra: d => `<span class="ratio" title="crawl-to-refer">${d3.format(',')(d.ratio)}:1</span><span class="${d.trend >= 0 ? 'up' : 'down'}">${d.trend >= 0 ? '▲' : '▼'} ${Math.abs(d.trend).toFixed(1)}%</span>`
    });
  },

  outages() {
    const L = state.loc;
    const list = D.outages().filter(o => L === 'Worldwide' || o.country === L);
    const live = list.filter(o => !o.end);
    const byCause = d3.rollups(list, v => v.length, d => d.cause).map(([k, v]) => ({ k, v })).sort((a, b) => b.v - a.v);
    $('#panel').innerHTML = `<div class="grid">
      <div class="card c wide"><div class="c-h"><div><h3>Outage center</h3><p>${list.length} disruptions ${locLabel()} in the last 30 days · <b class="${live.length ? 'warn-t' : ''}">${live.length} ongoing</b></p></div>
        <div class="c-a"><button data-csv="outTbl">CSV</button></div></div>
        <div class="c-b" id="outTbl"><div class="table-wrap"><table class="tbl"><thead><tr><th>ID</th><th>Location</th><th>Cause</th><th>Scope</th><th>Impact</th><th>Started</th><th>Duration</th><th>Status</th></tr></thead><tbody>
        ${list.map(o => `<tr data-c="${esc(o.country)}"><td class="mono">${o.id}</td><td><a href="#" class="lnk">${esc(o.country)}</a></td><td>${o.cause}</td><td>${o.scope}<br><small class="mono">AS${o.asn}</small></td>
          <td><span class="impact"><i style="width:${o.depth * 100}%"></i></span> ${Math.round(o.depth * 100)}%</td><td>${fmtAgo(o.start)}</td><td>${fmtDur((o.end ?? Date.now()) - o.start)}</td>
          <td>${o.end ? '<span class="tag">Resolved</span>' : '<span class="tag live">Ongoing</span>'}${o.verified ? '' : ' <span class="tag dim" title="Automatically detected, not yet confirmed">Unverified</span>'}</td></tr>`).join('') || '<tr><td colspan="8">No outages detected 🎉</td></tr>'}
        </tbody></table></div></div></div>
      ${card('outCause', 'Outages by cause', 'Count of disruptions in the last 30 days.')}
      ${card('outTl', 'Timeline', 'Each bar is a disruption over the last 30 days; length is duration, red is ongoing.', { wide: true })}
    </div>`;
    $('#outTbl')._export = () => ['id,country,cause,scope,asn,depth,start,end'].concat(list.map(o => [o.id, o.country, o.cause, o.scope, o.asn, o.depth.toFixed(2), new Date(o.start).toISOString(), o.end ? new Date(o.end).toISOString() : ''].join(','))).join('\n');
    $$('#outTbl tr[data-c]').forEach(tr => tr.querySelector('a').onclick = e => { e.preventDefault(); openCountry(tr.dataset.c, 'outages'); });
    barList($('#outCause'), byCause, { fmt: v => v });
    timeline($('#outTl'), list);
  },

  popularity() {
    const L = state.loc;
    const list = D.topDomains(L, state.cat);
    $('#panel').innerHTML = `<div class="grid">
      <div class="card c wide"><div class="c-h"><div><h3>Top domains</h3><p>Popularity ranking ${locLabel()} based on aggregated resolver and HTTP signals. Domains are illustrative.</p></div><div class="c-a"><button data-csv="domList">CSV</button></div></div>
      <div class="chips">${D.DOMAIN_CATS.map(c => `<button class="chip ${c === state.cat ? 'on' : ''}" data-cat="${c}">${c}</button>`).join('')}</div>
      <div class="c-b" id="domList"></div></div>
      ${card('domCats', 'Category share', 'Share of top-100 queries by category.')}
      ${card('domTrend', 'Rising domains', 'Biggest rank gains this period.', { actions: false })}
    </div>`;
    $$('[data-cat]').forEach(b => b.onclick = () => set({ cat: b.dataset.cat }));
    barList($('#domList'), list.map(d => ({ ...d, v: 100 - d.rank * 3.5 })), { fmt: (v, d) => d.cat, extra: d => d.move ? `<span class="${d.move > 0 ? 'up' : 'down'}">${d.move > 0 ? '▲' : '▼'}${Math.abs(d.move)}</span>` : '<span class="dim">—</span>' });
    const cats = d3.rollups(D.topDomains(L), v => d3.sum(v, d => d.score), d => d.cat).map(([k, v]) => ({ k, v })).sort((a, b) => b.v - a.v).slice(0, 6);
    const s = d3.sum(cats, d => d.v); cats.forEach(c => c.v = (c.v / s) * 100);
    donut($('#domCats'), cats, { center: cats.length, sub: 'categories' });
    $('#domCats-lg').innerHTML = cats.map((d, i) => `<span class="lg"><i style="background:var(--c${i + 1})"></i>${d.k}</span>`).join('');
    barList($('#domTrend'), D.topDomains(L).filter(d => d.move > 0).sort((a, b) => b.move - a.move).slice(0, 6).map(d => ({ k: d.k, v: d.move, color: 'var(--ok)' })), { fmt: v => '+' + v });
  },

  security() {
    const L = state.loc, rg = state.range, a = D.attackStats(L, rg);
    $('#panel').innerHTML = `<div class="grid">
      <div class="card c wide stats3"><div><span>Largest attack</span><b>${a.peak.tbps} Tbps</b></div><div><span>Peak packet rate</span><b>${d3.format(',')(a.peak.mpps)} Mpps</b></div><div><span>Peak request rate</span><b>${a.peak.mrps} M rps</b></div><div><span>Requests mitigated</span><b>${d3.format('.3s')(a.mitigated).replace('G', 'B')}</b></div></div>
      ${card('atkTs', 'Attack activity', `Mitigated application-layer (L7) and network-layer (L3/4) attack traffic ${locLabel()}.`, { wide: true })}
      ${card('atkVec', 'Attack vectors', 'Share of mitigated attacks by technique.')}
      ${card('atkInd', 'Targeted industries', 'Share of L7 attack requests by target vertical.')}
      ${card('atkSrc', 'Top attack sources', 'Relative mitigated attack volume by source location.', { wide: true })}
    </div>`;
    const s = [{ name: 'Layer 7', data: a.l7 }, { name: 'Layer 3/4', data: a.l3, color: 'var(--c4)' }];
    lineChart($('#atkTs'), s, { range: rg }); legend($('#atkTs-lg'), s);
    barList($('#atkVec'), a.vectors.sort((x, y) => y.v - x.v).map(v => ({ ...v, color: 'var(--c4)' })));
    barList($('#atkInd'), a.industries.map(v => ({ ...v, color: 'var(--c5)' })));
    const src = D.countries().map(c => ({ k: c, v: D.countryMetric(c, 'attacks') })).sort((x, y) => y.v - x.v).slice(0, 10);
    barList($('#atkSrc'), src.map(d => ({ ...d, color: 'var(--c4)' })), { fmt: v => v.toFixed(2), onClick: d => openCountry(d.k, 'security') });
  },

  protocols() {
    const L = state.loc, p = D.protocols(L);
    const ipv6Top = D.countries().map(c => ({ k: c, v: D.countryMetric(c, 'ipv6') })).sort((a, b) => b.v - a.v).slice(0, 8);
    $('#panel').innerHTML = `<div class="grid">
      ${card('pHttp', 'HTTP versions', 'Share of requests by HTTP version.')}
      ${card('pIp', 'IP version', 'Share of requests over IPv6 vs. IPv4.')}
      ${card('pTls', 'TLS versions', 'Share of encrypted connections.')}
      ${card('pPq', 'Post-quantum encryption', 'Share of TLS 1.3 handshakes using hybrid post-quantum key agreement, last 12 months.', { wide: true })}
      ${card('pV6', 'IPv6 leaders', 'Highest IPv6 adoption by location.', { wide: true })}
    </div>`;
    donut($('#pHttp'), p.http, { center: p.http[0].v.toFixed(0) + '%', sub: 'HTTP/3' }); legend($('#pHttp-lg'), p.http.map(d => ({ name: d.k })));
    donut($('#pIp'), p.ip, { center: p.ip[0].v.toFixed(0) + '%', sub: 'IPv6' }); legend($('#pIp-lg'), p.ip.map(d => ({ name: d.k })));
    barList($('#pTls'), p.tls);
    lineChart($('#pPq'), [{ name: 'PQ share', data: p.pqSeries, color: 'var(--c3)' }], { range: '1y', yFmt: v => v.toFixed(0) + '%' });
    barList($('#pV6'), ipv6Top, { onClick: d => openCountry(d.k, 'protocols'), max: 100 });
  },

  routing() {
    const L = state.loc, ev = D.bgpEvents();
    $('#panel').innerHTML = `<div class="grid">
      <div class="card c wide"><div class="c-h"><div><h3>BGP anomalies</h3><p>Potential hijacks, leaks and origin changes detected from route collectors. Prefixes and ASNs shown use documentation ranges.</p></div><div class="c-a"><button data-csv="bgpTbl">CSV</button></div></div>
      <div class="c-b" id="bgpTbl"><div class="table-wrap"><table class="tbl"><thead><tr><th>ID</th><th>Type</th><th>Prefix</th><th>Origin</th><th>Expected</th><th>Confidence</th><th>Detected</th><th>Duration</th></tr></thead><tbody>
      ${ev.map(e => `<tr><td class="mono">${e.id}</td><td><span class="tag ${e.kind === 'Possible hijack' ? 'live' : ''}">${e.kind}</span></td><td class="mono">${e.prefix}</td><td class="mono">AS${e.origin}</td><td class="mono">AS${e.victim}</td><td><span class="impact"><i style="width:${e.confidence}%"></i></span> ${e.confidence}</td><td>${fmtAgo(e.t)}</td><td>${e.duration} min</td></tr>`).join('')}
      </tbody></table></div></div></div>
      ${card('rpki', 'RPKI validation', `Share of announced routes by RPKI status ${locLabel()}.`)}
      ${card('bgpTs', 'Route announcements', 'BGP update messages observed.')}
    </div>`;
    $('#bgpTbl')._export = () => ['id,kind,prefix,origin,expected,confidence,detected'].concat(ev.map(e => [e.id, e.kind, e.prefix, e.origin, e.victim, e.confidence, new Date(e.t).toISOString()].join(','))).join('\n');
    const rp = D.rpki(L);
    donut($('#rpki'), rp.map((d, i) => ({ ...d, color: ['var(--ok)', 'var(--muted)', 'var(--c4)'][i] })), { center: rp[0].v.toFixed(0) + '%', sub: 'valid' });
    legend($('#rpki-lg'), rp.map((d, i) => ({ name: `${d.k} ${d.v.toFixed(1)}%`, color: ['var(--ok)', 'var(--muted)', 'var(--c4)'][i] })));
    lineChart($('#bgpTs'), [{ name: 'Updates', data: D.timeseries('bgp', L, state.range, { noise: 0.4, amp: 0.05 }), color: 'var(--c5)' }], { range: state.range });
  }
};

function timeline(el, list) {
  el.innerHTML = '';
  const w = el.clientWidth || 400, rowH = 7, h = Math.max(80, list.length * rowH + 30);
  const svg = d3.select(el).append('svg').attr('viewBox', `0 0 ${w} ${h}`).attr('class', 'chart');
  const x = d3.scaleUtc().domain([Date.now() - 30 * 864e5, Date.now()]).range([4, w - 4]);
  svg.append('g').attr('class', 'axis').attr('transform', `translate(0,${h - 20})`).call(d3.axisBottom(x).ticks(4).tickFormat(d3.timeFormat('%b %d')));
  svg.selectAll('rect').data(list).join('rect').attr('x', d => x(d.start)).attr('y', (d, i) => i * rowH + 2).attr('height', rowH - 3).attr('rx', 2)
    .attr('width', d => Math.max(3, x(d.end ?? Date.now()) - x(d.start))).attr('fill', d => d.end ? 'var(--c4)' : 'var(--warn)').attr('opacity', d => 0.4 + d.depth * 0.6)
    .on('mousemove', (e, d) => tip.show(`<div class="tt-h">${d.country}</div>${d.cause} · ${d.scope}<br>${fmtDur((d.end ?? Date.now()) - d.start)}`, e.clientX, e.clientY)).on('mouseleave', tip.hide);
}

// ---------- insights & ticker ----------
function renderInsights() {
  $('#insights').innerHTML = D.insights().map((c, i) => `<article class="card ins" tabindex="0" data-i="${i}"><span class="tag t-${c.tag.toLowerCase()}">${c.tag}</span><h3>${esc(c.title)}</h3><p>${esc(c.body)}</p><small>${fmtAgo(c.when)}</small></article>`).join('');
  $$('#insights .ins').forEach(a => { const go = () => { const l = D.insights()[+a.dataset.i].link; set({ tab: l.tab, loc: l.loc || state.loc }); if (l.loc) map.focus(l.loc); $('.explore').scrollIntoView({ behavior: 'smooth' }); }; a.onclick = go; a.onkeydown = e => e.key === 'Enter' && go(); });
}
function tickerItems() {
  const out = D.outages().slice(0, 6).map(o => `<span class="tk-i"><b class="warn-t">▲</b> ${o.end ? 'Resolved' : 'Ongoing'}: ${esc(o.country)} — ${o.cause.toLowerCase()} (${fmtAgo(o.start)})</span>`);
  const bgp = D.bgpEvents().slice(0, 4).map(e => `<span class="tk-i"><b class="c5">◆</b> ${e.kind}: ${e.prefix} by AS${e.origin}</span>`);
  const atk = D.attackArcs(4).map(a => `<span class="tk-i"><b class="c4">⌁</b> Attack mitigated: ${esc(a.fromName)} → ${esc(a.toName)}</span>`);
  return [...out, ...bgp, ...atk].sort(() => 0.5 - Math.random()).join('');
}
function renderTicker() { const t = tickerItems(); $('#tkTrack').innerHTML = `<div class="tk-run">${t}${t}</div>`; }

// ---------- country drawer ----------
function openCountry(name, tab) {
  state.loc = name; if (tab) state.tab = tab; writeHash(); render(); map.focus(name);
  const o = D.outagesFor(name), b = D.botBreakdown(name), p = D.protocols(name);
  const stats = Object.entries(D.METRICS).map(([k, m]) => `<div><span>${m.label}</span><b>${m.fmt(D.countryMetric(name, k))}</b></div>`).join('');
  const rank = D.countries().map(c => [c, D.trafficShare(c)]).sort((a, b) => b[1] - a[1]).findIndex(c => c[0] === name) + 1;
  $('#drawer').innerHTML = `<div class="dr-h"><div><small>Location</small><h2>${esc(name)}</h2><span class="dim">#${rank} by traffic volume</span></div><button class="icon-btn" id="drClose" aria-label="Close">✕</button></div>
    <div class="dr-spark" id="drSpark"></div>
    <div class="dr-stats">${stats}<div><span>Verified bots</span><b>${b.verified.toFixed(1)}%</b></div><div><span>HTTP/3</span><b>${p.http[0].v.toFixed(1)}%</b></div></div>
    <h4>Recent outages</h4>${o.length ? `<ul class="dr-out">${o.map(x => `<li><span class="tag ${x.end ? '' : 'live'}">${x.end ? 'Resolved' : 'Ongoing'}</span> ${x.cause} · ${x.scope}<small>${fmtAgo(x.start)} · ${fmtDur((x.end ?? Date.now()) - x.start)}</small></li>`).join('')}</ul>` : '<p class="dim">No disruptions detected in the last 30 days.</p>'}
    <div class="dr-act"><button class="pill sm" data-t="traffic">Traffic</button><button class="pill sm ghost" data-t="bots">AI & Bots</button><button class="pill sm ghost" data-t="security">Security</button><button class="pill sm ghost" id="drCmp">Compare with…</button></div>`;
  lineChart($('#drSpark'), [{ name, data: D.timeseries('traffic', name, '7d') }], { range: '7d', height: 120, normalize: true, yFmt: v => Math.round(v), bands: o.map(x => ({ start: x.start, end: x.end, label: x.cause })) });
  $('#drawer').classList.add('open'); $('#drawer').setAttribute('aria-hidden', 'false'); $('#scrim').classList.add('on');
  $('#drClose').onclick = closeDrawer; setTimeout(() => $('#drClose').focus({ preventScroll: true }), 50);
  $$('#drawer [data-t]').forEach(b => b.onclick = () => { closeDrawer(); set({ tab: b.dataset.t }); $('.explore').scrollIntoView({ behavior: 'smooth' }); });
  $('#drCmp').onclick = () => { closeDrawer(); openPalette('compare:'); };
}
function closeDrawer() { $('#drawer').classList.remove('open'); $('#drawer').setAttribute('aria-hidden', 'true'); $('#scrim').classList.remove('on'); }
$('#scrim').onclick = closeDrawer;

// ---------- command palette ----------
let palItems = [], palIdx = 0, palMode = '';
function openPalette(prefix = '') { palMode = prefix; $('#palette').hidden = false; $('#palIn').value = ''; $('#palIn').placeholder = prefix ? 'Choose a location to compare with…' : 'Search countries, domains, outages, ASNs, or commands…'; filterPal(); $('#palIn').focus(); }
function closePal() { $('#palette').hidden = true; }
function filterPal() {
  const q = $('#palIn').value.trim().toLowerCase();
  const items = [];
  if (palMode === 'compare:') {
    items.push({ ic: '✕', l: 'Clear comparison', run: () => set({ compare: '' }) });
    D.countries().filter(c => c.toLowerCase().includes(q) && c !== state.loc).slice(0, 40).forEach(c => items.push({ ic: '⇄', l: `Compare ${state.loc} with ${c}`, run: () => set({ compare: c, tab: 'traffic' }) }));
  } else {
    if ('worldwide'.includes(q)) items.push({ ic: '🌐', l: 'Worldwide', s: 'Location', run: () => { set({ loc: 'Worldwide' }); map.reset(); } });
    D.countries().filter(c => c.toLowerCase().includes(q)).slice(0, q ? 12 : 6).forEach(c => items.push({ ic: '📍', l: c, s: 'Location', run: () => openCountry(c) }));
    TABS.filter(([, l]) => l.toLowerCase().includes(q)).forEach(([k, l]) => items.push({ ic: '▦', l: `Go to ${l}`, s: 'Section', run: () => set({ tab: k }) }));
    D.topDomains('Worldwide').filter(d => q && d.k.includes(q)).slice(0, 5).forEach(d => items.push({ ic: '🔗', l: d.k, s: `Rank #${d.rank} · ${d.cat}`, run: () => set({ tab: 'popularity' }) }));
    D.outages().filter(o => q && (o.id.toLowerCase().includes(q) || ('as' + o.asn).includes(q))).slice(0, 5).forEach(o => items.push({ ic: '▲', l: `${o.id} — ${o.country}`, s: `${o.cause} · AS${o.asn}`, run: () => openCountry(o.country, 'outages') }));
    [['Toggle theme', toggleTheme], ['Toggle live updates', () => set({ live: !state.live })], ['Compare locations…', () => setTimeout(() => openPalette('compare:'), 0)], ['Keyboard shortcuts', () => { $('#help').hidden = false; }], ['Copy link to this view', () => $('#shareBtn').click()]]
      .filter(([l]) => l.toLowerCase().includes(q)).forEach(([l, run]) => items.push({ ic: '⌘', l, s: 'Command', run }));
  }
  palItems = items; palIdx = 0; drawPal();
}
function drawPal() {
  $('#palList').innerHTML = palItems.map((it, i) => `<li role="option" aria-selected="${i === palIdx}" data-i="${i}"><span class="pi">${it.ic}</span>${esc(it.l)}${it.s ? `<small>${esc(it.s)}</small>` : ''}</li>`).join('') || '<li class="dim">No results</li>';
  $$('#palList li[data-i]').forEach(li => li.onclick = () => runPal(+li.dataset.i));
  $('#palList li[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
}
function runPal(i) { const it = palItems[i]; closePal(); it?.run(); }
$('#openPalette').onclick = () => openPalette();
$('#palIn').oninput = filterPal;
$('#palIn').onkeydown = e => {
  if (e.key === 'ArrowDown') { palIdx = Math.min(palItems.length - 1, palIdx + 1); drawPal(); e.preventDefault(); }
  else if (e.key === 'ArrowUp') { palIdx = Math.max(0, palIdx - 1); drawPal(); e.preventDefault(); }
  else if (e.key === 'Enter') { e.preventDefault(); runPal(palIdx); }
};
$$('.palette').forEach(p => p.onclick = e => { if (e.target === p) p.hidden = true; });

// ---------- Ask (local intent parser) ----------
function ask(q) {
  const s = q.toLowerCase();
  let found = D.countries().filter(c => s.includes(c.toLowerCase()));
  found = found.filter(c => !found.some(o => o !== c && o.toLowerCase().includes(c.toLowerCase()))); // drop 'Niger' when 'Nigeria' matched
  const alias = { usa: 'United States of America', 'united states': 'United States of America', us: 'United States of America', uk: 'United Kingdom', britain: 'United Kingdom', korea: 'South Korea', uae: 'United Arab Emirates' };
  for (const [a, c] of Object.entries(alias)) if (new RegExp(`\\b${a}\\b`).test(s) && !found.includes(c)) found.push(c);
  found.sort((a, b) => s.indexOf(a.toLowerCase()) - s.indexOf(b.toLowerCase()));
  const loc = found[0] || (/world|global/.test(s) ? 'Worldwide' : state.loc);
  const rangeM = s.match(/\b(24h|day|today|week|7d|month|30d|year|1y)\b/);
  const range = rangeM ? { '24h': '24h', day: '24h', today: '24h', week: '7d', '7d': '7d', month: '30d', '30d': '30d', year: '1y', '1y': '1y' }[rangeM[1]] : state.range;
  let tab = state.tab, ans = '';
  if (/compare|vs\.?|versus/.test(s) && found.length >= 2) {
    set({ loc: found[0], compare: found[1], tab: 'traffic', range }); map.focus(found[0]);
    return `Comparing traffic in <b>${esc(found[0])}</b> with <b>${esc(found[1])}</b>. See the overlaid series in the Traffic chart below.`;
  }
  if (/outage|down|disrupt|shutdown|blackout|cut/.test(s)) {
    tab = 'outages'; const o = loc === 'Worldwide' ? D.outages() : D.outagesFor(loc); const live = o.filter(x => !x.end);
    ans = `${o.length} disruption${o.length === 1 ? '' : 's'} ${loc === 'Worldwide' ? 'worldwide' : 'in <b>' + esc(loc) + '</b>'} in the last 30 days, ${live.length} ongoing.` + (o[0] ? ` Most recent: ${o[0].cause.toLowerCase()} (${o[0].scope.toLowerCase()}), ${fmtAgo(o[0].start)}.` : '');
  } else if (/bot|crawl|ai\b|scrap/.test(s)) {
    tab = 'bots'; const b = D.botBreakdown(loc); const cp = D.crawlPurpose(loc);
    ans = `Bots generate <b>${b.bot.toFixed(1)}%</b> of HTML requests ${loc === 'Worldwide' ? 'worldwide' : 'in ' + esc(loc)}; ${b.verified.toFixed(1)}% come from verified bots. Top crawl purpose: ${cp[0].k.toLowerCase()} (${cp[0].v.toFixed(0)}%).`;
  } else if (/ipv6|http\/?3|tls|quantum|pq|protocol|encrypt/.test(s)) {
    tab = 'protocols'; const p = D.protocols(loc);
    ans = `${esc(loc)}: IPv6 <b>${p.ip[0].v.toFixed(1)}%</b> · HTTP/3 <b>${p.http[0].v.toFixed(1)}%</b> · post-quantum TLS <b>${p.pq.toFixed(1)}%</b>.`;
  } else if (/attack|ddos|threat|security|hack/.test(s)) {
    tab = 'security'; const a = D.attackStats(loc, range);
    ans = `Largest attack ${loc === 'Worldwide' ? '' : 'targeting ' + esc(loc) + ' '}in this period peaked at <b>${a.peak.tbps} Tbps</b>; ${d3.format('.3s')(a.mitigated).replace('G', 'B')} malicious requests mitigated. Top vector: ${a.vectors.sort((x, y) => y.v - x.v)[0].k}.`;
  } else if (/domain|site|popular|rank/.test(s)) {
    tab = 'popularity'; const d = D.topDomains(loc);
    ans = `Top domains ${loc === 'Worldwide' ? 'worldwide' : 'in ' + esc(loc)}: ${d.slice(0, 3).map(x => `<b>${x.k}</b>`).join(', ')}.`;
  } else if (/bgp|route|hijack|leak|rpki|asn?\d*/.test(s)) {
    tab = 'routing'; const e = D.bgpEvents();
    ans = `${e.length} BGP anomalies detected in the last 7 days; ${e.filter(x => x.kind === 'Possible hijack').length} possible hijacks. RPKI-valid routes: ${D.rpki(loc)[0].v.toFixed(0)}%.`;
  } else if (/speed|fast|slow|bandwidth|latency/.test(s)) {
    tab = 'traffic'; set({ metric: 'speed' });
    ans = `Median download speed in ${esc(loc)}: <b>${D.METRICS.speed.fmt(D.countryMetric(loc === 'Worldwide' ? 'Germany' : loc, 'speed'))}</b>. The map now shows median speeds.`;
  } else if (found.length || /traffic/.test(s)) {
    tab = 'traffic'; const t = D.timeseries('traffic', loc, range); const h = Math.floor(t.length / 2);
    const chg = (d3.mean(t.slice(h), d => d.v) / d3.mean(t.slice(0, h), d => d.v) - 1) * 100;
    ans = `Traffic ${loc === 'Worldwide' ? 'worldwide' : 'in <b>' + esc(loc) + '</b>'} is ${chg >= 0 ? 'up' : 'down'} <b>${Math.abs(chg).toFixed(1)}%</b> over the ${D.RANGES[range].label.toLowerCase()}.`;
  } else {
    return 'Try: “outages in Kenya”, “bot traffic in France”, “IPv6 in India”, “attacks this month”, or “compare Japan and Brazil”.';
  }
  set({ tab, loc, range }); if (loc !== 'Worldwide') map.focus(loc);
  return ans;
}
const doAsk = () => { const q = $('#askIn').value.trim(); if (!q) return; $('#askOut').innerHTML = `<div class="ans"><span class="q">${esc(q)}</span><p>${ask(q)}</p></div>`; };
$('#askBtn').onclick = doAsk; $('#askIn').onkeydown = e => e.key === 'Enter' && doAsk();

// ---------- keyboard ----------
document.addEventListener('keydown', e => {
  const typing = /INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName);
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); openPalette(); return; }
  if (e.key === 'Escape') { closePal(); $('#help').hidden = true; closeDrawer(); return; }
  if (typing) return;
  if (e.key === '/') { e.preventDefault(); openPalette(); }
  else if (e.key === '?') $('#help').hidden = false;
  else if (e.key === 't') toggleTheme();
  else if (e.key === 'l') set({ live: !state.live });
  else if (e.key === 'w') { set({ loc: 'Worldwide', compare: '' }); map.reset(); }
  else if (/^[1-7]$/.test(e.key)) set({ tab: TABS[+e.key - 1][0] });
});

// ---------- render ----------
function render() {
  $('#title').textContent = state.loc;
  $('#locSel').value = state.loc;
  $$('.tabs button').forEach(b => b.setAttribute('aria-selected', b.dataset.tab === state.tab));
  $$('#rangeSeg button').forEach(b => b.setAttribute('aria-checked', b.dataset.range === state.range));
  $$('#metricSeg button').forEach(b => b.setAttribute('aria-checked', b.dataset.metric === state.metric));
  $('#liveBtn').setAttribute('aria-pressed', state.live); document.body.classList.toggle('paused', !state.live);
  $('#cmpChip').innerHTML = state.compare ? `<span class="chip on">⇄ vs ${esc(state.compare)} <button aria-label="Clear comparison" id="cmpX">✕</button></span>` : '';
  $('#cmpX') && ($('#cmpX').onclick = () => set({ compare: '' }));
  const m = D.METRICS[state.metric]; $('#lgTitle').textContent = m.label; $('#lgDesc').textContent = m.desc;
  map.setMetric(state.metric);
  renderKPIs();
  R[state.tab]();
  wireExports();
}

readHash();
render();
renderInsights();
renderTicker();
if (state.loc !== 'Worldwide') setTimeout(() => map.focus(state.loc), 50);

// live refresh: re-render KPIs + ticker periodically
setInterval(() => { if (!state.live || document.hidden) return; renderKPIs(); }, 15000);
setInterval(() => { if (!state.live || document.hidden) return; renderTicker(); }, 60000);
let rz; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => R[state.tab](), 200); });
addEventListener('hashchange', () => { readHash(); render(); });
