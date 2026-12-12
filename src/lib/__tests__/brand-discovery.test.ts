import assert from "node:assert/strict";
import test from "node:test";
import {
  buildCandidateDomainsForBranch,
  buildRegencyAliases,
  getRegencyPresetsForProvince,
  INDONESIA_REGIONS_TREE,
  parseCustomBranchList,
  sanitizeBrandSlug,
} from "../region-presets";

test("sanitizeBrandSlug strips spaces and special characters", () => {
  assert.equal(sanitizeBrandSlug("Lazismu Pusat!"), "lazismupusat");
  assert.equal(sanitizeBrandSlug("  Lazismu  "), "lazismu");
});

test("buildCandidateDomainsForBranch generates regional domain and subdomain patterns", () => {
  const candidates = buildCandidateDomainsForBranch("lazismu", ["jateng"], "lazismu.org", [
    "lazismujateng.org",
  ]);
  assert.ok(candidates.includes("lazismujateng.org"));
  assert.ok(candidates.includes("lazismu-jateng.or.id"));
  assert.ok(candidates.includes("lazismujateng.id"));
  assert.ok(candidates.includes("jateng.lazismu.org"));
  assert.ok(candidates.includes("jateng.lazismujateng.org"));
});

test("INDONESIA_REGIONS_TREE contains 34 provinces and regencies for DI Yogyakarta & Jawa Tengah", () => {
  assert.equal(INDONESIA_REGIONS_TREE.length, 34);
  const diyRegs = getRegencyPresetsForProvince("34");
  assert.equal(diyRegs.length, 5);
  assert.ok(diyRegs.some((r) => r.name.includes("Sleman")));
  const jatengRegs = getRegencyPresetsForProvince("33");
  assert.equal(jatengRegs.length, 35);
});

test("buildRegencyAliases handles Kabupaten/Kota prefixes and shortcuts", () => {
  const soloAliases = buildRegencyAliases("Kota Surakarta");
  assert.ok(soloAliases.includes("surakarta"));
  assert.ok(soloAliases.includes("solo"));
  const slemanAliases = buildRegencyAliases("Kabupaten Sleman");
  assert.ok(slemanAliases.includes("sleman"));
  assert.ok(slemanAliases.includes("kabsleman"));
});

test("parseCustomBranchList strips optional brand prefix and parses lines", () => {
  const branches = parseCustomBranchList("Lazismu Sleman\nLazismu Bantul, Solo", "lazismu");
  assert.equal(branches.length, 3);
  assert.deepEqual(branches[0].aliases, ["sleman"]);
  assert.deepEqual(branches[1].aliases, ["bantul"]);
  assert.deepEqual(branches[2].aliases, ["solo"]);
});
