# json-mode-check

I built this to check JSONL rows from model output before feeding them into a parser. It reads one record per line, validates strict JSON, and points at the first byte that breaks the rules.

## What it checks
- Each non-empty line must be one complete JSON value.
- Strings cannot contain raw control characters, including unescaped newlines.
- Numbers follow the JSON grammar: no leading zeroes, no `.5`, no `1.`.
- Trailing content after a value is reported as an error.
- The error line shows the record line, column, and byte offset inside that record.

## Quick start
```
node --experimental-strip-types src/cli.ts out.jsonl
```

Example bad row:
```
{"id":1,"text":"line one
line two"}
```
The checker reports the raw newline as the first offending byte.

To repair raw newlines inside quoted strings and rewrite the file:
```
node --experimental-strip-types src/cli.ts out.jsonl --fix-newlines
```
The repair only touches literal CR/LF characters inside strings. It does not try to fix missing quotes or trailing commas.

## Exit codes
- `0`: every record parsed.
- `1`: a record failed validation or the file had no records.
- `2`: bad arguments or a file read/write error.

## Tests
```
npm test
```
Tests cover nested values, raw newlines, byte offsets, repair behavior, and CLI argument parsing.

## Notes
This is a small learning project, so the scanner is hand-written instead of using a JSON library. If you need schema validation, run a separate schema check after this one passes.
