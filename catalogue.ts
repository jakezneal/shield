// shield's role catalogue: the single list of roles, in display order.
// Data only: src/schema.ts checks it when the installer loads it. Keep the layout,
// which tests edit line by line. After a change, run `pnpm catalogue`.
import type { CatalogueInput } from "./src/schema.ts";

export const catalogue = {
  groups: [
    { id: "engineering", name: "Engineering" },
    { id: "product", name: "Product" },
  ],
  roles: [
    {
      id: "architect",
      name: "Architect",
      group: "engineering",
      requires: [],
      job: "Investigates the codebase, asks blocking questions and writes the plan. Edits no code",
      cursorReadonly: true,
      models: {
        claude: { model: "opus", effort: "high" },
        codex: { model: "gpt-6.2-astra", effort: "high" },
        cursor: { model: "claude-opus-5-5[effort=high]" },
      },
    },
    {
      id: "designer",
      name: "Designer",
      group: "engineering",
      requires: ["architect"],
      job: "Writes a design brief for UI work, when the plan needs one. Edits no code",
      cursorReadonly: true,
      models: {
        claude: { model: "sonnet" },
        codex: { model: "gpt-6.2-sol", effort: "medium" },
        cursor: { model: "claude-sonnet-5-5" },
      },
    },
    {
      id: "developer",
      name: "Developer",
      group: "engineering",
      requires: [],
      job: "Implements the plan, test-first for behaviour changes. Edits code",
      cursorReadonly: false,
      models: {
        claude: { model: "sonnet" },
        codex: { model: "gpt-6.2-sol", effort: "medium" },
        cursor: { model: "claude-sonnet-5-5" },
      },
    },
    {
      id: "reviewer",
      name: "Reviewer",
      group: "engineering",
      requires: [],
      job: "Checks the change against the plan, then for quality. Edits no code",
      cursorReadonly: true,
      models: {
        claude: { model: "opus", effort: "high" },
        codex: { model: "gpt-6.2-astra", effort: "high" },
        cursor: { model: "claude-opus-5-5[effort=high]" },
      },
    },
    {
      id: "tester",
      name: "Tester",
      group: "engineering",
      requires: [],
      job: "Verifies the change with fresh test runs. Edits no code",
      cursorReadonly: false,
      models: {
        claude: { model: "sonnet" },
        codex: { model: "gpt-6.2-sol", effort: "medium" },
        cursor: { model: "claude-sonnet-5-5" },
      },
    },
    {
      id: "product-owner",
      name: "Product Owner",
      group: "product",
      requires: [],
      job: "Writes tickets, answers product questions and accepts finished work. Edits no code",
      cursorReadonly: true,
      models: {
        claude: { model: "sonnet" },
        codex: { model: "gpt-6.2-sol", effort: "medium" },
        cursor: { model: "claude-sonnet-5-5" },
      },
    },
    {
      id: "product-manager",
      name: "Product Manager",
      group: "product",
      requires: [],
      job: "Shapes larger ideas into a brief and ordered tickets, and proposes priorities. Edits no code",
      cursorReadonly: true,
      models: {
        claude: { model: "opus" },
        codex: { model: "gpt-6.2-astra", effort: "medium" },
        cursor: { model: "claude-opus-5-5" },
      },
    },
  ],
} satisfies CatalogueInput;
