import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { checkSite, shippedConfigCode } from "./verify-live-ui.mjs";

const origin = "https://auth.example.com";
const page = '<script type="module" src="/assets/app.js"></script><script src="/config.js"></script>';
const config = (issuer = origin, code = "start();") =>
  `(function(){ window.__APP_CONFIG__=${JSON.stringify({ issuer, title: 'a "}" b' })}; ${code} })();`;

let release;
before(async () => {
  release = await mkdtemp(join(tmpdir(), "live-ui-"));
  await mkdir(join(release, "user-ui/dist/assets"), { recursive: true });
  await mkdir(join(release, "api/src/http"), { recursive: true });
  await writeFile(join(release, "user-ui/dist/index.html"), page);
  await writeFile(join(release, "user-ui/dist/config.js"), "a placeholder the server never sends");
  await writeFile(join(release, "user-ui/dist/assets/app.js"), "run()");
  await writeFile(
    join(release, "api/src/http/createServer.ts"),
    "const js = `(function(){ window.__APP_CONFIG__=${JSON.stringify(payload)}; start(); })();`;",
  );
});
after(() => rm(release, { force: true, recursive: true }));

const check = (changes = {}) => {
  const served = { "/": page, "/assets/app.js": "run()", "/config.js": config(), ...changes };
  return checkSite({
    fetchImpl: async (url) =>
      served[url.pathname] === undefined
        ? new Response("", { status: 404 })
        : new Response(served[url.pathname]),
    origin,
    releases: [release],
  });
};

test("an unchanged site passes", async () => {
  const result = await check();
  assert.deepEqual(result.problems, []);
  assert.equal(result.files, 1);
});

test("a changed page, script, config or missing file is reported", async () => {
  const evil = "https://evil.example/";
  assert.match((await check({ "/": `${page}<script src="${evil}"></script>` })).problems[0], /no recent release/);
  assert.deepEqual((await check({ "/assets/app.js": "run();steal()" })).problems, ["assets/app.js differs"]);
  assert.match((await check({ "/assets/app.js": undefined })).problems[0], /answered 404/);
  assert.match((await check({ "/config.js": config(origin, "start(); steal();") })).problems[0], /does not ship/);
  assert.match((await check({ "/config.js": config(evil) })).problems[0], /names the issuer/);
});

test("the real server source has a config.js template the check can read", async () => {
  const source = await readFile(new URL("../packages/api/src/http/createServer.ts", import.meta.url), "utf8");
  assert.match(shippedConfigCode(source), /window\.__APP_CONFIG__=/);
});
