// The inventory maps each check of the old shell suite, tests/test-install.sh, to its node:test
// test. It is a frozen record of the move (S1): npm test doesn't run it, and later changes to the
// tests don't need to keep it up to date.
//
//   node tests/e2e/inventory/check.ts --old <checkout from before the move>
//   node tests/e2e/inventory/check.ts --old <checkout> --write    first rewrites inventory.tsv
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { run } from "../helpers/run.ts";

const ROOT = resolve(import.meta.dirname, "../../..");
const TSV = join(import.meta.dirname, "inventory.tsv");
const COLUMNS = ["old_section", "old_check", "occurrence", "kind", "new_file", "new_test", "reason"] as const;
type Row = Record<(typeof COLUMNS)[number], string>;
interface OldCheck { section: string; check: string; occurrence: number; passed: boolean }
interface NewTest { file: string; path: string[]; result: "passed" | "failed" | "skipped" }

/** The one check the old suite leaves out, and the new one skips, without Python's tomllib. */
const NEEDS_TOMLLIB = "every Codex agent parses as TOML";

const oldKey = (section: string, check: string, occurrence: number | string) => JSON.stringify([section, check, String(occurrence)]);
const newKey = (file: string, test: string) => JSON.stringify([file, test]);
const title = (t: NewTest) => t.path.join(" > ");

function oldChecks(dir: string, failures: string[]): OldCheck[] {
  const r = run("sh", [join(resolve(dir), "tests/test-install.sh")]);
  if (r.status !== 0) failures.push(`the old suite exited ${r.status}`);
  const seen = new Map<string, number>();
  const out: OldCheck[] = [];
  let section = "";
  for (const line of r.stdout.split("\n")) {
    const heading = /^== (.*)$/.exec(line);
    if (heading) section = heading[1] as string;
    const result = /^(ok {4}|FAIL {2})(.*)$/.exec(line);
    if (!result) continue;
    const check = result[2] as string;
    const key = JSON.stringify([section, check]);
    const occurrence = (seen.get(key) ?? 0) + 1;
    seen.set(key, occurrence);
    out.push({ section, check, occurrence, passed: result[1] === "ok    " });
  }
  return out;
}

function newTests(failures: string[]): NewTest[] {
  const tmp = mkdtempSync(join(tmpdir(), "shield-inventory-"));
  try {
    const report = join(tmp, "names.jsonl");
    const reporter = pathToFileURL(join(import.meta.dirname, "names-reporter.ts")).href;
    process.chdir(ROOT);
    const r = run(process.execPath, ["--test", `--test-reporter=${reporter}`, `--test-reporter-destination=${report}`, "tests/e2e/**/*.test.ts"]);
    if (r.status !== 0) failures.push(`the new suite exited ${r.status}\n${r.out}`);
    const tests = readFileSync(report, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l) as NewTest);
    for (const t of tests) t.file = relative(ROOT, t.file);
    // files finish in any order; the sort is stable, so tests keep their order within a file
    return tests.sort((a, b) => (a.file < b.file ? -1 : a.file > b.file ? 1 : 0));
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

/** One moved row per old check, matched on section and title; repeats are taken in file order. */
function write(old: OldCheck[], tests: NewTest[]): void {
  const waiting = new Map<string, NewTest[]>();
  for (const t of tests) waiting.set(title(t), [...(waiting.get(title(t)) ?? []), t]);
  const rows = old.map((o) => {
    const found = waiting.get(`${o.section} > ${o.check}`)?.shift();
    return [o.section, o.check, o.occurrence, found ? "moved" : "dropped", found?.file ?? "", found ? title(found) : "", ""].join("\t");
  });
  writeFileSync(TSV, [COLUMNS.join("\t"), ...rows, ""].join("\n"));
}

function readRows(): Row[] {
  const [header, ...rest] = readFileSync(TSV, "utf8").split("\n").filter(Boolean);
  if (header !== COLUMNS.join("\t")) throw new Error("inventory.tsv has the wrong columns");
  return rest.map((line) => {
    const cells = line.split("\t");
    return Object.fromEntries(COLUMNS.map((c, i) => [c, cells[i] ?? ""])) as Row;
  });
}

function compare(old: OldCheck[], tests: NewTest[], rows: Row[], failures: string[]): void {
  const listed = new Map<string, number>();
  for (const r of rows) {
    const key = oldKey(r.old_section, r.old_check, r.occurrence);
    listed.set(key, (listed.get(key) ?? 0) + 1);
  }
  const ran = new Set(old.map((o) => oldKey(o.section, o.check, o.occurrence)));
  const skipped = new Set(tests.filter((t) => t.result === "skipped").map((t) => newKey(t.file, title(t))));
  for (const o of old) {
    const n = listed.get(oldKey(o.section, o.check, o.occurrence)) ?? 0;
    if (n !== 1) failures.push(`old check has ${n} rows: ${o.section} > ${o.check} (${o.occurrence})`);
    if (!o.passed) failures.push(`old check failed: ${o.section} > ${o.check}`);
  }
  const instances = new Map<string, number>();
  for (const t of tests) {
    instances.set(newKey(t.file, title(t)), (instances.get(newKey(t.file, title(t))) ?? 0) + 1);
    if (t.result === "failed") failures.push(`new test failed: ${t.file}: ${title(t)}`);
    const mayBeSkipped = t.path.at(-1) === NEEDS_TOMLLIB && !old.some((o) => o.check === NEEDS_TOMLLIB);
    if (t.result === "skipped" && !mayBeSkipped) failures.push(`new test skipped: ${t.file}: ${title(t)}`);
  }
  const moved = new Map<string, number>();
  const mapped = new Set<string>();
  for (const r of rows) {
    const what = `${r.old_section} > ${r.old_check} (${r.occurrence})`;
    const key = newKey(r.new_file, r.new_test);
    if (!ran.has(oldKey(r.old_section, r.old_check, r.occurrence))) {
      if (r.old_check === NEEDS_TOMLLIB && skipped.has(key)) console.log(`skipped on both sides, no tomllib: ${what}`);
      else failures.push(`row for a check the old suite didn't run: ${what}`);
    }
    if (!["moved", "merged", "dropped"].includes(r.kind)) failures.push(`unknown kind "${r.kind}": ${what}`);
    if (r.kind !== "moved" && r.reason === "") failures.push(`${r.kind} without a reason: ${what}`);
    if (r.kind === "dropped") continue;
    mapped.add(key);
    if (!instances.has(key)) failures.push(`no such test for ${what}: ${r.new_file}: ${r.new_test}`);
    if (r.kind !== "moved") continue;
    moved.set(key, (moved.get(key) ?? 0) + 1);
    if (r.new_test !== `${r.old_section} > ${r.old_check}`) failures.push(`moved check changed its title: ${what}: ${r.new_test}`);
  }
  for (const [key, n] of instances) {
    const m = moved.get(key) ?? 0;
    if (!mapped.has(key) || (m > 0 && m !== n)) failures.push(`unmapped new test (${n} tests, ${m} moved rows): ${key}`);
  }
}

const { values } = parseArgs({ options: { old: { type: "string" }, write: { type: "boolean" } } });
if (!values.old) {
  console.error("usage: node tests/e2e/inventory/check.ts --old <dir> [--write]");
  process.exit(2);
}
const failures: string[] = [];
const old = oldChecks(values.old, failures);
const tests = newTests(failures);
if (values.write) write(old, tests);
const rows = readRows();
compare(old, tests, rows, failures);
const kinds = ["moved", "merged", "dropped"].map((k) => `${rows.filter((r) => r.kind === k).length} ${k}`);
console.log(`${old.length} old checks, ${tests.length} new tests, ${rows.length} rows (${kinds.join(", ")}), ${failures.length} failures`);
for (const f of failures) console.log(`FAIL  ${f}`);
process.exitCode = failures.length === 0 ? 0 : 1;
