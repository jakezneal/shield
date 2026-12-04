// Faulty project files: managed files that can't be read, and symlinks that point to nothing.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  appendFileSync,
  chmodSync,
  cpSync,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  readlinkSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { after, before, describe, it } from "node:test";
import type { Context } from "../../src/context.ts";
import { backup } from "../../src/files.ts";
import { sha256 } from "../../src/manifest.ts";

const ROOT = resolve(import.meta.dirname, "../..");
const AGENT = ".claude/agents/shield-tester.md";
const MANIFEST = ".agents/shield.manifest";
// Permissions don't stop root from reading a file.
const asRoot = process.getuid?.() === 0;

let work: string;
let newer: string;
let count = 0;

before(() => {
  work = mkdtempSync(join(tmpdir(), "shield-faults-"));
  // A later release of shield, with new text for the Tester's agent.
  newer = join(work, "newer");
  for (const name of [".agents", ".skills", ".memory", ".claude", ".codex", ".cursor", "templates", "src", "install.sh", "package.json"]) {
    cpSync(join(ROOT, name), join(newer, name), { recursive: true });
  }
  symlinkSync(join(ROOT, "node_modules"), join(newer, "node_modules"));
  writeFileSync(join(newer, "VERSION"), "99.0.0\n");
  appendFileSync(join(newer, AGENT), "\nA new line from a later release.\n");
});
after(() => rmSync(work, { recursive: true, force: true }));

function installer(source: string, ...args: string[]) {
  const r = spawnSync("sh", [join(source, "install.sh"), ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  return { status: r.status, stdout: r.stdout, stderr: r.stderr };
}

/** A new folder holding an empty project and a folder outside it. */
function empty() {
  const dir = join(work, `case-${++count}`);
  const project = join(dir, "project");
  const outside = join(dir, "outside");
  mkdirSync(project, { recursive: true });
  mkdirSync(outside);
  return { project, outside };
}

function installed(roles = "tester") {
  const t = empty();
  assert.equal(installer(ROOT, "--project", t.project, "--roles", roles, "--tools", "claude").status, 0);
  return t;
}

/** Every file and symlink below a folder, with its content hash or link target. */
function snapshot(dir: string): Record<string, string> {
  const out: Record<string, string> = {};
  const walk = (rel: string) => {
    for (const entry of readdirSync(join(dir, rel), { withFileTypes: true })) {
      const path = rel === "" ? entry.name : `${rel}/${entry.name}`;
      if (entry.isDirectory()) walk(path);
      else if (entry.isSymbolicLink()) out[path] = `-> ${readlinkSync(join(dir, path))}`;
      else out[path] = lstatSync(join(dir, path)).mode & 0o400 ? sha256(readFileSync(join(dir, path))) : "unreadable";
    }
  };
  walk("");
  return out;
}

function link(project: string, rel: string, to: string): void {
  mkdirSync(dirname(join(project, rel)), { recursive: true });
  rmSync(join(project, rel), { force: true });
  symlinkSync(to, join(project, rel));
}

const faults = [
  {
    name: "an unreadable file",
    skip: asRoot,
    reason: "permission denied",
    make: (path: string) => chmodSync(path, 0o000),
  },
  {
    name: "a folder",
    skip: false,
    reason: "it's a folder",
    make: (path: string) => {
      rmSync(path);
      mkdirSync(path);
    },
  },
];

for (const fault of faults) {
  describe(`${fault.name} at a managed path`, { skip: fault.skip }, () => {
    const warning = `warning: couldn't read ${AGENT} (${fault.reason}), so it is treated as edited\n`;

    it("is treated as edited by an update with nothing new for it, which finishes", () => {
      const t = installed();
      fault.make(join(t.project, AGENT));
      const manifest = readFileSync(join(t.project, MANIFEST), "utf8");
      const r = installer(ROOT, "--project", t.project, "--update");
      assert.equal(r.stderr, warning);
      assert.equal(r.status, 0);
      assert.ok(r.stdout.endsWith("\nAlready up to date.\n"));
      assert.equal(readFileSync(join(t.project, MANIFEST), "utf8"), manifest);
      assert.ok(!existsSync(join(t.project, `${AGENT}.shield-new`)));
    });

    it("gets the new version beside it, and the update completes", () => {
      const t = installed();
      fault.make(join(t.project, AGENT));
      const r = installer(newer, "--project", t.project, "--update");
      assert.equal(r.stderr, warning);
      assert.equal(r.status, 0);
      assert.ok(r.stdout.includes(`${AGENT} (you edited it; new version in ${AGENT}.shield-new)`));
      assert.match(readFileSync(join(t.project, `${AGENT}.shield-new`), "utf8"), /A new line from a later release\./);
      assert.match(readFileSync(join(t.project, MANIFEST), "utf8"), /^# shield 99\.0\.0\n/);
    });

    it("is kept when shield no longer ships it", () => {
      const t = installed("reviewer,tester");
      fault.make(join(t.project, AGENT));
      const r = installer(ROOT, "--project", t.project, "--update", "--roles", "reviewer");
      assert.ok(r.stderr.startsWith(warning), r.stderr);
      assert.equal(r.status, 0);
      assert.ok(r.stdout.includes(`${AGENT} (you edited it; no longer part of shield`));
      assert.ok(existsSync(join(t.project, AGENT)));
      assert.ok(!readFileSync(join(t.project, MANIFEST), "utf8").includes(AGENT));
    });

    it("is kept by an uninstall, which finishes", () => {
      const t = installed();
      fault.make(join(t.project, AGENT));
      const r = installer(ROOT, "--project", t.project, "--uninstall");
      assert.equal(r.stderr, warning);
      assert.equal(r.status, 0);
      assert.ok(r.stdout.includes(`${AGENT} (you edited it; delete it yourself, or rerun with --force)`));
      assert.ok(existsSync(join(t.project, AGENT)));
      assert.ok(!existsSync(join(t.project, MANIFEST)));
      assert.ok(!existsSync(join(t.project, ".claude/skills")));
    });
  });
}

describe("a symlink that points to nothing", () => {
  function refused(r: ReturnType<typeof installer>, paths: string[]) {
    assert.equal(r.status, 1, r.stdout);
    assert.equal(
      r.stderr,
      "shield won't write through symlinks that point to nothing:\n" +
        paths.map((p) => `  ${p}\n`).join("") +
        "error: nothing was changed. Remove or repair these links, then rerun.\n",
    );
  }

  for (const [label, rel] of [
    ["a managed path", AGENT],
    ["a seed path", ".memory/project.md"],
    ["the manifest", MANIFEST],
  ] as const) {
    for (const extra of [[], ["--force"], ["--dry-run"]]) {
      it(`at ${label} stops an install ${extra.join(" ")} before anything is written`, () => {
        const t = empty();
        link(t.project, rel, join(t.outside, "target"));
        const before = snapshot(t.project);
        refused(installer(ROOT, "--project", t.project, "--roles", "tester", ...extra), [rel]);
        assert.deepEqual(snapshot(t.project), before);
        assert.deepEqual(readdirSync(t.outside), []);
      });
    }
  }

  it("is listed with every other one, whether or not the target's folder exists", () => {
    const t = empty();
    link(t.project, AGENT, join(t.outside, "target"));
    link(t.project, ".skills/local.md", "no/such/folder");
    refused(installer(ROOT, "--project", t.project, "--roles", "tester"), [AGENT, ".skills/local.md"]);
  });

  for (const [label, rel] of [
    ["a managed path", AGENT],
    ["a seed path", ".memory/project.md"],
  ] as const) {
    for (const extra of [[], ["--force"]]) {
      it(`at ${label} stops an update ${extra.join(" ")} before anything is written`, () => {
        const t = installed();
        link(t.project, rel, join(t.outside, "target"));
        const before = snapshot(t.project);
        refused(installer(newer, "--project", t.project, "--update", ...extra), [rel]);
        assert.deepEqual(snapshot(t.project), before);
        assert.deepEqual(readdirSync(t.outside), []);
      });
    }
  }

  it("at a .shield-new path stops an update that would write it", () => {
    const t = installed();
    appendFileSync(join(t.project, AGENT), "My edit.\n");
    link(t.project, `${AGENT}.shield-new`, join(t.outside, "target"));
    const before = snapshot(t.project);
    refused(installer(newer, "--project", t.project, "--update"), [`${AGENT}.shield-new`]);
    assert.deepEqual(snapshot(t.project), before);
    assert.deepEqual(readdirSync(t.outside), []);
  });

  it("at a .shield-new path is ignored by an update that wouldn't write it", () => {
    const t = installed();
    appendFileSync(join(t.project, AGENT), "My edit.\n");
    link(t.project, `${AGENT}.shield-new`, join(t.outside, "target"));
    for (const [source, extra] of [
      [ROOT, []],
      [newer, ["--force"]],
    ] as const) {
      const r = installer(source, "--project", t.project, "--update", ...extra);
      assert.equal(r.status, 0, r.stderr);
    }
    assert.deepEqual(readdirSync(t.outside), []);
  });

  it("at a managed path is left alone by an uninstall", () => {
    const t = installed();
    link(t.project, AGENT, join(t.outside, "target"));
    const r = installer(ROOT, "--project", t.project, "--uninstall");
    assert.equal(r.status, 0, r.stderr);
    assert.deepEqual(snapshot(t.project)[AGENT], `-> ${join(t.outside, "target")}`);
    assert.deepEqual(readdirSync(t.outside), []);
  });

  it("at AGENTS.md, CLAUDE.md or .gitignore is skipped", () => {
    const t = empty();
    for (const rel of ["AGENTS.md", "CLAUDE.md", ".gitignore"]) link(t.project, rel, join(t.outside, rel));
    const r = installer(ROOT, "--project", t.project, "--roles", "tester");
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.stdout.match(/it's a symlink/g)?.length, 3);
    assert.deepEqual(readdirSync(t.outside), []);
  });

  it("in place of a folder is never written through", () => {
    const t = empty();
    link(t.project, ".claude", join(t.outside, "missing"));
    const r = installer(ROOT, "--project", t.project, "--roles", "tester");
    assert.equal(r.status, 1);
    assert.ok(r.stderr.includes(".claude"), r.stderr);
    assert.deepEqual(readdirSync(t.outside), []);
  });

  it("at a backup's path is refused", () => {
    const t = empty();
    writeFileSync(join(t.project, "file"), "mine\n");
    link(t.project, ".shield/backups/stamp/file", join(t.outside, "target"));
    const ctx = { target: t.project, stamp: "stamp", dryRun: false } as Context;
    assert.throws(() => backup(ctx, "file"), /\.shield\/backups\/stamp\/file is a symlink that points to nothing/);
    assert.deepEqual(readdirSync(t.outside), []);
  });
});

describe("a symlink to an existing file", () => {
  it("is still written through by a forced install and by an update", () => {
    const t = empty();
    const target = join(t.outside, "agent.md");
    writeFileSync(target, "mine\n");
    link(t.project, AGENT, target);
    const r = installer(ROOT, "--project", t.project, "--roles", "tester", "--force");
    assert.equal(r.status, 0, r.stderr);
    assert.equal(readFileSync(target, "utf8"), readFileSync(join(t.project, AGENT), "utf8"));
    assert.notEqual(readFileSync(target, "utf8"), "mine\n");
    assert.equal(installer(newer, "--project", t.project, "--update").status, 0);
    assert.match(readFileSync(target, "utf8"), /A new line from a later release\./);
    assert.ok(lstatSync(join(t.project, AGENT)).isSymbolicLink());
  });
});

describe("a project file shield reads but doesn't manage, when unreadable", { skip: asRoot }, () => {
  const TOOLS = ".skills/tools.md";
  const WORKFLOW = ".memory/workflow.md";
  const DEVELOPER = ".claude/agents/shield-developer.md";

  function withExtraTool() {
    const t = installed("architect,developer");
    const path = join(t.project, TOOLS);
    writeFileSync(path, readFileSync(path, "utf8").replace(/^\| Developer \|.*$/m, "| Developer | mcp__docs__* |"));
    assert.equal(installer(ROOT, "--project", t.project, "--update").status, 0);
    assert.match(readFileSync(join(t.project, DEVELOPER), "utf8"), /mcp__docs__\*/);
    return t;
  }

  for (const extra of [[], ["--dry-run"], ["--force"]]) {
    it(`stops an update ${extra.join(" ")} at tools.md, without rewriting the agents`, () => {
      const t = withExtraTool();
      chmodSync(join(t.project, TOOLS), 0o000);
      const before = snapshot(t.project);
      const r = installer(newer, "--project", t.project, "--update", ...extra);
      assert.equal(r.stderr, `error: couldn't read ${TOOLS} (permission denied). Fix it and rerun.\n`);
      assert.equal(r.status, 2);
      assert.deepEqual(snapshot(t.project), before);
    });
  }

  it("stops an install at tools.md before anything is written", () => {
    const t = empty();
    mkdirSync(join(t.project, ".skills"));
    writeFileSync(join(t.project, TOOLS), "mine\n", { mode: 0o000 });
    const before = snapshot(t.project);
    const r = installer(ROOT, "--project", t.project, "--roles", "tester");
    assert.equal(r.status, 2);
    assert.ok(r.stderr.includes(TOOLS), r.stderr);
    assert.deepEqual(snapshot(t.project), before);
  });

  it("doesn't matter for tools.md without Claude Code", () => {
    const t = empty();
    assert.equal(installer(ROOT, "--project", t.project, "--roles", "tester", "--tools", "codex").status, 0);
    chmodSync(join(t.project, TOOLS), 0o000);
    const r = installer(newer, "--project", t.project, "--update");
    assert.equal(r.status, 0, r.stderr);
  });

  it("stops an update at workflow.md when a role is missing, before the manifest is written", () => {
    const t = installed("reviewer,tester");
    chmodSync(join(t.project, WORKFLOW), 0o000);
    const manifest = readFileSync(join(t.project, MANIFEST), "utf8");
    const r = installer(newer, "--project", t.project, "--update", "--roles", "tester");
    assert.equal(r.stderr, `error: couldn't read ${WORKFLOW} (permission denied). Fix it and rerun.\n`);
    assert.equal(r.status, 2);
    assert.ok(r.stdout.includes("remove the rows for Reviewer"), r.stdout);
    assert.equal(readFileSync(join(t.project, MANIFEST), "utf8"), manifest);
  });

  it("doesn't matter for workflow.md when every role is installed", () => {
    const t = installed("all");
    chmodSync(join(t.project, WORKFLOW), 0o000);
    const r = installer(ROOT, "--project", t.project, "--update");
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.stderr, "");
  });

  for (const rel of ["CLAUDE.md", "AGENTS.md", ".gitignore"]) {
    it(`leaves ${rel} alone in an uninstall, which finishes`, () => {
      const t = installed();
      const text = readFileSync(join(t.project, rel), "utf8");
      chmodSync(join(t.project, rel), 0o000);
      const r = installer(ROOT, "--project", t.project, "--uninstall");
      assert.equal(r.stderr, `warning: couldn't read ${rel} (permission denied), so it was left alone\n`);
      assert.equal(r.status, 0);
      assert.ok(!existsSync(join(t.project, MANIFEST)));
      chmodSync(join(t.project, rel), 0o644);
      assert.equal(readFileSync(join(t.project, rel), "utf8"), text);
    });
  }

  it("leaves CLAUDE.md alone in an update that drops Claude Code, which finishes", () => {
    const t = installed();
    chmodSync(join(t.project, "CLAUDE.md"), 0o000);
    const r = installer(ROOT, "--project", t.project, "--update", "--tools", "codex");
    assert.equal(r.status, 0, r.stderr);
    assert.ok(r.stderr.includes("couldn't read CLAUDE.md"), r.stderr);
    assert.match(readFileSync(join(t.project, MANIFEST), "utf8"), /^# tools: codex$/m);
  });
});
