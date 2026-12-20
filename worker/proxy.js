// Optional live-data proxy (Cloudflare Worker / any edge runtime with fetch).
// Keeps your API token server-side and normalises responses to the shape
// Vantage expects: { series: [{ t: ISOString, v: number }] }.
//
// Deploy, set the secret RADAR_TOKEN (an API token with Radar read access),
// then build the site with VITE_API_BASE=https://<your-worker-host>.
const RANGE = { '24h': '1d', '7d': '7d', '30d': '28d', '1y': '52w' };

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const cors = { 'Access-Control-Allow-Origin': env.ALLOW_ORIGIN || '*', 'Content-Type': 'application/json' };
    if (url.pathname !== '/traffic') return new Response('{"error":"not found"}', { status: 404, headers: cors });

    const range = RANGE[url.searchParams.get('range')] || '7d';
    const loc = url.searchParams.get('location');
    const q = new URLSearchParams({ dateRange: range, format: 'json' });
    if (loc && /^[A-Z]{2}$/.test(loc)) q.set('location', loc); // ISO-2 codes only

    const upstream = await fetch(`https://api.cloudflare.com/client/v4/radar/http/timeseries?${q}`, {
      headers: { Authorization: `Bearer ${env.RADAR_TOKEN}` },
      cf: { cacheTtl: 300 }
    });
    if (!upstream.ok) return new Response(JSON.stringify({ error: upstream.status }), { status: 502, headers: cors });
    const j = await upstream.json();
    const s = j.result?.serie_0 || {};
    const series = (s.timestamps || []).map((t, i) => ({ t, v: Number(s.values[i]) }));
    return new Response(JSON.stringify({ series }), { headers: { ...cors, 'Cache-Control': 'public, max-age=300' } });
  }
};
