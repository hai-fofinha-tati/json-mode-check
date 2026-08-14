#!/usr/bin/env node
import { readFileSync, writeFileSync } from "node:fs";
import { checkJson, repairNewlines } from "./checker.ts";
import type { CliOptions } from "./types.ts";

const USAGE = "usage: jmode <file.jsonl> [--fix-newlines]";
const LF = String.fromCharCode(10);
const CR = String.fromCharCode(13);

export function parseArgs(argv: string[]): CliOptions {
  let file = "";
  let fixNewlines = false;
  let help = false;
  for (const arg of argv) {
    if (arg === "--help" || arg === "-h") help = true;
    else if (arg === "--fix-newlines") fixNewlines = true;
    else if (arg.startsWith("-")) throw new Error("unknown option: " + arg);
    else if (file === "") file = arg;
    else throw new Error("expected one input file");
  }
  if (!help && file === "") throw new Error("missing input file");
  return { file, fixNewlines, help };
}

export function main(argv = process.argv.slice(2)): number {
  try {
    const options = parseArgs(argv);
    if (options.help) {
      console.log(USAGE);
      return 0;
    }
    let source = readFileSync(options.file, "utf8");
    if (options.fixNewlines) {
      const repaired = repairNewlines(source);
      if (repaired.changed) {
        writeFileSync(options.file, repaired.text);
        console.log("fixed " + repaired.count + " raw newline(s) in " + options.file);
        source = repaired.text;
      }
    }
    let checked = 0;
    const lines = source.split(LF);
    for (let index = 0; index < lines.length; index += 1) {
      let line = lines[index] ?? "";
      if (line.endsWith(CR)) line = line.slice(0, -1);
      if (line.trim() === "") continue;
      const result = checkJson(line);
      if (!result.ok) {
        const issue = result.issue;
        console.error(options.file + ":" + (index + 1) + ":" + issue.column + " byte " + issue.byte + ": " + issue.message);
        return 1;
      }
      checked += 1;
    }
    if (checked === 0) {
      console.error("no JSON records found");
      return 1;
    }
    console.log("ok " + checked + " record(s)");
    return 0;
  } catch (error) {
    const message = error instanceof Error ? error.message : "unexpected error";
    console.error(message);
    return 2;
  }
}

if (import.meta.url === "file://" + process.argv[1]) {
  process.exitCode = main();
}
