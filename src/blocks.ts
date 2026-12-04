import { lines, unlines } from "./text.ts";

// File contents here are handled as latin1 strings, one character per byte, so a
// user's AGENTS.md, CLAUDE.md or .gitignore comes back byte for byte whatever its encoding.

/** True when some line starts with the prefix. */
export function hasMarker(text: string, prefix: string): boolean {
  return lines(text).some((line) => line.startsWith(prefix));
}

/** Replaces each block from a start-marker line to an end-marker line with the block text. */
export function replaceBlock(text: string, block: string, start: string, end: string): string {
  const out: string[] = [];
  let skipping = false;
  for (const line of lines(text)) {
    if (skipping) {
      if (line.startsWith(end)) skipping = false;
      continue;
    }
    if (line.startsWith(start)) {
      out.push(...lines(block));
      skipping = true;
      continue;
    }
    out.push(line);
  }
  return unlines(out);
}

/** Adds the block at the end, after a blank line when the file already has content. */
export function appendBlock(text: string, block: string): string {
  let out = text;
  if (text.length > 0) {
    if (!text.endsWith("\n")) out += "\n";
    out += "\n";
  }
  return out + block;
}

/** Removes the block, and the one blank line before it. */
export function removeBlock(text: string, start: string, end: string): string {
  const out: string[] = [];
  let skipping = false;
  let held: string | undefined;
  for (const line of lines(text)) {
    if (skipping) {
      if (line.startsWith(end)) skipping = false;
      continue;
    }
    if (line.startsWith(start)) {
      skipping = true;
      held = undefined;
      continue;
    }
    if (held !== undefined) {
      out.push(held);
      held = undefined;
    }
    if (/^[ \t\n\r\f\v]*$/.test(line)) {
      held = line;
      continue;
    }
    out.push(line);
  }
  if (held !== undefined) out.push(held);
  return unlines(out);
}

/** True when the file has a line that imports AGENTS.md, as Claude Code's CLAUDE.md can. */
export function importsAgents(text: string): boolean {
  return lines(text).some((line) => /^@(\.\/)?AGENTS\.md[ \t\n\r\f\v]*$/.test(line));
}
