// shield's role catalogue: the single list of roles, in display order, and the
// model scenarios a plan can choose, lightest first (an escalation moves to a later one).
// Data only: src/schema.ts checks it when the installer loads it. Keep the layout,
// which tests edit line by line. After a change, run `pnpm catalogue`.
import type { CatalogueInput } from "./src/schema.ts";

export const catalogue = {
  groups: [
    { id: "engineering", name: "Engineering" },
    { id: "design", name: "Design" },
    { id: "product", name: "Product" },
    { id: "venture", name: "Venture" },
    { id: "career", name: "Career" },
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
      group: "design",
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
      id: "information-architect",
      name: "Information Architect",
      group: "design",
      requires: ["architect"],
      job: "Writes an information architecture brief (structure, navigation, labels, URLs) when the plan needs one. Edits no code",
      cursorReadonly: true,
      models: {
        claude: { model: "sonnet" },
        codex: { model: "gpt-6.2-sol", effort: "medium" },
        cursor: { model: "claude-sonnet-5-5" },
      },
    },
    {
      id: "ux-designer",
      name: "UX Designer",
      group: "design",
      requires: ["architect"],
      job: "Writes a UX brief (journeys, flows, forms, friction) when the plan needs one. Edits no code",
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
    {
      id: "market-researcher",
      name: "Market Researcher",
      group: "venture",
      requires: [],
      job: "Answers one question about a business idea from the web, with a source for every claim. Writes memos and tables in the idea folder",
      cursorReadonly: false,
      models: {
        claude: { model: "sonnet" },
        codex: { model: "gpt-6.2-sol", effort: "medium" },
        cursor: { model: "claude-sonnet-5-5" },
      },
    },
    {
      id: "evidence-reviewer",
      name: "Evidence Reviewer",
      group: "venture",
      requires: ["market-researcher"],
      job: "Re-reads the sources behind research memos and marks each claim supported, weak or unsupported. Edits nothing",
      cursorReadonly: true,
      models: {
        claude: { model: "opus", effort: "high" },
        codex: { model: "gpt-6.2-astra", effort: "high" },
        cursor: { model: "claude-opus-5-5[effort=high]" },
      },
    },
    {
      id: "venture-planner",
      name: "Venture Planner",
      group: "venture",
      requires: ["evidence-reviewer"],
      job: "Judges an idea against its brief from reviewed evidence, and writes the business plan. Edits nothing",
      cursorReadonly: true,
      models: {
        claude: { model: "opus" },
        codex: { model: "gpt-6.2-astra", effort: "medium" },
        cursor: { model: "claude-opus-5-5" },
      },
    },
    {
      id: "job-scout",
      name: "Job Scout",
      group: "career",
      requires: [],
      job: "Searches the job sources in the job profile and saves each new advert in the job folder. Judges nothing",
      cursorReadonly: false,
      models: {
        claude: { model: "sonnet" },
        codex: { model: "gpt-6.2-sol", effort: "medium" },
        cursor: { model: "claude-sonnet-5-5" },
      },
    },
    {
      id: "job-matcher",
      name: "Job Matcher",
      group: "career",
      requires: ["job-scout"],
      job: "Checks each new advert against the job profile and ranks the shortlist. Edits nothing",
      cursorReadonly: true,
      models: {
        claude: { model: "sonnet" },
        codex: { model: "gpt-6.2-sol", effort: "medium" },
        cursor: { model: "claude-sonnet-5-5" },
      },
    },
  ],
  scenarios: [
    {
      id: "copy",
      useWhen: "Only text, copy, configuration or documentation changes; no logic changes",
      level: "junior",
      models: {
        developer: {
          claude: { model: "haiku" },
          codex: { model: "gpt-6.2-sol", effort: "low" },
          cursor: { model: "claude-haiku-5-5" },
        },
      },
    },
    {
      id: "standard",
      useWhen: "A typical change inside one module or feature",
      level: "mid-level",
      models: {},
    },
    {
      id: "cross-cutting",
      useWhen: "The change crosses modules, services or shared interfaces",
      level: "senior",
      models: {
        developer: {
          claude: { model: "opus" },
          codex: { model: "gpt-6.2-astra", effort: "medium" },
          cursor: { model: "claude-opus-5-5" },
        },
      },
    },
    {
      id: "high-risk",
      useWhen: "The change touches authentication, authorisation, payments or billing, security, or data that could be lost",
      level: "senior",
      models: {
        developer: {
          claude: { model: "opus", effort: "high" },
          codex: { model: "gpt-6.2-astra", effort: "high" },
          cursor: { model: "claude-opus-5-5[effort=high]" },
        },
        reviewer: {
          claude: { model: "opus", effort: "max" },
        },
        tester: {
          claude: { model: "opus" },
          codex: { model: "gpt-6.2-astra", effort: "medium" },
          cursor: { model: "claude-opus-5-5" },
        },
      },
    },
  ],
} satisfies CatalogueInput;
