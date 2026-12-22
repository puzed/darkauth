// Compares the login pages a DarkAuth site serves with the user UI inside our
// own release images. Whoever can change those pages can read users' keys, so
// this runs away from the servers that host them.
//
//   node scripts/verify-live-ui.mjs https://auth.example.com <release-dir>...
//
// Each release-dir is the `packages` folder of one release image. The site
// passes when every user UI file of one release is served byte for byte.
import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { basename, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

const UI = "user-ui/dist";
const SERVER = "api/src/http/createServer.ts";

const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");

export async function listFiles(directory) {
  const entries = await readdir(directory, { recursive: true, withFileTypes: true });
  return entries
    .filter((entry) => entry.isFile())
    .map((entry) => relative(directory, join(entry.parentPath, entry.name)).split(sep).join("/"))
    .sort();
}

/** The paths index.html loads script and styles from. */
export function referencedPaths(html) {
  return [...html.matchAll(/<(?:script|link)\b[^>]*?\b(?:src|href)="([^"]+)"/g)].map(([, path]) => path);
}

/**
 * /config.js is written per site, so it has no release copy to match. Its data
 * must be plain JSON and the code around it must be the code we ship.
 */
export function configCode(script) {
  const marker = "window.__APP_CONFIG__=";
  const start = script.indexOf(marker) + marker.length;
  if (start < marker.length) throw new Error("config.js does not set the app config");
  let depth = 0;
  let quoted = false;
  let end = -1;
  for (let i = start; i < script.length; i += 1) {
    const character = script[i];
    if (quoted) {
      if (character === "\\") i += 1;
      else if (character === '"') quoted = false;
    } else if (character === '"') quoted = true;
    else if (character === "{") depth += 1;
    else if (character === "}") {
      depth -= 1;
      if (depth === 0) {
        end = i + 1;
        break;
      }
    }
  }
  if (end < 0) throw new Error("config.js holds no complete JSON object");
  const config = JSON.parse(script.slice(start, end));
  return { code: `${script.slice(0, start)}${script.slice(end)}`.replace(/\s+/g, " ").trim(), config };
}

/** The config.js code one release ships, read from its own server source. */
export function shippedConfigCode(source) {
  const template = source.match(/const js = `([^`]*window\.__APP_CONFIG__=[^`]*)`;/)?.[1];
  if (!template) throw new Error("the release has no config.js template");
  return configCode(template.replace("${JSON.stringify(payload)}", "{}")).code;
}

export async function checkSite({ origin, releases, fetchImpl = fetch }) {
  const get = async (path) => {
    const response = await fetchImpl(new URL(path, origin), {
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(20_000),
    });
    if (!response.ok) throw new Error(`${path} answered ${response.status}`);
    return Buffer.from(await response.arrayBuffer());
  };

  const page = await get("/");
  // Releases that did not touch the login pages share them, so list them all.
  const matching = [];
  for (const directory of releases) {
    if (digest(await readFile(join(directory, UI, "index.html"))) === digest(page)) matching.push(directory);
  }
  if (matching.length === 0) return { problems: ["index.html matches no recent release"] };
  const release = matching.at(-1);

  // The server answers /config.js itself, over the copy in the UI folder.
  const files = (await listFiles(join(release, UI))).filter(
    (file) => file !== "index.html" && file !== "config.js",
  );
  const problems = [];
  for (const path of referencedPaths(page.toString("utf8"))) {
    const known = path === "/config.js" || files.includes(path.replace(/^\//, ""));
    if (!known) problems.push(`index.html loads ${path}, which is not in the release`);
  }
  const queue = [...files];
  await Promise.all(
    Array.from({ length: 6 }, async () => {
      for (let file = queue.shift(); file !== undefined; file = queue.shift()) {
        try {
          const live = await get(`/${file.split("/").map(encodeURIComponent).join("/")}`);
          if (digest(live) !== digest(await readFile(join(release, UI, file)))) problems.push(`${file} differs`);
        } catch (error) {
          problems.push(`${file} could not be checked: ${error.message}`);
        }
      }
    }),
  );
  try {
    const { code, config } = configCode((await get("/config.js")).toString("utf8"));
    if (config.issuer !== origin) problems.push(`config.js names the issuer ${config.issuer}`);
    const shipped = shippedConfigCode(await readFile(join(release, SERVER), "utf8"));
    if (code !== shipped) problems.push("config.js runs code the release does not ship");
  } catch (error) {
    problems.push(error.message);
  }
  return { files: files.length, matching: matching.map((directory) => basename(directory)), problems };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [site, ...releases] = process.argv.slice(2);
  const result = await checkSite({
    origin: new URL(site).origin,
    releases,
  });
  if (result.problems.length > 0) {
    for (const problem of result.problems) console.error(`::error::${site}: ${problem}`);
    process.exit(1);
  }
  console.log(
    `${site} serves the login pages of ${result.matching.join(", ")} unchanged (${result.files} files and config.js).`,
  );
}
