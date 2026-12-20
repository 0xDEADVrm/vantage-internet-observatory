# Vantage — Internet Observatory

An open-source, interactive dashboard for Internet health: traffic, AI & bot activity, outages,
attacks, protocol adoption and routing anomalies. It's a single static site built with Vite and D3,
with no backend required.

> **Data notice:** by default Vantage shows **synthetic demo data** generated in the browser
> (seeded so it stays stable between reloads). Domain names, crawler names, ASNs (documentation
> range 64496–64511) and prefixes (RFC 5737) are illustrative. Connect a live adapter (below) to show real measurements.

## Features

| Area | What you get |
|---|---|
| **World map** | Zoom/pan choropleth with 6 layers (traffic, IPv6, bots, attack origin, post-quantum TLS, speed), edge-site dots, pulsing outage pins, animated live attack arcs, fullscreen, PNG export |
| **KPI strip** | Traffic trend, bot share, active outages, attacks mitigated, HTTP/3 and post-quantum share, each with a sparkline |
| **Traffic** | Normalised time series with previous-period overlay, outage bands, **compare any two locations**, weekly heatmap, device/OS/browser split |
| **AI & Bots** | Bot score, human vs verified vs unverified bots, crawl purpose, AI crawler activity by purpose, top crawlers with crawl-to-refer ratio |
| **Outages** | Outage center table (cause, scope, ASN, impact, duration, verified state), cause breakdown, 30-day timeline |
| **Popularity** | Top-domain ranking with category filters, rank movement, rising domains |
| **Security** | Peak Tbps/Mpps/Mrps, L3/4 vs L7 series, attack vectors, targeted industries, top sources |
| **Protocols** | HTTP versions, IPv6, TLS versions, 12-month post-quantum trend, IPv6 leaders |
| **Routing** | BGP anomaly feed (hijacks, leaks, MOAS, RPKI-invalid), RPKI validation share, update volume |
| **Country drawer** | Click any country for its 7-day traffic, all metrics, rank and recent outages |
| **Ask box** | Natural-language questions answered locally: “outages in Kenya”, “compare Japan and Brazil”, “IPv6 in India” |
| **Command palette** | `⌘K` / `/` search over countries, sections, domains, outage IDs, ASNs and commands |
| **Shareable state** | Every view (tab, location, range, layer, comparison) is in the URL hash |
| **Export** | CSV and PNG for every chart, CSV for every table |
| **Live mode** | Auto-refreshing KPIs and a scrolling event ticker; pauses when the tab is hidden |
| **Polish** | Dark/light theme, responsive to mobile, keyboard shortcuts (`?`), reduced-motion support, ARIA roles |

## Quick start

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # static output in dist/
```

## Keyboard shortcuts

`⌘K` or `/` search · `1`–`7` sections · `T` theme · `L` live updates · `W` worldwide · `?` help · `Esc` close

## Live data (optional)

`worker/proxy.js` is a small edge function that keeps an API token server-side and returns
`{ series: [{ t, v }] }`. Deploy it, set the `RADAR_TOKEN` secret, then build with:

```bash
VITE_API_BASE=https://your-proxy.example npm run build
```

When `VITE_API_BASE` is set, the Traffic chart uses the adapter and falls back to demo data on error.
Add more adapters in `src/data.js` by following `liveTraffic()`.

## Deploy

A GitHub Pages workflow is included at `.github/workflows/pages.yml`. Enable Pages
(Settings → Pages → Source: GitHub Actions) and push to `main`. To use live data in CI, set the
repository variable `VITE_API_BASE`.

## Project layout

```
src/
  main.js     app shell, state/URL sync, tabs, drawer, palette, Ask, shortcuts
  map.js      D3 world map (zoom, layers, outages, attack arcs)
  charts.js   line/area, donut, bar list, stack, heatmap, sparkline, CSV/PNG export
  data.js     seeded synthetic data + live adapter
  geo.js      country weights, edge sites, coordinates
  styles.css  design tokens, dark/light themes, responsive layout
worker/proxy.js  optional live-data proxy
```

## License

MIT
