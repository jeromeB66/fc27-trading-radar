const cors = {
  "Access-Control-Allow-Origin": "https://jeromeb66.github.io",
  "Access-Control-Allow-Methods": "GET, PUT, OPTIONS",
  "Access-Control-Allow-Headers": "Authorization, Content-Type",
  "Vary": "Origin"
};
function response(data, status=200) {
  return new Response(JSON.stringify(data), {status, headers:{...cors,"Content-Type":"application/json","Cache-Control":"no-store"}});
}
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === "OPTIONS") return new Response(null,{status:204,headers:cors});
    if (url.pathname === "/health" && request.method === "GET") return response({ok:true,service:"MY COACH encrypted sync",version:"1.0.0"});
    if (!url.pathname.startsWith("/sync/")) return response({error:"Not found"},404);
    if (!env.SYNC_TOKEN) return response({error:"Server not configured"},503);
    const auth = request.headers.get("Authorization") || "";
    if (auth !== "Bearer " + env.SYNC_TOKEN) return response({error:"Unauthorized"},401);
    const familyId = decodeURIComponent(url.pathname.slice(6));
    if (!/^[a-zA-Z0-9_-]{6,64}$/.test(familyId)) return response({error:"Invalid family ID"},400);
    if (request.method === "GET") {
      const row = await env.DB.prepare("SELECT payload, revision, updated_at FROM couple_sync WHERE family_id = ?").bind(familyId).first();
      return response(row ? {payload:row.payload,revision:row.revision,updatedAt:row.updated_at} : {payload:null,revision:0,updatedAt:null});
    }
    if (request.method === "PUT") {
      let body;
      try { body = await request.json(); } catch { return response({error:"Invalid JSON"},400); }
      if (typeof body.payload !== "string" || body.payload.length > 2500000) return response({error:"Invalid or oversized encrypted payload"},413);
      const expected = Number(body.expectedRevision);
      if (!Number.isInteger(expected) || expected < 0) return response({error:"Invalid revision"},400);
      const now = new Date().toISOString();
      let result;
      if (expected === 0) {
        result = await env.DB.prepare("INSERT INTO couple_sync (family_id,payload,revision,updated_at) VALUES (?,?,1,?) ON CONFLICT(family_id) DO NOTHING").bind(familyId,body.payload,now).run();
      } else {
        result = await env.DB.prepare("UPDATE couple_sync SET payload = ?, revision = revision + 1, updated_at = ? WHERE family_id = ? AND revision = ?").bind(body.payload,now,familyId,expected).run();
      }
      if (!result.meta || result.meta.changes !== 1) {
        const row = await env.DB.prepare("SELECT revision,updated_at FROM couple_sync WHERE family_id = ?").bind(familyId).first();
        return response({error:"Revision conflict",revision:row?.revision||0,updatedAt:row?.updated_at||null},409);
      }
      return response({ok:true,revision:expected+1,updatedAt:now});
    }
    return response({error:"Method not allowed"},405);
  }
};