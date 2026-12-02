// Netlify Function: Ping Latency & Download Speed Test Probe (Real Throughput Measurement)
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS",
  "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate",
  "Pragma": "no-cache",
  "Expires": "0"
};

export default async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders });
  }

  const url = new URL(req.url);
  const path = url.pathname;

  // GET /api/network/ping
  if (path.endsWith("/ping")) {
    return new Response(
      JSON.stringify({ ok: true, serverTime: Date.now() }),
      {
        status: 200,
        headers: {
          ...corsHeaders,
          "Content-Type": "application/json"
        }
      }
    );
  }

  // GET /api/network/speedtest?bytes=1572864
  if (path.endsWith("/speedtest")) {
    const requestedBytes = parseInt(url.searchParams.get("bytes") || "1572864", 10);
    const size = Math.max(262144, Math.min(isNaN(requestedBytes) ? 1572864 : requestedBytes, 3145728));
    const buf = new Uint8Array(size);
    // Isi pola byte non-konstan agar CDN/Gzip tidak mengkompresi payload menjadi 0ms palsu
    for (let i = 0; i < size; i += 64) {
      buf[i] = (i * 31 + 17) & 0xff;
      if (i + 1 < size) buf[i + 1] = ((i >> 3) * 73 + 91) & 0xff;
    }

    return new Response(buf, {
      status: 200,
      headers: {
        ...corsHeaders,
        "Content-Type": "application/octet-stream",
        "Content-Length": String(size)
      }
    });
  }

  return new Response(JSON.stringify({ error: "Not Found" }), {
    status: 404,
    headers: { ...corsHeaders, "Content-Type": "application/json" }
  });
};
