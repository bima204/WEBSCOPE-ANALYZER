import assert from "node:assert/strict";
import test from "node:test";
import { isBlockedIpAddress, normalizeInputUrl, validatePublicTargetUrl } from "../url-validator";

test("normalizeInputUrl adds https protocol when missing", () => {
  const parsed = normalizeInputUrl("example.com/blog");
  assert.equal(parsed.href, "https://example.com/blog");
});

test("isBlockedIpAddress blocks private and loopback ranges", () => {
  assert.equal(isBlockedIpAddress("127.0.0.1"), true);
  assert.equal(isBlockedIpAddress("10.0.0.5"), true);
  assert.equal(isBlockedIpAddress("192.168.1.1"), true);
  assert.equal(isBlockedIpAddress("172.16.5.10"), true);
  assert.equal(isBlockedIpAddress("169.254.169.254"), true);
  assert.equal(isBlockedIpAddress("::1"), true);
  assert.equal(isBlockedIpAddress("8.8.8.8"), false);
  assert.equal(isBlockedIpAddress("1.1.1.1"), false);
});

test("validatePublicTargetUrl rejects localhost and private IP literals", async () => {
  await assert.rejects(() => validatePublicTargetUrl("http://localhost:3000"));
  await assert.rejects(() => validatePublicTargetUrl("http://127.0.0.1:8080"));
  await assert.rejects(() => validatePublicTargetUrl("http://192.168.1.10"));
});
