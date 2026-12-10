import assert from "node:assert/strict";
import test from "node:test";
import { toCsv } from "../lib/utils";

test("csv neutralizes spreadsheet formulas in user-entered strings", () => {
  const csv = toCsv(
    [{ note: "=HYPERLINK(\"https://evil.test\")", amount: -5000, text: "safe" }],
    [
      { key: "note", label: "Note" },
      { key: "amount", label: "Amount" },
      { key: "text", label: "Text" },
    ],
  );

  assert.match(csv, /"'=HYPERLINK\(""https:\/\/evil\.test""\)"/);
  assert.match(csv, /,-5000,/);
  assert.match(csv, /,safe$/);
});
