import assert from "node:assert/strict";
import { test } from "node:test";
import {
  DEFAULT_PRODUCT_AFFIX_SETTINGS,
  formatProductCode,
  formatProductIdentity,
  formatProductName,
  normalizeProductAffixSettings,
  type ProductAffixSettings,
} from "./product-affix";

const prefix: ProductAffixSettings = { affix: "KP", mode: "prefix" };
const suffix: ProductAffixSettings = { affix: "KP", mode: "suffix" };

test("formats canonical product codes in prefix and suffix modes", () => {
  assert.equal(formatProductCode("AL-218", prefix), "KP-AL-218");
  assert.equal(formatProductCode("AL-218", suffix), "AL-218-KP");
  assert.equal(
    formatProductCode("AL-218", DEFAULT_PRODUCT_AFFIX_SETTINGS),
    "AL-218"
  );
});

test("normalizes and validates affix settings", () => {
  assert.deepEqual(
    normalizeProductAffixSettings({ affix: " kp ", mode: "prefix" }),
    prefix
  );
  assert.deepEqual(
    normalizeProductAffixSettings({ affix: "   ", mode: "suffix" }),
    { affix: "", mode: "suffix" }
  );
  assert.equal(normalizeProductAffixSettings(null), null);
  assert.equal(normalizeProductAffixSettings({ affix: "KP" }), null);
  assert.equal(
    normalizeProductAffixSettings({ affix: "K P", mode: "prefix" }),
    null
  );
  assert.equal(
    normalizeProductAffixSettings({ affix: "ABCDEFGHIJKLM", mode: "prefix" }),
    null
  );
});

test("prepends the formatted code to product names", () => {
  assert.equal(
    formatProductName("Promosyon Kalem", "AL-218", prefix),
    "KP-AL-218 Promosyon Kalem"
  );
  assert.equal(
    formatProductName("Promosyon Kalem", "AL-218", suffix),
    "AL-218-KP Promosyon Kalem"
  );
});

test("replaces a leading canonical code without duplicating it", () => {
  assert.equal(
    formatProductName("AL-218 Promosyon", "AL-218", prefix),
    "KP-AL-218 Promosyon"
  );
  assert.equal(
    formatProductName("al-218 Promosyon", "AL-218", prefix),
    "KP-AL-218 Promosyon"
  );
  assert.equal(
    formatProductName("AL-218", "AL-218", prefix),
    "KP-AL-218"
  );
});

test("keeps an existing formatted code at the start of a name", () => {
  assert.equal(
    formatProductName("KP-AL-218 Promosyon", "AL-218", prefix),
    "KP-AL-218 Promosyon"
  );
  assert.equal(
    formatProductName("AL-218-KP Promosyon", "AL-218", suffix),
    "AL-218-KP Promosyon"
  );
});

test("only matches standalone leading code tokens", () => {
  assert.equal(
    formatProductName("XAL-218 Promosyon", "AL-218", prefix),
    "KP-AL-218 XAL-218 Promosyon"
  );
  assert.equal(
    formatProductName("AL-2189 Promosyon", "AL-218", prefix),
    "KP-AL-218 AL-2189 Promosyon"
  );
  assert.equal(
    formatProductName("Promosyon AL-218", "AL-218", prefix),
    "KP-AL-218 Promosyon AL-218"
  );
});

test("leaves names unchanged when formatting is disabled or code is blank", () => {
  assert.equal(
    formatProductName("Promosyon Kalem", "AL-218", DEFAULT_PRODUCT_AFFIX_SETTINGS),
    "Promosyon Kalem"
  );
  assert.equal(formatProductName("Promosyon Kalem", "", prefix), "Promosyon Kalem");
  assert.equal(formatProductName("Promosyon Kalem", "   ", prefix), "Promosyon Kalem");
});

test("formats code and name together idempotently", () => {
  assert.deepEqual(
    formatProductIdentity("Promosyon Kalem", "AL-218", prefix),
    { code: "KP-AL-218", name: "KP-AL-218 Promosyon Kalem" }
  );
  assert.deepEqual(
    formatProductIdentity("KP-AL-218 Promosyon Kalem", "AL-218", prefix),
    { code: "KP-AL-218", name: "KP-AL-218 Promosyon Kalem" }
  );
});
