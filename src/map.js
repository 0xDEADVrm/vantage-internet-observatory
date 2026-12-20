import * as d3 from 'd3';
import { feature, mesh } from 'topojson-client';
import world from 'world-atlas/countries-110m.json';
import { SITES, CAPITALS } from './geo.js';
import { countryMetric, METRICS, outages, attackArcs, setCountries } from './data.js';
import { tip } from './charts.js';

const geo = feature(world, world.objects.countries);
geo.features = geo.features.filter(f => f.properties.name !== 'Antarctica');
setCountries(geo.features.map(f => f.properties.name).sort());
const borders = mesh(world, world.objects.countries, (a, b) => a !== b);

export function createMap(el, { onSelect }) {
  const W = 960, H = 500;
  const svg = d3.select(el).append('svg').attr('viewBox', `0 0 ${W} ${H}`).attr('class', 'map').attr('role', 'application')
    .attr('aria-label', 'Interactive world map. Use the search to select a country with the keyboard.');
  const proj = d3.geoNaturalEarth1().fitExtent([[8, 8], [W - 8, H - 8]], geo);
  const path = d3.geoPath(proj);
  const g = svg.append('g');
  const gC = g.append('g').attr('class', 'countries');
  g.append('path').datum(borders).attr('class', 'borders').attr('d', path);
  const gArcs = g.append('g').attr('class', 'arcs');
  const gSites = g.append('g').attr('class', 'sites');
  const gOut = g.append('g').attr('class', 'outages');

  let metric = 'traffic', selected = null, layers = { sites: true, outages: true, arcs: false }, k = 1;

  const countries = gC.selectAll('path').data(geo.features).join('path').attr('d', path).attr('class', 'country')
    .on('mousemove', (e, f) => {
      const n = f.properties.name; const v = countryMetric(n, metric);
      const o = outages().filter(x => x.country === n && !x.end).length;
      tip.show(`<div class="tt-h">${n}</div>${METRICS[metric].label}<b style="margin-left:8px">${METRICS[metric].fmt(v)}</b>${o ? '<div class="tt-warn">⚠ Ongoing outage</div>' : ''}`, e.clientX, e.clientY);
    })
    .on('mouseleave', tip.hide)
    .on('click', (e, f) => onSelect(f.properties.name));

  gSites.selectAll('circle').data(SITES).join('circle')
    .attr('cx', d => proj([d[1], d[2]])[0]).attr('cy', d => proj([d[1], d[2]])[1]).attr('r', 2.6).attr('class', 'site')
    .on('mousemove', (e, d) => tip.show(`<div class="tt-h">${d[0]}</div>Edge location`, e.clientX, e.clientY)).on('mouseleave', tip.hide);

  function drawOutages() {
    const active = outages().filter(o => !o.end || Date.now() - o.end < 3 * 864e5);
    const byC = d3.group(active, d => d.country);
    const data = [...byC].filter(([c]) => CAPITALS[c]).map(([c, list]) => ({ c, list, p: proj(CAPITALS[c]), live: list.some(x => !x.end) }));
    const sel = gOut.selectAll('g').data(data, d => d.c).join(enter => {
      const gg = enter.append('g').attr('class', 'pin');
      gg.append('circle').attr('class', 'pulse').attr('r', 6);
      gg.append('path').attr('d', 'M0,-9 L8,5 L-8,5 Z').attr('class', 'tri');
      gg.append('text').attr('y', 3.5).attr('text-anchor', 'middle').attr('class', 'tri-t').text('!');
      return gg;
    });
    sel.attr('transform', d => `translate(${d.p}) scale(${1 / Math.sqrt(k)})`).classed('live', d => d.live)
      .on('mousemove', (e, d) => tip.show(`<div class="tt-h">${d.c}</div>${d.list.map(o => `${o.cause} · ${o.scope}${o.end ? '' : ' <span class="tt-warn">ongoing</span>'}`).join('<br>')}`, e.clientX, e.clientY))
      .on('mouseleave', tip.hide).on('click', (e, d) => onSelect(d.c, 'outages'));
  }

  function drawArcs() {
    gArcs.selectAll('*').remove();
    if (!layers.arcs) return;
    const arcs = attackArcs(16);
    arcs.forEach((a, i) => {
      const p0 = proj(a.from), p1 = proj(a.to);
      const mx = (p0[0] + p1[0]) / 2, my = (p0[1] + p1[1]) / 2 - Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) * 0.3;
      const p = gArcs.append('path').attr('class', 'arc').attr('d', `M${p0}Q${mx},${my} ${p1}`).attr('stroke-width', (0.6 + a.size * 1.6) / Math.sqrt(k));
      const L = p.node().getTotalLength();
      p.attr('stroke-dasharray', `${L} ${L}`).attr('stroke-dashoffset', L)
        .transition().delay(i * 180).duration(1400).ease(d3.easeCubicInOut).attr('stroke-dashoffset', 0)
        .transition().duration(1200).style('opacity', 0);
      gArcs.append('circle').attr('class', 'arc-hit').attr('cx', p1[0]).attr('cy', p1[1]).attr('r', 0)
        .transition().delay(i * 180 + 1300).duration(400).attr('r', 5 / Math.sqrt(k)).transition().duration(800).style('opacity', 0);
    });
  }
  let arcTimer = setInterval(drawArcs, 6000);

  function paint() {
    const vals = geo.features.map(f => countryMetric(f.properties.name, metric));
    const max = metric === 'traffic' ? d3.quantile(vals.sort(d3.ascending), 0.97) : d3.max(vals);
    const scale = d3.scaleSequential().domain([0, max]).interpolator(t => d3.interpolate(cssVar('--map0'), cssVar('--map1'))(Math.pow(Math.min(1, t), metric === 'traffic' ? 0.55 : metric === 'attacks' ? 0.6 : 1)));
    countries.transition().duration(500).attr('fill', f => scale(countryMetric(f.properties.name, metric)));
    countries.classed('selected', f => f.properties.name === selected);
    gSites.style('display', layers.sites ? null : 'none');
    gOut.style('display', layers.outages ? null : 'none');
    drawOutages();
  }

  const zoom = d3.zoom().scaleExtent([1, 12]).translateExtent([[0, 0], [W, H]]).on('zoom', e => {
    k = e.transform.k; g.attr('transform', e.transform);
    gSites.selectAll('circle').attr('r', 2.6 / Math.sqrt(k));
    g.select('.borders').attr('stroke-width', 0.5 / k);
    countries.attr('stroke-width', 0.4 / k);
    drawOutages();
  });
  svg.call(zoom).on('dblclick.zoom', null);

  function focus(name) {
    selected = name;
    const f = geo.features.find(x => x.properties.name === name);
    if (!f) { svg.transition().duration(750).call(zoom.transform, d3.zoomIdentity); paint(); return; }
    const [[x0, y0], [x1, y1]] = path.bounds(f);
    const s = Math.min(4.5, 0.7 / Math.max((x1 - x0) / W, (y1 - y0) / H));
    svg.transition().duration(750).call(zoom.transform, d3.zoomIdentity.translate(W / 2, H / 2).scale(s).translate(-(x0 + x1) / 2, -(y0 + y1) / 2));
    paint();
  }

  paint();
  return {
    setMetric(m) { metric = m; paint(); },
    setLayer(name, on) { layers[name] = on; paint(); if (name === 'arcs') drawArcs(); },
    focus,
    zoomBy(f) { svg.transition().duration(300).call(zoom.scaleBy, f); },
    reset() { selected = null; svg.transition().duration(600).call(zoom.transform, d3.zoomIdentity); paint(); },
    repaint: paint,
    svg: () => svg.node(),
    destroy() { clearInterval(arcTimer); }
  };
}

function cssVar(n) { return getComputedStyle(document.documentElement).getPropertyValue(n).trim(); }
