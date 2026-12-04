// A node:test reporter that writes one JSON line per test: its file, its full name path and result.
interface Event {
  type: string;
  data: { name?: string; nesting?: number; file?: string; entryFile?: string; skip?: unknown; details?: { type?: string } };
}

export default async function* names(source: AsyncIterable<Event>): AsyncGenerator<string> {
  const stacks = new Map<string, string[]>();
  for await (const { type, data } of source) {
    // a test registered by a helper has the helper as its file; the entry file is the test file
    const file = data.entryFile ?? data.file ?? "";
    const nesting = data.nesting ?? 0;
    if (type === "test:start") {
      const stack = stacks.get(file) ?? [];
      stack.length = nesting;
      stack[nesting] = data.name ?? "";
      stacks.set(file, stack);
    } else if ((type === "test:pass" || type === "test:fail") && data.details?.type !== "suite") {
      const path = [...(stacks.get(file) ?? []).slice(0, nesting), data.name ?? ""];
      const skipped = data.skip !== undefined && data.skip !== false;
      const result = type === "test:fail" ? "failed" : skipped ? "skipped" : "passed";
      yield `${JSON.stringify({ file, path, result })}\n`;
    }
  }
}
