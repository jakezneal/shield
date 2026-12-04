import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { checkModel, modelCell, parseCatalogue, roleName } from "../../src/catalogue.ts";
import { Die } from "../../src/die.ts";

const ROLES_MD = `# Roles

| Role | Group | Requires | Job |
|---|---|---|---|
| Architect | delivery | - | Plans |
| Designer | Delivery | Architect | Designs |
| Product Owner | product | - | Writes tickets |
|   Product   Manager | product | product-owner, architect | Shapes work |
`;

describe("the role catalogue", () => {
  it("reads one role per table row, in order", () => {
    const c = parseCatalogue(ROLES_MD);
    assert.deepEqual(c.ids, ["architect", "designer", "product-owner", "product-manager"]);
    assert.deepEqual(c.groups, ["delivery", "product"]);
    assert.deepEqual(c.roles[1], { id: "designer", group: "delivery", requires: "architect", name: "Designer", job: "Designs" });
    assert.equal(c.roles[3]!.requires, "product-owner,architect");
    assert.equal(c.roles[3]!.name, "Product   Manager");
  });

  it("skips the header and the separator row", () => {
    assert.equal(parseCatalogue(ROLES_MD).roles.length, 4);
    assert.equal(parseCatalogue("|:--|---:|:-:|---|\n| A | b | - | job |\n").roles.length, 1);
  });

  it("ignores text that is not a table row, but reads indented rows", () => {
    const c = parseCatalogue("prose | with a pipe\n  | A | b | - | job |\n");
    assert.deepEqual(c.ids, ["a"]);
  });

  it("looks up a role's display name, using the first row for a repeated id", () => {
    const c = parseCatalogue("| A B | g | - | one |\n| a-b | g | - | two |\n");
    assert.equal(roleName(c, "a-b"), "A B");
    assert.equal(roleName(c, "missing"), "");
  });

  it("refuses a malformed row", () => {
    for (const row of [
      "| Oops | delivery | - |",
      "| Bad Id! | g | - | job |",
      "| A | Bad_Group | - | job |",
      "| A | g | - |  |",
      "| A | g | -x | job |",
      "| 9a | g | - | job |",
    ]) {
      assert.throws(() => parseCatalogue(`| A | g | - | job |\n${row}\n`), new Die(".agents/roles.md has a malformed row"), row);
    }
  });

  it("refuses a catalogue with no roles", () => {
    assert.throws(() => parseCatalogue("# Roles\n\n| Role | Group | Requires | Job |\n|---|---|---|---|\n"), new Die(".agents/roles.md lists no roles"));
    assert.throws(() => parseCatalogue(""), new Die(".agents/roles.md lists no roles"));
  });
});

const MODELS_MD = `| Role | Claude Code model | Claude Code effort | Codex model | Codex effort | Cursor model |
|---|---|---|---|---|---|
| Architect | \`opus\` | \`high\` | \`gpt-6.2-astra\` | \`high\` | \`claude-opus-5-5[effort=high]\` |
| Product Owner | \`sonnet\` | \`-\` | \`gpt-6.2-sol\` | \`medium\` | \`claude-sonnet-5-5\` |
| Short | \`x\` |
`;

describe("the models table", () => {
  it("reads a cell by role and column, without backticks or spaces", () => {
    assert.equal(modelCell(MODELS_MD, "architect", 3), "opus");
    assert.equal(modelCell(MODELS_MD, "architect", 7), "claude-opus-5-5[effort=high]");
    assert.equal(modelCell(MODELS_MD, "product-owner", 4), "-");
  });

  it("gives an empty string for a missing role or column", () => {
    assert.equal(modelCell(MODELS_MD, "tester", 3), "");
    assert.equal(modelCell(MODELS_MD, "short", 7), "");
  });

  it("accepts the characters a model name may hold", () => {
    assert.doesNotThrow(() => checkModel("architect", "Cursor model", "claude-opus-5-5[effort=high]"));
    assert.doesNotThrow(() => checkModel("architect", "Cursor model", "a.b_c:d=e/f-g"));
  });

  it("refuses an empty model name", () => {
    assert.throws(() => checkModel("developer", "Cursor model", ""), new Die(".agents/models.md has no Cursor model for developer"));
  });

  it("refuses characters that could break an agent file", () => {
    for (const bad of ['a"b', "a b", "a;b", "a\\b", "a$b", "a'b", "a`b", "a|b"]) {
      assert.throws(
        () => checkModel("developer", "Codex model", bad),
        new Die(`.agents/models.md: '${bad}' isn't a valid Codex model for developer`),
        bad,
      );
    }
  });
});
