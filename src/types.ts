export type JsonIssue = {
  byte: number;
  line: number;
  column: number;
  message: string;
};

export type CheckResult =
  | { ok: true; value: unknown }
  | { ok: false; issue: JsonIssue };

export type RepairResult = {
  text: string;
  changed: boolean;
  count: number;
};

export type CliOptions = {
  file: string;
  fixNewlines: boolean;
  help: boolean;
};
