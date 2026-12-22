import assert from "node:assert/strict";
import { test } from "node:test";
import { isAllowedRedirectUri, isNativeRedirectUri } from "./redirectUris.ts";

test("loopback IP redirects match on any port", () => {
  const registered = ["http://127.0.0.1/account/callback", "http://[::1]:7000/callback?app=1"];
  for (const uri of [
    "http://127.0.0.1/account/callback",
    "http://127.0.0.1:1/account/callback",
    "http://127.0.0.1:65535/account/callback",
    "http://[::1]/callback?app=1",
    "http://[::1]:49152/callback?app=1",
  ]) {
    assert.equal(isAllowedRedirectUri(registered, uri), true, uri);
  }
});

test("loopback matching only relaxes the port", () => {
  const registered = ["http://127.0.0.1/account/callback"];
  for (const uri of [
    "https://127.0.0.1:5000/account/callback",
    "http://localhost:5000/account/callback",
    "http://[::1]:5000/account/callback",
    "http://127.0.0.2:5000/account/callback",
    "http://127.1:5000/account/callback",
    "http://127.0.0.1:5000/account/other",
    "http://127.0.0.1:5000/account/callback/",
    "http://127.0.0.1:5000/account/callback?next=1",
    "http://127.0.0.1:5000/account/callback#fragment",
    "http://127.0.0.1:5000/x/../account/callback",
    "http://127.0.0.1:0/account/callback",
    "http://127.0.0.1:65536/account/callback",
    "http://127.0.0.1:/account/callback",
    "http://127.0.0.1:5000@example.com/account/callback",
    "http://user@127.0.0.1:5000/account/callback",
    "http://127.0.0.1.example.com:5000/account/callback",
  ]) {
    assert.equal(isAllowedRedirectUri(registered, uri), false, uri);
  }
});

test("other redirects stay exact", () => {
  const registered = ["http://localhost:3000/callback", "https://app.example/callback", "app:/cb"];
  assert.equal(isAllowedRedirectUri(registered, "http://localhost:3000/callback"), true);
  assert.equal(isAllowedRedirectUri(registered, "http://localhost:3001/callback"), false);
  assert.equal(isAllowedRedirectUri(registered, "http://127.0.0.1:3000/callback"), false);
  assert.equal(isAllowedRedirectUri(registered, "https://app.example:8443/callback"), false);
  assert.equal(isAllowedRedirectUri(registered, "app:/cb"), true);
  assert.equal(isAllowedRedirectUri(registered, "app:/cb2"), false);
});

test("loopback and custom scheme redirects are native", () => {
  assert.equal(isNativeRedirectUri("http://127.0.0.1:5000/callback"), true);
  assert.equal(isNativeRedirectUri("http://[::1]:5000/callback"), true);
  assert.equal(isNativeRedirectUri("http://localhost:5000/callback"), true);
  assert.equal(isNativeRedirectUri("com.example.app:/callback"), true);
  assert.equal(isNativeRedirectUri("https://app.example/callback"), false);
});
