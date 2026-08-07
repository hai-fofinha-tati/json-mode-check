import type { CheckResult, JsonIssue, RepairResult } from "./types.ts";

const WS = new Set([32, 9, 10, 13].map((code) => String.fromCharCode(code)));

class Scanner {
  text: string;
  pos = 0;
  line = 1;
  col = 1;

  constructor(text: string) {
    this.text = text;
  }

  check(): CheckResult {
    try {
      this.ws();
      const value = this.value();
      this.ws();
      if (this.pos !== this.text.length) this.fail("trailing content");
      return { ok: true, value };
    } catch (error) {
      const message = error instanceof Error ? error.message : "invalid JSON";
      return { ok: false, issue: this.issue(message) };
    }
  }

  issue(message: string): JsonIssue {
    return {
      byte: Buffer.byteLength(this.text.slice(0, this.pos), "utf8"),
      line: this.line,
      column: this.col,
      message,
    };
  }

  fail(message: string): never {
    throw new Error(message);
  }

  peek(offset = 0): string {
    return this.text[this.pos + offset] ?? "";
  }

  take(): string {
    const ch = this.peek();
    this.pos += 1;
    if (ch === String.fromCharCode(10)) {
      this.line += 1;
      this.col = 1;
    } else {
      this.col += 1;
    }
    return ch;
  }

  ws(): void {
    while (WS.has(this.peek())) this.take();
  }

  value(): unknown {
    const ch = this.peek();
    if (ch === "{") return this.object();
    if (ch === "[") return this.array();
    if (ch === "\"") return this.string();
    if (ch === "-" || (ch >= "0" && ch <= "9")) return this.number();
    if (ch === "t") return this.literal("true", true);
    if (ch === "f") return this.literal("false", false);
    if (ch === "n") return this.literal("null", null);
    this.fail(ch === "" ? "unexpected end of input" : "expected JSON value");
  }

  object(): Record<string, unknown> {
    this.take();
    const out: Record<string, unknown> = {};
    this.ws();
    if (this.peek() === "}") {
      this.take();
      return out;
    }
    while (true) {
      this.ws();
      if (this.peek() !== "\"") this.fail("expected object key");
      const key = this.string();
      this.ws();
      if (this.peek() !== ":") this.fail("expected colon");
      this.take();
      this.ws();
      out[key] = this.value();
      this.ws();
      if (this.peek() === "}") {
        this.take();
        return out;
      }
      if (this.peek() !== ",") this.fail("expected comma or closing brace");
      this.take();
    }
  }

  array(): unknown[] {
    this.take();
    const out: unknown[] = [];
    this.ws();
    if (this.peek() === "]") {
      this.take();
      return out;
    }
    while (true) {
      this.ws();
      out.push(this.value());
      this.ws();
      if (this.peek() === "]") {
        this.take();
        return out;
      }
      if (this.peek() !== ",") this.fail("expected comma or closing bracket");
      this.take();
    }
  }

  string(): string {
    this.take();
    let out = "";
    while (true) {
      const ch = this.peek();
      if (ch === "") this.fail("unterminated string");
      if (ch === "\"") {
        this.take();
        return out;
      }
      if (ch.charCodeAt(0) === 92) {
        this.take();
        out += this.escape();
        continue;
      }
      if (ch.charCodeAt(0) < 32) this.fail("raw control character in string");
      out += this.take();
    }
  }

  escape(): string {
    const ch = this.take();
    if (ch === "\"") return "\"";
    if (ch === "/") return "/";
    if (ch.charCodeAt(0) === 92) return ch;
    if (ch === "b") return String.fromCharCode(8);
    if (ch === "f") return String.fromCharCode(12);
    if (ch === "n") return String.fromCharCode(10);
    if (ch === "r") return String.fromCharCode(13);
    if (ch === "t") return String.fromCharCode(9);
    if (ch !== "u") this.fail("bad escape " + ch);
    let hex = "";
    for (let i = 0; i < 4; i += 1) {
      const next = this.take();
      if (!/[0-9a-fA-F]/.test(next)) this.fail("bad unicode escape");
      hex += next;
    }
    return String.fromCharCode(Number.parseInt(hex, 16));
  }

  number(): number {
    const start = this.pos;
    if (this.peek() === "-") this.take();
    if (this.peek() === "0") {
      this.take();
    } else if (this.peek() >= "1" && this.peek() <= "9") {
      while (this.peek() >= "0" && this.peek() <= "9") this.take();
    } else {
      this.fail("invalid number");
    }
    if (this.peek() === ".") {
      this.take();
      if (!(this.peek() >= "0" && this.peek() <= "9")) this.fail("expected decimal digit");
      while (this.peek() >= "0" && this.peek() <= "9") this.take();
    }
    if (this.peek() === "e" || this.peek() === "E") {
      this.take();
      if (this.peek() === "+" || this.peek() === "-") this.take();
      if (!(this.peek() >= "0" && this.peek() <= "9")) this.fail("expected exponent digit");
      while (this.peek() >= "0" && this.peek() <= "9") this.take();
    }
    const value = Number(this.text.slice(start, this.pos));
    if (!Number.isFinite(value)) this.fail("number is not finite");
    return value;
  }

  literal(word: string, value: unknown): unknown {
    for (const expected of word) {
      if (this.peek() !== expected) this.fail("expected " + word);
      this.take();
    }
    return value;
  }
}

export function checkJson(text: string): CheckResult {
  return new Scanner(text).check();
}

export function repairNewlines(text: string): RepairResult {
  let out = "";
  let inString = false;
  let escaped = false;
  let count = 0;
  for (const ch of text) {
    if (inString) {
      if (escaped) {
        out += ch;
        escaped = false;
        continue;
      }
      if (ch.charCodeAt(0) === 92) {
        out += ch;
        escaped = true;
        continue;
      }
      if (ch === "\"") {
        inString = false;
        out += ch;
        continue;
      }
      if (ch === String.fromCharCode(10)) {
        out += String.fromCharCode(92) + "n";
        count += 1;
        continue;
      }
      if (ch === String.fromCharCode(13)) {
        out += String.fromCharCode(92) + "r";
        count += 1;
        continue;
      }
      out += ch;
      continue;
    }
    if (ch === "\"") inString = true;
    out += ch;
  }
  return { text: out, changed: count > 0, count };
}
