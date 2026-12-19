import assert from "node:assert/strict";
import { test } from "node:test";
import {
  descriptionToText,
  formatDataUpdateTimestamp,
  stripDataUpdateNote,
} from "./format";
import { cleanDescription } from "./xml";

const WITH_NOTE =
  "Lazer Baskı<br>Baskı Alanı : 20 x 10 mm<br><br>Son veri güncelleme: 09-10-2026 16:46:00";

test("strips the static data update note from product descriptions", () => {
  assert.equal(
    stripDataUpdateNote(WITH_NOTE),
    "Lazer Baskı<br>Baskı Alanı : 20 x 10 mm"
  );
  assert.equal(
    descriptionToText(WITH_NOTE),
    "Lazer Baskı\nBaskı Alanı : 20 x 10 mm"
  );
  assert.equal(
    cleanDescription(WITH_NOTE),
    "Lazer Baskı<br>Baskı Alanı : 20 x 10 mm"
  );
  assert.equal(
    descriptionToText("Açıklama\n\nSon veri güncelleme: 09.10.2026 16:46"),
    "Açıklama"
  );
});

test("formats the last data update time in Istanbul local time", () => {
  assert.equal(
    formatDataUpdateTimestamp("2026-12-19 10:15:30"),
    "19-12-2026 13:15:30"
  );
  assert.equal(formatDataUpdateTimestamp(null), null);
});
