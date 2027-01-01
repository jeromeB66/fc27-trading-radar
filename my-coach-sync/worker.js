const corsHeaders = {
  "Access-Control-Allow-Origin": "https://jeromeb66.github.io",
  "Access-Control-Allow-Methods": "GET, PUT, OPTIONS",
  "Access-Control-Allow-Headers": "Authorization, Content-Type",
  "Access-Control-Max-Age": "86400",
  "Vary": "Origin"
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }
  });
}

function authorized(request, env) {
  const value = request.headers.get("Authorization") || "";
  const expected = "Bearer " + env.SYNC_TOKEN;
  if (!env.SYNC_TOKEN || value.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < value.length; i++) diff |= value.charCodeAt(i) ^ expected.charCodeAt(i);
  return diff === 0;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === "OPTIONS") {
      const origin = request.headers.get("Origin") || "";
      if (origin !== "https://jeromeb66.github.io") return new Response(null, { status: 403 });
      return new Response(null, { status: 204, headers: corsHeaders });
    }
    if (url.pathname === "/health" && request.method === "GET") {
      return json({ ok: true, service: "MY COACH Sync", version: "1.0.0", encryptedPayloads: true });
    }
    if (!url.pathname.startsWith("/sync/")) return json({ error: "Route inconnue." }, 404);
    if (!authorized(request, env)) return json({ error: "Accès refusé." }, 401);
    if (!env.DB) return json({ error: "Base D1 non configurée." }, 503);

    const familyId = decodeURIComponent(url.pathname.slice(6));
    if (!/^[A-Za-z0-9_-]{6,64}$/.test(familyId)) return json({ error: "Identifiant de famille invalide." }, 400);

    if (request.method === "GET") {
      const row = await env.DB.prepare("SELECT revision, payload, updated_at FROM couple_sync WHERE family_id = ?")
        .bind(familyId).first();
      return json({ revision: row?.revision ?? 0, payload: row?.payload ?? null, updatedAt: row?.updated_at ?? null });
    }

    if (request.method === "PUT") {
      const length = Number(request.headers.get("Content-Length") || 0);
      if (length > 1_500_000) return json({ error: "Sauvegarde trop volumineuse (limite 1,5 Mo)." }, 413);
      let body;
      try { body = await request.json(); } catch { return json({ error: "Corps JSON invalide." }, 400); }
      if (!Number.isSafeInteger(body.expectedRevision) || body.expectedRevision < 0 ||
          typeof body.payload !== "string" || body.payload.length > 1_500_000) {
        return json({ error: "Révision ou sauvegarde invalide." }, 400);
      }
      const now = new Date().toISOString();
      const result = await env.DB.prepare(
        "INSERT INTO couple_sync (family_id, payload, revision, updated_at) SELECT ?, ?, 1, ? WHERE ? = 0 " +
        "ON CONFLICT(family_id) DO UPDATE SET payload = excluded.payload, revision = couple_sync.revision + 1, updated_at = excluded.updated_at " +
        "WHERE couple_sync.revision = ?"
      ).bind(familyId, body.payload, now, body.expectedRevision, body.expectedRevision).run();
      if (!result.meta || result.meta.changes !== 1) {
        const current = await env.DB.prepare("SELECT revision FROM couple_sync WHERE family_id = ?").bind(familyId).first();
        return json({ error: "Conflit : une sauvegarde plus récente existe.", revision: current?.revision ?? 0 }, 409);
      }
      return json({ ok: true, revision: body.expectedRevision + 1, updatedAt: now });
    }
    return json({ error: "Méthode non autorisée." }, 405);
  }
};