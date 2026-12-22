import assert from "node:assert/strict";
import { test } from "node:test";
import { listCertificates, unexpectedCertificates } from "./verify-certificates.mjs";

const now = Date.parse("2026-12-22T12:00:00Z");
const ours = { issuer: "Let's Encrypt", names: ["*.puzed.com", "puzed.com"], notBefore: "2026-12-20T06:53:49Z" };

test("our own certificates pass", () => {
  const crtSh = { ...ours, issuer: "C=US, O=Let's Encrypt, CN=E7" };
  assert.deepEqual(unexpectedCertificates([ours, crtSh], now), []);
});

test("another authority or a name we never request is reported once", () => {
  const named = { ...ours, names: ["auth.puzed.com"] };
  const issued = { ...ours, issuer: "Example CA" };
  assert.deepEqual(unexpectedCertificates([named, named, issued], now), [
    "2026-12-20T06:53:49Z: unexpected name auth.puzed.com (Let's Encrypt)",
    "2026-12-20T06:53:49Z: unexpected issuer Example CA for *.puzed.com, puzed.com",
  ]);
  assert.deepEqual(unexpectedCertificates([{ ...named, notBefore: "2026-12-01T00:00:00Z" }], now), []);
});

test("every page is read, and the second log answers when the first cannot", async () => {
  const item = { dns_names: ours.names, id: "7", issuer: { friendly_name: ours.issuer }, not_before: ours.notBefore };
  const paged = await listCertificates("puzed.com", async (url) =>
    Response.json(new URL(url).searchParams.has("after") ? [] : [item]),
  );
  assert.deepEqual(paged, [ours]);

  const backup = [{ issuer_name: "Let's Encrypt", name_value: "*.puzed.com\npuzed.com", not_before: "2026-12-20T06:53:49" }];
  const fallback = await listCertificates("puzed.com", async (url) =>
    url.includes("crt.sh") ? Response.json(backup) : new Response("", { status: 429 }),
  );
  assert.deepEqual(fallback, [ours]);
  await assert.rejects(listCertificates("puzed.com", async () => Response.json([])), /no certificate log could be read/);
});
