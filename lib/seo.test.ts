import assert from "node:assert/strict";
import { test } from "node:test";
import { formatProductMetaDescription } from "./seo";

test("prepends the site-specific product code to meta descriptions", () => {
  assert.equal(
    formatProductMetaDescription("Promosyon kalem.", "KP-AL-218"),
    "KP-AL-218 | Promosyon kalem."
  );
});

test("does not duplicate a standalone existing product code", () => {
  assert.equal(
    formatProductMetaDescription("KP-AL-218 | Promosyon kalem.", "KP-AL-218"),
    "KP-AL-218 | Promosyon kalem."
  );
  assert.equal(
    formatProductMetaDescription("Promosyon (al-218-kp) modeli.", "AL-218-KP"),
    "Promosyon (al-218-kp) modeli."
  );
});

test("only treats standalone product codes as present", () => {
  assert.equal(
    formatProductMetaDescription("XKP-AL-218 modeli.", "KP-AL-218"),
    "KP-AL-218 | XKP-AL-218 modeli."
  );
  assert.equal(
    formatProductMetaDescription("KP-AL-2189 modeli.", "KP-AL-218"),
    "KP-AL-218 | KP-AL-2189 modeli."
  );
});

test("handles blank description and code values", () => {
  assert.equal(formatProductMetaDescription("", "KP-AL-218"), "KP-AL-218");
  assert.equal(
    formatProductMetaDescription("Promosyon kalem.", "   "),
    "Promosyon kalem."
  );
});
