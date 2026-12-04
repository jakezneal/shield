import { lines, unlines } from "./text.ts";

/** The steps for the installed tools, one section each, with a blank line between sections. */
export function buildMechanics(parts: readonly string[]): string {
  let out = "";
  for (const part of parts) {
    if (out.length > 0) out += "\n";
    out += part;
  }
  return out;
}

/**
 * A command with the installed tools' steps written in place of its mechanics
 * block. With dropHint, the frontmatter's argument-hint is left out. Returns null
 * unless the command has exactly one complete mechanics block.
 */
export function stageSkill(text: string, mechanics: string, dropHint: boolean): string | null {
  const steps = lines(mechanics);
  const out: string[] = [];
  let inFrontmatter = false;
  let skipping = false;
  let blocks = 0;
  lines(text).forEach((line, i) => {
    if (i === 0 && line === "---") inFrontmatter = true;
    if (line === "<!-- mechanics -->") {
      skipping = true;
      blocks++;
      out.push(...steps);
      return;
    }
    if (skipping) {
      if (line === "<!-- /mechanics -->") skipping = false;
      return;
    }
    if (dropHint && inFrontmatter && line.startsWith("argument-hint: ")) return;
    if (inFrontmatter && i > 0 && line === "---") inFrontmatter = false;
    out.push(line);
  });
  if (blocks !== 1 || skipping) return null;
  return unlines(out);
}
