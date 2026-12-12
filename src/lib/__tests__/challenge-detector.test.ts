import assert from "node:assert/strict";
import test from "node:test";
import { detectSecurityChallenge } from "../challenge-detector";

test("detectSecurityChallenge detects Cloudflare Performing security verification gate", () => {
  const result = detectSecurityChallenge({
    title: "stb.ac.id",
    html: `<html><body><h1>stb.ac.id</h1><p>Performing security verification</p><script src="/cdn-cgi/challenge-platform/h/g/orchestrate/chl_page/v1"></script><footer>Ray ID: a68cb8ab7a2ea8f7</footer></body></html>`,
    bodyText:
      "stb.ac.id\nPerforming security verification\nThis website uses a security service to protect against malicious bots.\nRay ID: a68cb8ab7a2ea8f7\nPerformance and Security by Cloudflare",
    headers: {
      "cf-ray": "a68cb8ab7a2ea8f7-CGK",
      server: "cloudflare",
    },
    httpStatus: 403,
  });

  assert.ok(result);
  assert.equal(result.provider, "Cloudflare");
  assert.equal(result.rayId, "a68cb8ab7a2ea8f7");
});

test("detectSecurityChallenge returns null for normal websites behind Cloudflare CDN", () => {
  const result = detectSecurityChallenge({
    title: "Beranda - Kampus STB",
    html: `<html><body><header><nav><a href="/tentang">Tentang</a></nav></header><main><h1>Selamat Datang</h1><p>Informasi pendaftaran mahasiswa baru dan program studi unggulan kami.</p></main></body></html>`,
    bodyText:
      "Beranda - Kampus STB Selamat Datang Informasi pendaftaran mahasiswa baru dan program studi unggulan kami.",
    headers: {
      "cf-ray": "1234567890abcdef-CGK",
      server: "cloudflare",
    },
    httpStatus: 200,
  });

  assert.equal(result, null);
});
