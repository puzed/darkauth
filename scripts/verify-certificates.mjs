// Looks through the public certificate logs for certificates we did not expect
// on our sign-in domain. A certificate someone else holds lets them pose as the
// login page, so this looks for the signs of one: another certificate authority,
// or a name we never ask for by itself.
//
// It cannot tell our own wildcard certificate from one that somebody with
// control of our DNS requested from the same authority.
import { fileURLToPath } from "node:url";

export const DOMAIN = "puzed.com";
export const EXPECTED_NAMES = new Set(["puzed.com", "*.puzed.com", "i.puzed.com", "*.i.puzed.com"]);
const EXPECTED_ISSUER = /let's encrypt/i;
const DAY = 24 * 60 * 60 * 1000;

async function getJson(url, fetchImpl) {
  const response = await fetchImpl(url, { signal: AbortSignal.timeout(25_000) });
  if (!response.ok) throw new Error(`${new URL(url).host} answered ${response.status}`);
  return response.json();
}

async function fromCertSpotter(domain, fetchImpl) {
  const found = [];
  let after = "";
  for (let page = 0; page < 10; page += 1) {
    const query = new URLSearchParams({ domain, include_subdomains: "true" });
    query.append("expand", "dns_names");
    query.append("expand", "issuer");
    if (after) query.set("after", after);
    const batch = await getJson(`https://api.certspotter.com/v1/issuances?${query}`, fetchImpl);
    if (batch.length === 0) return found;
    for (const item of batch) {
      found.push({
        issuer: item.issuer.friendly_name ?? item.issuer.name,
        names: item.dns_names,
        notBefore: item.not_before,
      });
    }
    after = batch.at(-1).id;
  }
  throw new Error("api.certspotter.com returned more pages than expected");
}

async function fromCrtSh(domain, fetchImpl) {
  const items = await getJson(
    `https://crt.sh/?q=${encodeURIComponent(domain)}&output=json&exclude=expired`,
    fetchImpl,
  );
  return items.map((item) => ({
    issuer: item.issuer_name,
    names: item.name_value.split("\n"),
    // crt.sh gives UTC without saying so.
    notBefore: `${item.not_before}Z`,
  }));
}

export async function listCertificates(domain, fetchImpl = fetch) {
  const failures = [];
  for (const source of [fromCertSpotter, fromCrtSh]) {
    try {
      const found = await source(domain, fetchImpl);
      // We always hold a live certificate, so an empty list is a broken source.
      if (found.length > 0) return found;
      failures.push(`${source.name} listed nothing`);
    } catch (error) {
      failures.push(error.message);
    }
  }
  throw new Error(`no certificate log could be read: ${failures.join("; ")}`);
}

/** Problems with certificates issued in the last eight days. */
export function unexpectedCertificates(certificates, now = Date.now()) {
  const problems = new Set();
  for (const { issuer, names, notBefore } of certificates) {
    const issued = Date.parse(notBefore);
    if (Number.isNaN(issued)) throw new Error(`unreadable issue date ${notBefore}`);
    if (now - issued > 8 * DAY) continue;
    const strange = names.filter((name) => !EXPECTED_NAMES.has(name.toLowerCase()));
    if (strange.length > 0) problems.add(`${notBefore}: unexpected name ${strange.join(", ")} (${issuer})`);
    if (!EXPECTED_ISSUER.test(issuer)) problems.add(`${notBefore}: unexpected issuer ${issuer} for ${names.join(", ")}`);
  }
  return [...problems];
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const certificates = await listCertificates(DOMAIN);
  const problems = unexpectedCertificates(certificates);
  for (const problem of problems) console.error(`::error::${DOMAIN}: ${problem}`);
  if (problems.length > 0) process.exit(1);
  console.log(`${DOMAIN}: ${certificates.length} live certificates, none unexpected in the last eight days.`);
}
