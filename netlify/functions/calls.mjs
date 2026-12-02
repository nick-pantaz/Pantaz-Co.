// Private call tracker API, used only by the unlisted tracker page.
// Every request must send the passcode (env var CALLS_PASSCODE, set in the
// Netlify UI, never committed) in the x-passcode header.
// All calls live in one Netlify Blobs JSON document: [{id, booked, at}].
import { getStore } from "@netlify/blobs";
import { createHash, timingSafeEqual, randomUUID } from "node:crypto";

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store", "x-robots-tag": "noindex" },
  });

const digest = (s) => createHash("sha256").update(String(s)).digest();

export default async (req) => {
  const expected = Netlify.env.get("CALLS_PASSCODE");
  const given = req.headers.get("x-passcode") || "";
  if (!expected || !timingSafeEqual(digest(given), digest(expected))) {
    return json({ error: "Wrong passcode" }, 401);
  }

  const store = getStore({ name: "call-tracker", consistency: "strong" });
  const calls = (await store.get("calls", { type: "json" })) || [];

  if (req.method === "GET") return json(calls);

  if (req.method === "POST") {
    const body = await req.json().catch(() => ({}));
    const call = { id: randomUUID(), booked: body.booked === true, at: Date.now() };
    calls.unshift(call);
    await store.setJSON("calls", calls);
    return json(call, 201);
  }

  if (req.method === "DELETE") {
    const id = new URL(req.url).searchParams.get("id");
    const next = calls.filter((c) => c.id !== id);
    if (next.length !== calls.length) await store.setJSON("calls", next);
    return json({ ok: true });
  }

  return json({ error: "Method not allowed" }, 405);
};

export const config = { path: "/api/calls" };
