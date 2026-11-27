// Steadfast Bring!: each person's own Bring! account, to send the shopping list to it.
// The sign-in (email and password) is sealed with AES-256-GCM (core.js) under BRING_SEAL_KEY, a function secret,
// and bound to the person's user id. It sits in user_bring, which no browser can read (row-level security with no
// policies); only this function, with the service role, reads it, and only for the person who is signed in.
// Deploy: supabase secrets set BRING_SEAL_KEY=<32 random bytes, base64>; supabase functions deploy bring  (docs/SETUP.md).
import { createClient } from "npm:@supabase/supabase-js@2.119.0";
import * as core from "./core.js";

const URL_ = Deno.env.get("SUPABASE_URL")!;
const SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const SEAL = Deno.env.get("BRING_SEAL_KEY") ?? "";
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const db = createClient(URL_, SERVICE, { auth: { persistSession: false } });
const deps = { fetch: (url: string, init: RequestInit) => fetch(url, init) };

function reply(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    const jwt = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
    const { data: { user } } = await db.auth.getUser(jwt);
    if (!user) return reply({ error: "Sign in first." }, 401);
    const body = await req.json().catch(() => ({}));
    const action = String(body.action ?? "");

    const { data, error } = await db.from("user_bring").select("data").eq("user_id", user.id).maybeSingle();
    if (error) { console.error("read user_bring failed:", error.code, error.message); throw new core.BringError(`Bring! settings could not be read (user_bring: ${error.code ?? "error"}).`, 500); }
    const saved = await core.openRow(data?.data, SEAL, user.id);

    const out = await core.handle(action, body, saved, deps);
    if (out.save === null) {
      const { error: e } = await db.from("user_bring").delete().eq("user_id", user.id);
      if (e) throw new core.BringError("Could not remove the Bring! sign-in. Try again.", 500);
    } else if (out.save) {
      const row = await core.closeRow(out.save, SEAL, user.id);
      const { error: e } = await db.from("user_bring").upsert({ user_id: user.id, data: row, updated_at: new Date().toISOString() });
      if (e) { console.error("write user_bring failed:", e.code, e.message); throw new core.BringError("Could not save the Bring! sign-in. Try again.", 500); }
    }
    return reply(out.reply);
  } catch (e) {
    const status = e instanceof core.BringError ? e.status : 500;
    if (!(e instanceof core.BringError)) console.error("bring failed:", e);
    return reply({ error: e instanceof core.BringError ? e.message : "Something went wrong sending to Bring!." }, status);
  }
});
