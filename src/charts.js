import * as d3 from 'd3';

const tip = (() => {
  const el = document.createElement('div');
  el.className = 'tooltip';
  el.setAttribute('role', 'tooltip');
  document.body.appendChild(el);
  return {
    show(html, x, y) {
      el.innerHTML = html; el.style.opacity = 1;
      const w = el.offsetWidth, h = el.offsetHeight;
      el.style.left = Math.min(window.innerWidth - w - 8, x + 14) + 'px';
      el.style.top = Math.max(8, y - h - 10) + 'px';
    },
    hide() { el.style.opacity = 0; }
  };
})();
export { tip };

export const SERIES_COLORS = ['var(--c1)', 'var(--c2)', 'var(--c3)', 'var(--c4)', 'var(--c5)', 'var(--c6)'];

const fmtTime = range => range === '24h' ? d3.timeFormat('%H:%M') : range === '1y' ? d3.timeFormat('%b') : d3.timeFormat('%b %d');
const fmtFull = d3.timeFormat('%a %b %d, %H:%M UTC');

/**
 * Multi-series line / area chart.
 * series: [{ name, data:[{t,v}], color, dashed, area }]
 * bands:  [{ start, end, label }] shaded annotation regions (e.g. outages)
 */
export function lineChart(el, series, { range = '7d', height = 220, unit = '', normalize = false, bands = [], yFmt } = {}) {
  el.innerHTML = '';
  const width = el.clientWidth || 600;
  const m = { t: 10, r: 12, b: 26, l: 40 };
  const svg = d3.select(el).append('svg').attr('viewBox', `0 0 ${width} ${height}`).attr('class', 'chart').attr('role', 'img')
    .attr('aria-label', series.map(s => s.name).join(', ') + ' time series');
  const all = series.flatMap(s => s.data);
  if (!all.length) return;
  let sData = series;
  if (normalize) {
    const max = d3.max(all, d => d.v) || 1;
    sData = series.map(s => ({ ...s, data: s.data.map(d => ({ t: d.t, v: (d.v / max) * 100 })) }));
  }
  const x = d3.scaleUtc().domain(d3.extent(all, d => d.t)).range([m.l, width - m.r]);
  const y = d3.scaleLinear().domain([0, d3.max(sData.flatMap(s => s.data), d => d.v) * 1.1]).nice().range([height - m.b, m.t]);
  const yf = yFmt || (v => d3.format('~s')(v) + unit);

  svg.append('g').attr('class', 'grid').attr('transform', `translate(${m.l},0)`)
    .call(d3.axisLeft(y).ticks(4).tickSize(-(width - m.l - m.r)).tickFormat(yf))
    .call(g => g.select('.domain').remove());
  svg.append('g').attr('class', 'axis').attr('transform', `translate(0,${height - m.b})`)
    .call(d3.axisBottom(x).ticks(Math.max(3, Math.floor(width / 110))).tickFormat(fmtTime(range)).tickSizeOuter(0));

  for (const b of bands) {
    const x0 = x(new Date(Math.max(b.start, x.domain()[0]))); const x1 = x(new Date(b.end ?? Date.now()));
    if (x1 < m.l) continue;
    svg.append('rect').attr('class', 'band').attr('x', x0).attr('y', m.t).attr('width', Math.max(2, x1 - x0)).attr('height', height - m.t - m.b)
      .on('mousemove', e => tip.show(`<b>${b.label}</b>`, e.clientX, e.clientY)).on('mouseleave', tip.hide);
  }

  sData.forEach((s, i) => {
    const color = s.color || SERIES_COLORS[i % SERIES_COLORS.length];
    if (s.area !== false) {
      const gid = 'g' + Math.random().toString(36).slice(2);
      const grad = svg.append('defs').append('linearGradient').attr('id', gid).attr('x1', 0).attr('x2', 0).attr('y1', 0).attr('y2', 1);
      grad.append('stop').attr('offset', '0%').attr('stop-color', color).attr('stop-opacity', 0.28);
      grad.append('stop').attr('offset', '100%').attr('stop-color', color).attr('stop-opacity', 0);
      svg.append('path').datum(s.data).attr('fill', `url(#${gid})`)
        .attr('d', d3.area().x(d => x(d.t)).y0(y(0)).y1(d => y(d.v)).curve(d3.curveMonotoneX));
    }
    const path = svg.append('path').datum(s.data).attr('fill', 'none').attr('stroke', color).attr('stroke-width', 1.8)
      .attr('stroke-dasharray', s.dashed ? '4 4' : null)
      .attr('d', d3.line().x(d => x(d.t)).y(d => y(d.v)).curve(d3.curveMonotoneX));
    if (!s.dashed && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const L = path.node().getTotalLength();
      path.attr('stroke-dasharray', `${L} ${L}`).attr('stroke-dashoffset', L).transition().duration(900).ease(d3.easeCubicOut).attr('stroke-dashoffset', 0)
        .on('end', () => path.attr('stroke-dasharray', null));
    }
  });

  // crosshair
  const cross = svg.append('line').attr('class', 'cross').attr('y1', m.t).attr('y2', height - m.b).style('opacity', 0);
  const dots = sData.map((s, i) => svg.append('circle').attr('r', 3.5).attr('fill', s.color || SERIES_COLORS[i % 6]).style('opacity', 0));
  const bis = d3.bisector(d => d.t).center;
  svg.append('rect').attr('x', m.l).attr('y', m.t).attr('width', width - m.l - m.r).attr('height', height - m.t - m.b).attr('fill', 'transparent')
    .on('mousemove', e => {
      const [mx] = d3.pointer(e); const t = x.invert(mx);
      let html = '';
      sData.forEach((s, i) => {
        const d = s.data[bis(s.data, t)]; if (!d) return;
        if (i === 0) { cross.attr('x1', x(d.t)).attr('x2', x(d.t)).style('opacity', 1); html += `<div class="tt-h">${fmtFull(d.t)}</div>`; }
        dots[i].attr('cx', x(d.t)).attr('cy', y(d.v)).style('opacity', 1);
        html += `<div class="tt-r"><i style="background:${s.color || SERIES_COLORS[i % 6]}"></i>${s.name}<b>${yf(d.v)}</b></div>`;
      });
      tip.show(html, e.clientX, e.clientY);
    })
    .on('mouseleave', () => { tip.hide(); cross.style('opacity', 0); dots.forEach(d => d.style('opacity', 0)); });

  el._export = () => toCSV(series);
}

export function legend(el, items) {
  el.innerHTML = items.map((s, i) => `<span class="lg"><i style="background:${s.color || SERIES_COLORS[i % 6]}${s.dashed ? ';opacity:.5' : ''}"></i>${s.name}</span>`).join('');
}

export function donut(el, data, { size = 150, center = '', sub = '' } = {}) {
  el.innerHTML = '';
  const r = size / 2;
  const svg = d3.select(el).append('svg').attr('viewBox', `0 0 ${size} ${size}`).attr('width', size).attr('height', size).attr('class', 'donut');
  const g = svg.append('g').attr('transform', `translate(${r},${r})`);
  const arc = d3.arc().innerRadius(r * 0.66).outerRadius(r - 2).cornerRadius(3).padAngle(0.015);
  g.selectAll('path').data(d3.pie().sort(null).value(d => d.v)(data)).join('path')
    .attr('fill', (d, i) => data[i].color || SERIES_COLORS[i % 6])
    .on('mousemove', (e, d) => tip.show(`${d.data.k}<b style="margin-left:8px">${d.data.v.toFixed(1)}%</b>`, e.clientX, e.clientY))
    .on('mouseleave', tip.hide)
    .transition().duration(800).attrTween('d', d => { const i = d3.interpolate({ startAngle: 0, endAngle: 0 }, d); return t => arc(i(t)); });
  g.append('text').attr('class', 'donut-c').attr('dy', sub ? '-0.1em' : '0.35em').text(center);
  if (sub) g.append('text').attr('class', 'donut-s').attr('dy', '1.3em').text(sub);
  el._export = () => toCSV([{ name: 'share', data: data.map(d => ({ t: d.k, v: d.v })) }]);
}

export function barList(el, data, { fmt = v => v.toFixed(1) + '%', max, onClick, extra } = {}) {
  const mx = max ?? d3.max(data, d => d.v);
  el.innerHTML = `<ol class="barlist">${data.map((d, i) => `
    <li data-i="${i}" ${onClick ? 'tabindex="0" class="click"' : ''}>
      <span class="bl-k">${d.rank ? `<em>${d.rank}</em>` : ''}${d.k}</span>
      <span class="bl-bar"><span style="width:${(d.v / mx) * 100}%; background:${d.color || 'var(--c1)'}"></span></span>
      <span class="bl-v">${fmt(d.v, d)}</span>${extra ? `<span class="bl-x">${extra(d)}</span>` : ''}
    </li>`).join('')}</ol>`;
  if (onClick) el.querySelectorAll('li').forEach(li => {
    const go = () => onClick(data[+li.dataset.i]);
    li.addEventListener('click', go); li.addEventListener('keydown', e => e.key === 'Enter' && go());
  });
  el._export = () => toCSV([{ name: 'value', data: data.map(d => ({ t: d.k, v: d.v })) }]);
}

export function stackBar(el, data) {
  const total = d3.sum(data, d => d.v);
  el.innerHTML = `<div class="stack">${data.map((d, i) => `<span style="flex:${d.v};background:${d.color || SERIES_COLORS[i % 6]}" title="${d.k}: ${d.v.toFixed(1)}%"></span>`).join('')}</div>
  <div class="stack-lg">${data.map((d, i) => `<span><i style="background:${d.color || SERIES_COLORS[i % 6]}"></i>${d.k} <b>${((d.v / total) * 100).toFixed(1)}%</b></span>`).join('')}</div>`;
}

export function heatmap(el, cells) {
  el.innerHTML = '';
  const w = el.clientWidth || 500, cw = (w - 34) / 24, ch = 16, h = ch * 7 + 20;
  const svg = d3.select(el).append('svg').attr('viewBox', `0 0 ${w} ${h}`).attr('class', 'chart');
  const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const color = d3.scaleSequential(t => d3.interpolate(getComputedStyle(document.documentElement).getPropertyValue('--heat0').trim() || '#1b2230', getComputedStyle(document.documentElement).getPropertyValue('--c1').trim() || '#22d3ee')(t)).domain([0, 1]);
  svg.selectAll('rect').data(cells).join('rect').attr('x', d => 34 + d.h * cw).attr('y', d => d.d * ch).attr('width', cw - 2).attr('height', ch - 2).attr('rx', 2)
    .attr('fill', d => color(d.v))
    .on('mousemove', (e, d) => tip.show(`${days[d.d]} ${String(d.h).padStart(2, '0')}:00 <b style="margin-left:6px">${Math.round(d.v * 100)}</b>`, e.clientX, e.clientY)).on('mouseleave', tip.hide);
  svg.selectAll('.dl').data(days).join('text').attr('class', 'tick-t').attr('x', 0).attr('y', (d, i) => i * ch + 11).text(d => d);
  svg.selectAll('.hl').data([0, 6, 12, 18, 23]).join('text').attr('class', 'tick-t').attr('x', d => 34 + d * cw).attr('y', h - 4).text(d => String(d).padStart(2, '0') + 'h');
}

export function sparkline(el, data, color = 'var(--c1)') {
  el.innerHTML = '';
  const w = el.clientWidth || 120, h = el.clientHeight || 32;
  const x = d3.scaleLinear().domain([0, data.length - 1]).range([0, w]);
  const y = d3.scaleLinear().domain(d3.extent(data, d => d.v)).range([h - 2, 2]);
  const svg = d3.select(el).append('svg').attr('viewBox', `0 0 ${w} ${h}`).attr('preserveAspectRatio', 'none');
  svg.append('path').datum(data).attr('fill', 'none').attr('stroke', color).attr('stroke-width', 1.5).attr('d', d3.line().x((d, i) => x(i)).y(d => y(d.v)).curve(d3.curveMonotoneX));
}

// ---------- exports ----------
export function toCSV(series) {
  const rows = ['series,key,value'];
  for (const s of series) for (const d of s.data) rows.push(`"${s.name}","${d.t instanceof Date ? d.t.toISOString() : d.t}",${(+d.v).toFixed(4)}`);
  return rows.join('\n');
}
export function download(name, text, type = 'text/csv') {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
export async function svgToPNG(svgEl, name) {
  const clone = svgEl.cloneNode(true);
  const cs = getComputedStyle(document.documentElement);
  // inline CSS variables so the export renders standalone
  let s = new XMLSerializer().serializeToString(clone).replace(/var\((--[\w-]+)\)/g, (_, v) => cs.getPropertyValue(v).trim() || '#888');
  const vb = svgEl.viewBox.baseVal; const W = vb.width || svgEl.clientWidth, H = vb.height || svgEl.clientHeight;
  if (!s.includes('xmlns=')) s = s.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"');
  const img = new Image();
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(s);
  await img.decode();
  const c = document.createElement('canvas'); c.width = W * 2; c.height = H * 2;
  const ctx = c.getContext('2d'); ctx.fillStyle = cs.getPropertyValue('--card').trim() || '#fff'; ctx.fillRect(0, 0, c.width, c.height);
  ctx.scale(2, 2); ctx.drawImage(img, 0, 0, W, H);
  c.toBlob(b => { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = name; a.click(); });
}
