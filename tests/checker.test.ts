import test from "node:test";
import assert from "node:assert/strict";
import { checkJson, repairNewlines } from "../src/checker.ts";
import { parseArgs } from "../src/cli.ts";

const NL = String.fromCharCode(10);
const BS = String.fromCharCode(92);

test("accepts a nested record", () => {
  const result = checkJson('{"ok":true,"items":[1,2]}');
  assert.equal(result.ok, true);
});

test("reports the first bad byte", () => {
  const result = checkJson('{"a":1,}');
  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.equal(result.issue.byte, 7);
    assert.match(result.issue.message, /object key/);
  }
});

test("rejects raw newline inside string", () => {
  const result = checkJson('{"msg":"one' + NL + 'two"}');
  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.equal(result.issue.byte, 11);
    assert.match(result.issue.message, /control/);
  }
});

test("repairs raw newlines inside strings only", () => {
  const input = '{"msg":"one' + NL + 'two"}' + NL + '{"ok":true}' + NL;
  const fixed = repairNewlines(input);
  assert.equal(fixed.count, 1);
  assert.equal(fixed.text.includes('"one' + BS + 'ntwo"'), true);
  assert.equal(checkJson(fixed.text.split(NL)[0] ?? "").ok, true);
});

test("parses fix flag", () => {
  const options = parseArgs(["out.jsonl", "--fix-newlines"]);
  assert.equal(options.fixNewlines, true);
  assert.equal(options.file, "out.jsonl");
});

test("rejects missing file", () => {
  assert.throws(() => parseArgs([]), /missing input file/);
});

test("rejects unknown options", () => {
  assert.throws(() => parseArgs(["--nope"]), /unknown option/);
});
