// Running the installer through install.sh, and the throwaway folders it installs into.
import { type SpawnSyncReturns, spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

export const ROOT = resolve(import.meta.dirname, "../../..");
/** The shell the installer is run with. */
export const SH = process.env.TEST_SHELL || "sh";
export const VERSION = readFileSync(join(ROOT, "VERSION"), "utf8").replace(/\n+$/, "");

export interface Run {
  status: number | null;
  stdout: string;
  stderr: string;
  /** Standard output followed by standard error. */
  out: string;
}

export interface Options {
  input?: string;
  env?: Record<string, string>;
}

/** Runs a command to completion. Standard input is empty unless given. */
export function run(command: string, args: string[], options: Options = {}): Run {
  const r: SpawnSyncReturns<string> = spawnSync(command, args, {
    encoding: "utf8",
    input: options.input ?? "",
    env: { ...process.env, ...options.env },
    maxBuffer: 64 * 1024 * 1024,
  });
  if (r.error) throw r.error;
  return { status: r.status, stdout: r.stdout, stderr: r.stderr, out: r.stdout + r.stderr };
}

/** Runs the installer found in a source folder. */
export function instFrom(src: string, ...args: string[]): Run {
  return run(SH, [join(src, "install.sh"), ...args]);
}

export function inst(...args: string[]): Run {
  return instFrom(ROOT, ...args);
}

/** The installer as at a terminal, answering its prompts from the input. */
export function instInteractive(input: string, ...args: string[]): Run {
  return run(SH, [join(ROOT, "install.sh"), ...args], { input, env: { SHIELD_INTERACTIVE: "1" } });
}

let folder: string | undefined;

/** This process's throwaway folder, removed when it exits. */
export function work(): string {
  if (folder === undefined) {
    const made = mkdtempSync(join(tmpdir(), "shield-test."));
    process.on("exit", () => rmSync(made, { recursive: true, force: true }));
    folder = made;
  }
  return folder;
}

export function project(name: string): string {
  const dir = join(work(), name);
  mkdirSync(dir, { recursive: true });
  return dir;
}

/** A copy of shield's content and installer, for tests that change the source. */
export function fakeSource(dir: string): string {
  mkdirSync(dir, { recursive: true });
  for (const d of [".agents", ".skills", ".memory", ".claude", ".codex", ".cursor", "templates", "src"]) {
    cpSync(join(ROOT, d), join(dir, d), { recursive: true, verbatimSymlinks: true });
  }
  for (const f of ["install.sh", "VERSION", "package.json", "catalogue.ts"]) cpSync(join(ROOT, f), join(dir, f));
  symlinkSync(join(ROOT, "node_modules"), join(dir, "node_modules"));
  return dir;
}
