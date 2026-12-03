#!/bin/sh
# Tests for install.sh and the structure of shield's files.
#
#   sh tests/test-install.sh
#   TEST_SHELL=dash sh tests/test-install.sh    # run the installer under dash
#
# Every test project is created in a throwaway temporary folder.

set -u

ROOT=$(CDPATH='' cd -- "$(dirname -- "$0")/.." && pwd)
SH=${TEST_SHELL:-sh}
WORK=$(mktemp -d "${TMPDIR:-/tmp}/shield-test.XXXXXX")
trap 'rm -rf "$WORK"' EXIT
PASSED=0
FAILED=0
VERSION=$(cat "$ROOT/VERSION")

ok() { PASSED=$((PASSED + 1)); printf 'ok    %s\n' "$1"; }
bad() { FAILED=$((FAILED + 1)); printf 'FAIL  %s\n' "$1"; }
check() { # <description> <command...>
  desc=$1
  shift
  if "$@" >/dev/null 2>&1; then ok "$desc"; else bad "$desc"; fi
}
not() { ! "$@"; }
section() { printf '\n== %s\n' "$1"; }

inst() { "$SH" "$ROOT/install.sh" "$@"; }
project() { mkdir -p "$WORK/$1" && printf '%s' "$WORK/$1"; }
snapshot() { # checksums of every file in a folder, for before/after comparisons
  (cd "$1" && find . -type f | LC_ALL=C sort | while IFS= read -r f; do cksum "$f"; done)
}
starts_with() { # <file> <expected prefix file>
  head -c "$(wc -c < "$2" | tr -d ' ')" "$1" | cmp -s - "$2"
}
same_snapshot() { [ "$1" = "$(snapshot "$2")" ]; }
manifest_matches() { # every file in the manifest exists and matches its checksum
  grep -v '^#' "$1/.agents/shield.manifest" | while read -r h f; do
    [ -f "$1/$f" ] || exit 1
    if command -v sha256sum >/dev/null 2>&1; then a=$(sha256sum "$1/$f" | cut -d ' ' -f 1)
    else a=$(shasum -a 256 "$1/$f" | cut -d ' ' -f 1); fi
    [ "$a" = "$h" ] || exit 1
  done
}

role_ids() { # <catalogue file>: role ids in catalogue order
  awk -F '|' '/^[ \t]*\|/ { n = $2; gsub(/^ +| +$/, "", n); n = tolower(n); if (n == "role" || n ~ /^-+$/) next; gsub(/ +/, "-", n); print n }' "$1"
}
role_name() { # <id>: display name from the catalogue
  awk -F '|' -v r="$1" '/^[ \t]*\|/ { n = $2; gsub(/^ +| +$/, "", n); i = tolower(n); gsub(/ +/, "-", i); if (i == r) { print n; exit } }' "$ROOT/.agents/roles.md"
}
ROLES=$(role_ids "$ROOT/.agents/roles.md" 2>/dev/null | tr '\n' ' ')
SKILLS='shield shield-plan shield-review shield-ticket shield-init'
CORE='.agents/README.md .agents/dispatcher.md .agents/handoffs.md .agents/tickets.md .agents/models.md .agents/roles.md
.agents/templates/ticket.md .agents/templates/queue.md .agents/shield.manifest
.skills/principles.md .skills/registry.md .skills/local.md .skills/tools.md
.memory/README.md .memory/project.md .memory/product.md .memory/workflow.md .memory/commands.md
.memory/decisions.md .memory/pitfalls.md AGENTS.md .gitignore'
CLAUDE_FILES='CLAUDE.md .claude/skills/shield/mechanics.md'
CODEX_FILES='.codex/shield-mechanics.md'
CURSOR_FILES='.cursor/rules/shield-mechanics.mdc'
for r in $ROLES; do
  CORE="$CORE .agents/$r.md"
  CLAUDE_FILES="$CLAUDE_FILES .claude/agents/shield-$r.md"
  CODEX_FILES="$CODEX_FILES .codex/agents/shield-$r.toml"
  CURSOR_FILES="$CURSOR_FILES .cursor/agents/shield-$r.md"
done
SHARED_SKILLS=''
for s in $SKILLS; do
  CLAUDE_FILES="$CLAUDE_FILES .claude/skills/$s/SKILL.md"
  SHARED_SKILLS="$SHARED_SKILLS .agents/skills/$s/SKILL.md"
done
INSTALLED="$CORE $CLAUDE_FILES $CODEX_FILES $CURSOR_FILES $SHARED_SKILLS"

frontmatter() { # <file> <key>: value of a top-level frontmatter key
  awk -v k="$2" 'NR == 1 && $0 != "---" { exit } NR > 1 && $0 == "---" { exit } NR > 1 && index($0, k ": ") == 1 { print substr($0, length(k) + 3); exit }' "$1"
}
toml_value() { # <file> <key>: value of a top-level string key
  awk -v k="$2" 'index($0, k " = \"") == 1 { v = substr($0, length(k) + 5); sub(/"$/, "", v); print v; exit }' "$1"
}
body_of() { # <file>: everything after the frontmatter, without the blank line that follows it
  awk 'n >= 2 { if (!started && $0 == "") next; started = 1; print; next } $0 == "---" { n++ }' "$1"
}
toml_body() { # <file>: developer_instructions
  awk '$0 == "developer_instructions = \"\"\"" { on = 1; next } on && $0 == "\"\"\"" { exit } on { print }' "$1"
}
model_cell() { # <role> <field 3-7>: value from .agents/models.md, from the Claude Code model (3) to the Cursor model (7)
  awk -F '|' -v r="$1" -v c="$2" '{ n = $2; gsub(/^ +| +$/, "", n); n = tolower(n); gsub(/ /, "-", n) }
    n == r { v = $(c); gsub(/[ `]/, "", v); print v; exit }' "$ROOT/.agents/models.md"
}

# ---------------------------------------------------------------------------
section "Fresh install"
P=$(project fresh)
check "install succeeds" inst --project "$P" --roles all
for f in $INSTALLED; do check "installs $f" test -f "$P/$f"; done
check "AGENTS.md has the shield section" grep -q '^<!-- shield:start' "$P/AGENTS.md"
check "CLAUDE.md imports AGENTS.md" grep -qx '@AGENTS.md' "$P/CLAUDE.md"
check ".gitignore ignores .shield/" grep -qx '.shield/' "$P/.gitignore"
check "manifest records the version" grep -qx "# shield $VERSION" "$P/.agents/shield.manifest"
check "manifest checksums match the installed files" manifest_matches "$P"
check "doesn't copy the installer" not test -e "$P/install.sh"
check "doesn't copy templates or tests" not test -e "$P/templates"
check "doesn't copy shield's own AGENTS.md" not grep -q 'Working on shield' "$P/AGENTS.md"

check "installs every tool by default" grep -qx '# tools: claude codex cursor' "$P/.agents/shield.manifest"
check "creates the workflow settings with tickets off" grep -qx -- '- Source: none' "$P/.memory/workflow.md"
check "doesn't create .tickets/" not test -e "$P/.tickets"

section "Repeat install and update"
before=$(snapshot "$P")
check "second install without --update is refused" not inst --project "$P" --roles all
check "refused install changes nothing" same_snapshot "$before" "$P"
check "update with nothing new succeeds" inst --project "$P" --update
check "update with nothing new changes nothing" same_snapshot "$before" "$P"
out=$(inst --project "$P" --update 2>&1)
check "update reports already up to date" sh -c 'printf "%s" "$1" | grep -q "Already up to date"' _ "$out"

section "Dry run"
D=$(project dry)
check "dry-run install succeeds" inst --project "$D" --roles all --dry-run
check "dry-run install creates nothing" test -z "$(ls -A "$D")"
check "dry-run uninstall succeeds" inst --project "$P" --uninstall --dry-run
check "dry-run uninstall changes nothing" same_snapshot "$before" "$P"

section "Existing project"
E=$(project existing)
printf '# Project rules\n\nUse tabs.\n' > "$E/AGENTS.md"
printf '# Claude notes\n\nBe concise.\n' > "$E/CLAUDE.md"
printf 'node_modules/\n.env\n' > "$E/.gitignore"
mkdir -p "$E/.memory" "$E/.claude/agents" "$E/.claude/skills/other"
printf 'Real project knowledge.\n' > "$E/.memory/project.md"
printf -- '---\nname: other\ndescription: x\n---\n' > "$E/.claude/agents/other.md"
printf 'other skill\n' > "$E/.claude/skills/other/SKILL.md"
for f in AGENTS.md CLAUDE.md .gitignore .memory/project.md; do
  cp "$E/$f" "$WORK/existing-$(basename "$f").orig"
done
check "install succeeds" inst --project "$E" --roles all
check "keeps existing AGENTS.md content" starts_with "$E/AGENTS.md" "$WORK/existing-AGENTS.md.orig"
check "keeps existing CLAUDE.md content" starts_with "$E/CLAUDE.md" "$WORK/existing-CLAUDE.md.orig"
check "keeps existing .gitignore entries" starts_with "$E/.gitignore" "$WORK/existing-.gitignore.orig"
check "never overwrites .memory/project.md" cmp -s "$E/.memory/project.md" "$WORK/existing-project.md.orig"
check "creates missing memory files" test -f "$E/.memory/commands.md"
check "leaves other Claude agents alone" test -f "$E/.claude/agents/other.md"
check "adds the shield section once" test "$(grep -c '^<!-- shield:start' "$E/AGENTS.md")" = 1

section "Uninstall from an existing project"
check "uninstall succeeds" inst --project "$E" --uninstall
check "restores AGENTS.md exactly" cmp -s "$E/AGENTS.md" "$WORK/existing-AGENTS.md.orig"
check "restores CLAUDE.md exactly" cmp -s "$E/CLAUDE.md" "$WORK/existing-CLAUDE.md.orig"
check "restores .gitignore exactly" cmp -s "$E/.gitignore" "$WORK/existing-.gitignore.orig"
check "keeps .memory/" test -f "$E/.memory/project.md"
check "keeps memory files shield created" test -f "$E/.memory/pitfalls.md"
check "keeps .skills/local.md" test -f "$E/.skills/local.md"
check "removes shield agents" not test -e "$E/.claude/agents/shield-architect.md"
check "removes shield skills" not test -e "$E/.claude/skills/shield"
check "keeps other Claude agents" test -f "$E/.claude/agents/other.md"
check "keeps other Claude skills" test -f "$E/.claude/skills/other/SKILL.md"
check "removes the empty .agents/ folder" not test -e "$E/.agents"
check "can install again after uninstalling" inst --project "$E" --roles all

section "Uninstall from a fresh project"
F=$(project fresh-uninstall)
inst --project "$F" --roles all >/dev/null 2>&1
check "uninstall succeeds" inst --project "$F" --uninstall
check "removes the AGENTS.md shield created" not test -e "$F/AGENTS.md"
check "removes the CLAUDE.md shield created" not test -e "$F/CLAUDE.md"
check "removes the .gitignore shield created" not test -e "$F/.gitignore"
check "removes the empty .claude/ folder" not test -e "$F/.claude"
check "keeps .memory/" test -d "$F/.memory"

section "Uninstall keeps run history ignored"
H=$(project history)
inst --project "$H" --roles all >/dev/null 2>&1
mkdir -p "$H/.shield/runs/2026-11-16-example"
printf 'plan\n' > "$H/.shield/runs/2026-11-16-example/plan.md"
check "uninstall succeeds" inst --project "$H" --uninstall
check "keeps .shield/ run history" test -f "$H/.shield/runs/2026-11-16-example/plan.md"
check "keeps .shield/ in .gitignore" grep -qx '.shield/' "$H/.gitignore"

section "Clashing files"
C=$(project clash)
mkdir -p "$C/.agents"
printf 'not shield\n' > "$C/.agents/architect.md"
before=$(snapshot "$C")
check "install refuses to overwrite a file it didn't install" not inst --project "$C" --roles all
check "refused install changes nothing" same_snapshot "$before" "$C"
check "install with --force succeeds" inst --project "$C" --roles all --force
check "--force replaces the clashing file" test "$(cat "$C/.agents/architect.md")" != 'not shield'
check "--force installs the rendered file the manifest records" manifest_matches "$C"
check "--force backs up the original" sh -c 'grep -rqx "not shield" "$1/.shield/backups"' _ "$C"

section "Updating with local edits"
S="$WORK/source-v2"
mkdir -p "$S"
cp -R "$ROOT/." "$S"
printf '0.2.0\n' > "$S/VERSION"
printf '\nChanged in 0.2.0.\n' >> "$S/.agents/developer.md"
printf '\nChanged in 0.2.0.\n' >> "$S/.agents/tester.md"
rm "$S/.agents/designer.md"
printf '# New role\n' > "$S/.agents/new-role.md"

REF=$(project update-reference)
"$SH" "$S/install.sh" --project "$REF" --roles all >/dev/null 2>&1
U=$(project update)
inst --project "$U" --roles all >/dev/null 2>&1
printf '\nMy tweak.\n' >> "$U/.agents/developer.md"
printf '\nMy tweak.\n' >> "$U/.agents/reviewer.md"
cp "$U/.agents/developer.md" "$WORK/developer.edited"
cp "$U/.agents/reviewer.md" "$WORK/reviewer.edited"
check "update to 0.2.0 succeeds" "$SH" "$S/install.sh" --project "$U" --update
check "keeps a file you edited" cmp -s "$U/.agents/developer.md" "$WORK/developer.edited"
check "writes the new version beside it" cmp -s "$U/.agents/developer.md.shield-new" "$REF/.agents/developer.md"
check "updates a file you didn't edit" cmp -s "$U/.agents/tester.md" "$S/.agents/tester.md"
check "leaves an edited file alone when shield didn't change it" cmp -s "$U/.agents/reviewer.md" "$WORK/reviewer.edited"
check "writes no .shield-new when shield didn't change the file" not test -e "$U/.agents/reviewer.md.shield-new"
check "removes a file shield no longer ships" not test -e "$U/.agents/designer.md"
check "adds a new file" test -f "$U/.agents/new-role.md"
check "records the new version" grep -qx '# shield 0.2.0' "$U/.agents/shield.manifest"
before=$(snapshot "$U")
"$SH" "$S/install.sh" --project "$U" --update >/dev/null 2>&1
check "repeating the update changes nothing" same_snapshot "$before" "$U"
check "update with --force succeeds" "$SH" "$S/install.sh" --project "$U" --update --force
check "--force replaces an edited file" cmp -s "$U/.agents/developer.md" "$REF/.agents/developer.md"
check "--force restores an edited file shield didn't change" cmp -s "$U/.agents/reviewer.md" "$REF/.agents/reviewer.md"
check "--force backs up your edits" sh -c 'find "$1/.shield/backups" -name developer.md | grep -q .' _ "$U"

section "Uninstall keeps edited files"
K=$(project kept)
inst --project "$K" --roles all >/dev/null 2>&1
printf '\nMy tweak.\n' >> "$K/.agents/developer.md"
check "uninstall succeeds" inst --project "$K" --uninstall
check "keeps an edited file" test -f "$K/.agents/developer.md"
check "removes unedited files" not test -e "$K/.agents/tester.md"

section "Choosing tools"
T=$(project tools)
check "install for Claude Code only succeeds" inst --project "$T" --roles all --tools claude
for f in $CLAUDE_FILES; do check "Claude Code only installs $f" test -f "$T/$f"; done
check "Claude Code only installs no Codex files" not test -e "$T/.codex"
check "Claude Code only installs no Cursor files" not test -e "$T/.cursor"
check "Claude Code only installs no shared skills" not test -e "$T/.agents/skills"
check "records the chosen tools" grep -qx '# tools: claude' "$T/.agents/shield.manifest"
before=$(snapshot "$T")
inst --project "$T" --update >/dev/null 2>&1
check "update keeps the chosen tools" same_snapshot "$before" "$T"
check "switching to Codex and Cursor succeeds" inst --project "$T" --update --tools cursor,codex
for f in $CODEX_FILES $CURSOR_FILES $SHARED_SKILLS; do check "switching installs $f" test -f "$T/$f"; done
check "switching removes Claude Code files" not test -e "$T/.claude"
check "switching removes the CLAUDE.md shield created" not test -e "$T/CLAUDE.md"
check "records tools in a fixed order" grep -qx '# tools: codex cursor' "$T/.agents/shield.manifest"
before=$(snapshot "$T")
inst --project "$T" --update >/dev/null 2>&1
check "repeating the update changes nothing" same_snapshot "$before" "$T"
check "switching to Cursor only succeeds" inst --project "$T" --update --tools cursor
check "Cursor only removes Codex files" not test -e "$T/.codex"
check "Cursor only keeps the shared skills" test -f "$T/.agents/skills/shield/SKILL.md"
check "refuses an unknown tool" not inst --project "$T" --update --tools claude,vim
check "refuses an empty tool list" not inst --project "$T" --update --tools ,
O=$(project old-manifest)
inst --project "$O" --roles all --tools claude >/dev/null 2>&1
grep -v '^# tools: ' "$O/.agents/shield.manifest" > "$WORK/manifest-without-tools" && cp "$WORK/manifest-without-tools" "$O/.agents/shield.manifest"
check "update from a manifest without tools succeeds" inst --project "$O" --update
check "it then installs every tool" grep -qx '# tools: claude codex cursor' "$O/.agents/shield.manifest"

section "Role tools"
R=$(project role-tools)
inst --project "$R" --roles all >/dev/null 2>&1
check "seeds .skills/tools.md" cmp -s "$R/.skills/tools.md" "$ROOT/.skills/tools.md"
sed -e 's/^| Developer | - |/| Developer | `mcp__storybook__*`, mcp__storybook__docs-list |/' \
    -e 's/^| Reviewer | - |/| Reviewer | mcp__storybook__docs-list, Agent, Write, mcp__*, bad;name |/' \
    -e 's/^| Product Owner | - |/| Product Owner | mcp__storybook__docs-show |/' \
    "$R/.skills/tools.md" > "$WORK/tools.md" && cp "$WORK/tools.md" "$R/.skills/tools.md"
codex_before=$(snapshot "$R/.codex")
check "update with role tools succeeds" inst --project "$R" --update
tools_of() { frontmatter "$R/.claude/agents/shield-$1.md" tools; }
check "adds a whole server to the Developer" sh -c 'echo "$1" | grep -q ", mcp__storybook__\*, mcp__storybook__docs-list$"' _ "$(tools_of developer)"
check "adds an exact tool to the Product Owner" test "$(tools_of product-owner)" = 'Read, Grep, Glob, Bash, WebFetch, WebSearch, Skill, mcp__storybook__docs-show'
check "skips tools roles must not have" test "$(tools_of reviewer)" = 'Read, Grep, Glob, Bash, Skill, mcp__storybook__docs-list'
check "leaves roles without extra tools alone" cmp -s "$R/.claude/agents/shield-tester.md" "$ROOT/.claude/agents/shield-tester.md"
check "keeps the agent body unchanged" test "$(body_of "$R/.claude/agents/shield-developer.md")" = "$(body_of "$ROOT/.claude/agents/shield-developer.md")"
check "leaves Codex agents alone" same_snapshot "$codex_before" "$R/.codex"
check "never overwrites .skills/tools.md" cmp -s "$R/.skills/tools.md" "$WORK/tools.md"
check "manifest records the merged agents" manifest_matches "$R"
out=$(inst --project "$R" --update 2>&1)
check "warns about skipped tools" sh -c 'printf "%s" "$1" | grep -q "skipped Agent for reviewer"' _ "$out"
check "repeating the update reports nothing new" sh -c 'printf "%s" "$1" | grep -q "Already up to date"' _ "$out"
printf '\nMy tweak.\n' >> "$R/.claude/agents/shield-developer.md"
cp "$R/.claude/agents/shield-developer.md" "$WORK/developer-agent.edited"
sed 's/^| Developer | .*/| Developer | mcp__storybook__docs-show |/' "$R/.skills/tools.md" > "$WORK/tools2.md" && cp "$WORK/tools2.md" "$R/.skills/tools.md"
inst --project "$R" --update >/dev/null 2>&1
check "keeps an agent you edited when the table changes" cmp -s "$R/.claude/agents/shield-developer.md" "$WORK/developer-agent.edited"
check "puts the merged tools in its .shield-new" sh -c 'grep -q "^tools: .*, mcp__storybook__docs-show$" "$1"' _ "$R/.claude/agents/shield-developer.md.shield-new"
sed 's/^| Product Owner | .*/| Product Owner | - |/' "$R/.skills/tools.md" > "$WORK/tools3.md" && cp "$WORK/tools3.md" "$R/.skills/tools.md"
inst --project "$R" --update >/dev/null 2>&1
check "removes tools taken out of the table" cmp -s "$R/.claude/agents/shield-product-owner.md" "$ROOT/.claude/agents/shield-product-owner.md"
check "uninstall with role tools succeeds" inst --project "$R" --uninstall
check "uninstall removes merged agents" not test -e "$R/.claude/agents/shield-reviewer.md"
check "uninstall keeps .skills/tools.md" test -f "$R/.skills/tools.md"

section "Marker and symlink edge cases"
L=$(project symlink)
printf '# Rules\n' > "$L/AGENTS.md"
ln -s AGENTS.md "$L/CLAUDE.md"
check "install succeeds with CLAUDE.md symlinked to AGENTS.md" inst --project "$L" --roles all
check "leaves the CLAUDE.md symlink in place" test -L "$L/CLAUDE.md"
check "AGENTS.md gets one shield section" test "$(grep -c '^<!-- shield:start' "$L/AGENTS.md")" = 1
check "AGENTS.md doesn't import itself" not grep -qx '@AGENTS.md' "$L/AGENTS.md"

I=$(project imports)
printf '@AGENTS.md\n' > "$I/CLAUDE.md"
inst --project "$I" --roles all >/dev/null 2>&1
check "leaves a CLAUDE.md that already imports AGENTS.md unchanged" test "$(cat "$I/CLAUDE.md")" = '@AGENTS.md'

B=$(project broken-marker)
inst --project "$B" --roles all >/dev/null 2>&1
grep -v '^<!-- shield:end' "$B/AGENTS.md" > "$WORK/broken-agents" && cp "$WORK/broken-agents" "$B/AGENTS.md"
check "update succeeds with a missing end marker" inst --project "$B" --update
check "leaves a file with a missing end marker untouched" cmp -s "$B/AGENTS.md" "$WORK/broken-agents"

check "refuses to install into shield's own folder" not inst --project "$ROOT"
check "refuses a missing target" not inst --project "$WORK/does-not-exist"
check "refuses --update and --uninstall together" not inst --project "$P" --update --uninstall

# ---------------------------------------------------------------------------
section "Choosing roles"
inst_i() { env SHIELD_INTERACTIVE=1 "$SH" "$ROOT/install.sh" "$@"; }
recorded_roles() { sed -n 's/^# roles: //p' "$1/.agents/shield.manifest"; }
role_files() { # <id>: every file shield installs for a role, with all tools
  printf '%s\n' ".agents/$1.md" ".claude/agents/shield-$1.md" ".codex/agents/shield-$1.toml" ".cursor/agents/shield-$1.md"
}
has_role_files() { for f in $(role_files "$2"); do [ -f "$1/$f" ] || return 1; done; }
has_no_role_files() { for f in $(role_files "$2"); do [ ! -e "$1/$f" ] || return 1; done; }
installed_in() { # <project> <ids...>: exactly these roles have files
  dir=$1
  shift
  for r in $ROLES; do
    case " $* " in
      *" $r "*) has_role_files "$dir" "$r" || return 1 ;;
      *) has_no_role_files "$dir" "$r" || return 1 ;;
    esac
  done
}
all_roles() { printf '%s' "$ROLES" | sed 's/ *$//'; }

X=$(project roles-five)
check "install with chosen roles succeeds" inst --project "$X" --roles architect,developer,reviewer,tester,product-owner
check "installs exactly the chosen roles' files" installed_in "$X" architect developer reviewer tester product-owner
check "records the chosen roles" test "$(recorded_roles "$X")" = 'architect developer reviewer tester product-owner'
check "manifest checksums match with chosen roles" manifest_matches "$X"
check "installs all five commands" sh -c 'for s in $2; do test -f "$1/.claude/skills/$s/SKILL.md" || exit 1; done' _ "$X" "$SKILLS"

X=$(project roles-delivery)
check "--roles delivery succeeds" inst --project "$X" --roles delivery
check "delivery installs the five delivery roles" installed_in "$X" architect designer developer reviewer tester
X=$(project roles-both-groups)
check "--roles delivery,product succeeds" inst --project "$X" --roles delivery,product
check "delivery,product installs every role" installed_in "$X" $ROLES
X=$(project roles-all)
check "--roles all succeeds" inst --project "$X" --roles all
check "all installs every role" installed_in "$X" $ROLES
check "all records every role in catalogue order" test "$(recorded_roles "$X")" = "$(all_roles)"
X=$(project roles-order)
check "--roles accepts any order" inst --project "$X" --roles=tester,product-owner,architect,reviewer,developer
check "records roles in catalogue order" test "$(recorded_roles "$X")" = 'architect developer reviewer tester product-owner'

for set in product reviewer,tester architect developer; do
  X=$(project "roles-only-$(printf '%s' "$set" | tr ',' '-')")
  check "--roles $set succeeds" inst --project "$X" --roles "$set"
  case $set in
    product) want='product-owner product-manager' ;;
    reviewer,tester) want='reviewer tester' ;;
    *) want=$set ;;
  esac
  check "--roles $set installs exactly those roles" installed_in "$X" $want
  check "--roles $set records them" test "$(recorded_roles "$X")" = "$want"
  check "--roles $set: manifest checksums match" manifest_matches "$X"
  check "--roles $set installs all five commands" sh -c 'for s in $2; do test -f "$1/.claude/skills/$s/SKILL.md" || exit 1; done' _ "$X" "$SKILLS"
done

refused() { # <description> <expected text> <list> [source dir]
  desc=$1
  text=$2
  list=$3
  src=${4:-$ROOT}
  X=$(project "refused-$(printf '%s' "$desc" | tr -c 'a-z0-9' '-')")
  out=$("$SH" "$src/install.sh" --project "$X" --roles "$list" 2>&1)
  rc=$?
  check "refuses $desc" test "$rc" != 0
  check "says why for $desc" sh -c 'printf "%s" "$1" | grep -qF -- "$2"' _ "$out" "$text"
  check "changes nothing for $desc" test -z "$(ls -A "$X")"
}
refused "an unknown role" "Not a role: cto" delivery,cto
refused "an empty list" "No roles" ,
refused "the Designer without the Architect" "designer needs architect" designer
refused "the Designer with only the Developer" "designer needs architect" designer,developer
RQ="$WORK/source-requires"
mkdir -p "$RQ"
for d in .agents .skills .memory .claude .codex .cursor templates; do cp -R "$ROOT/$d" "$RQ/$d"; done
cp "$ROOT/install.sh" "$ROOT/VERSION" "$RQ/"
sed 's/^| Product Manager | product | - |/| Product Manager | product | product-owner |/' "$ROOT/.agents/roles.md" > "$RQ/.agents/roles.md"
check "the catalogue copy declares a requirement" grep -q '^| Product Manager | product | product-owner |' "$RQ/.agents/roles.md"
refused "a role without the role it requires" "product-manager needs product-owner" delivery,product-manager "$RQ"

X=$(project roles-none)
out=$(inst --project "$X" </dev/null 2>&1)
rc=$?
check "a fresh install without --roles and without a terminal fails" test "$rc" != 0
check "it lists the roles and groups" sh -c 'printf "%s" "$1" | grep -q -- "--roles" && printf "%s" "$1" | grep -q "product-manager" && printf "%s" "$1" | grep -q "delivery"' _ "$out"
check "it doesn't talk about required roles" not sh -c 'printf "%s" "$1" | grep -qi required' _ "$out"
check "usage doesn't talk about required roles" not sh -c '"$1" "$2/install.sh" --help | grep -qi required' _ "$SH" "$ROOT"
check "it creates nothing" test -z "$(ls -A "$X")"
out=$(inst --project "$X" --dry-run </dev/null 2>&1)
rc=$?
check "the same holds with --dry-run" test "$rc" != 0
check "dry-run creates nothing either" test -z "$(ls -A "$X")"

section "Role prompt"
X=$(project prompt-delivery)
out=$(printf 'delivery\n' | inst_i --project "$X" 2>&1)
check "the prompt install succeeds" test -f "$X/.agents/shield.manifest"
check "the prompt lists every catalogue role" sh -c 'for r in $2; do printf "%s" "$1" | grep -q "^  $r " || exit 1; done' _ "$out" "$ROLES"
check "the prompt groups roles" sh -c 'printf "%s" "$1" | grep -q "^Delivery$" && printf "%s" "$1" | grep -q "^Product$"' _ "$out"
check "the prompt marks no role required" not sh -c 'printf "%s" "$1" | grep -qi required' _ "$out"
check "the prompt marks the Designer as needing the Architect" sh -c 'printf "%s" "$1" | grep "^  designer " | grep -q "(needs architect)"' _ "$out"
check "answering delivery installs the delivery roles" installed_in "$X" architect designer developer reviewer tester
X=$(project prompt-retry)
out=$(printf 'bogus\ndesigner\nall\n' | inst_i --project "$X" 2>&1)
check "retries until the answer is valid" installed_in "$X" $ROLES
check "asks three times" test "$(printf '%s' "$out" | grep -o 'Roles:' | wc -l | tr -d ' ')" = 3
check "explains each bad answer" test "$(printf '%s' "$out" | grep -c 'Try again')" = 2
check "names the unknown role" sh -c 'printf "%s" "$1" | grep -q "Not a role: bogus"' _ "$out"
check "names the missing requirement" sh -c 'printf "%s" "$1" | grep -q "designer needs architect"' _ "$out"
X=$(project prompt-eof)
check "end of input without an answer fails" not inst_i --project "$X" </dev/null
check "end of input creates nothing" test -z "$(ls -A "$X")"
X=$(project prompt-update)
inst --project "$X" --roles delivery >/dev/null 2>&1
check "update never prompts" inst_i --project "$X" --update </dev/null

section "Docs match installed roles"
ROLE_SEEDS='.skills/local.md .skills/tools.md .memory/project.md .memory/commands.md .memory/decisions.md .memory/pitfalls.md .memory/product.md .memory/workflow.md AGENTS.md'
shield_files() { # <project> [managed]: files shield installed or created, as paths relative to it; "managed" leaves out the write-once seeds
  grep -v '^#' "$1/.agents/shield.manifest" | awk '{ print $2 }' | grep -v 'shield.manifest$'
  if [ -z "${2:-}" ]; then printf '%s\n' $ROLE_SEEDS; fi
}
has_installed() { case " $(recorded_roles "$1") " in *" $2 "*) return 0 ;; esac; return 1; }
docs_match() { # <project> [managed]: no installed file names a role that isn't installed, or holds a marker
  dir=$1
  pat='<!-- role:|<!-- /role'
  for r in $ROLES; do
    if has_installed "$dir" "$r"; then continue; fi
    pat="$pat|(^|[^[:alnum:]_])$(role_name "$r")(s)?([^[:alnum:]_]|\$)|\\.agents/$r\\.md|shield-$r"
  done
  hits=$(cd "$dir" && grep -Eil -e "$pat" $(shield_files "$dir" "${2:-}"))
  if [ -n "$hits" ]; then printf '%s\n' "$hits" >&2; return 1; fi
  return 0
}
no_empty_sections() { # <project>: no heading is followed straight away by a heading of the same or a higher level
  dir=$1
  out=$(cd "$dir" && awk '
    FNR == 1 { if (prev) print lf ": " last; prev = 0; fence = 0 }
    /^```/ { fence = !fence }
    !fence && /^#+ / {
      match($0, /^#+/)
      if (prev && RLENGTH <= plvl) print FILENAME ": " last
      prev = 1; plvl = RLENGTH; last = $0; lf = FILENAME
      next
    }
    /[^ \t]/ { prev = 0 }
    END { if (prev) print lf ": " last }' $(shield_files "$dir" | grep '\.md$' | grep -v '^\.agents/templates/'))
  if [ -n "$out" ]; then printf '%s\n' "$out" >&2; return 1; fi
  return 0
}
rows_match() { # <project>: tables list exactly the installed roles
  dir=$1
  have=" $(recorded_roles "$dir") "
  for f in .agents/roles.md .agents/models.md .skills/tools.md; do
    for r in $ROLES; do
      n=$(role_name "$r")
      found=0
      if grep -q "^| $n |" "$dir/$f"; then found=1; fi
      case $have in
        *" $r "*) [ "$found" = 1 ] || return 1 ;;
        *) [ "$found" = 0 ] || return 1 ;;
      esac
    done
  done
}
phrase_iff() { # <project> <phrase> <installed condition: 0 or 1>
  if grep -qF -- "$2" "$1/.agents/dispatcher.md"; then [ "$3" = 1 ]; else [ "$3" = 0 ]; fi
}
fallbacks_ok() { # <project>: each fallback phrase is in the dispatcher exactly when its role is missing
  dir=$1
  a=1; d=1; rv=1; t=1
  has_installed "$dir" architect && a=0
  has_installed "$dir" developer && d=0
  has_installed "$dir" reviewer && rv=0
  has_installed "$dir" tester && t=0
  phrase_iff "$dir" "No planning role is installed" $a || return 1
  phrase_iff "$dir" "No coding role is installed" $d || return 1
  phrase_iff "$dir" "No review role is installed" $rv || return 1
  phrase_iff "$dir" "No testing role is installed" $t || return 1
  phrase_iff "$dir" "No review or test role is installed" $((rv * t)) || return 1
  if [ "$a" = 1 ] && grep -q '^### Plan$' "$dir/.agents/dispatcher.md"; then return 1; fi
  if [ "$d" = 1 ] && grep -qF 'Dispatch the **Developer**' "$dir/.agents/dispatcher.md"; then return 1; fi
  if [ "$a" = 0 ] && [ "$d" = 0 ] && ! grep -qF 'Dispatch the **Developer**' "$dir/.agents/dispatcher.md"; then return 1; fi
  if [ "$d" = 0 ]; then
    if [ "$t" = 1 ]; then
      grep -qF 'No testing role is installed' "$dir/.agents/developer.md" && grep -qF 'full test suite' "$dir/.agents/developer.md" || return 1
    else
      ! grep -qF 'No testing role is installed' "$dir/.agents/developer.md" && ! grep -qF 'full test suite' "$dir/.agents/developer.md" || return 1
    fi
  fi
  return 0
}
checks_ok() { # <project>: Wrap-up and the independence rule are present exactly when the roles that need them are
  dir=$1
  f="$dir/.agents/dispatcher.md"
  w=1; i=1
  if has_installed "$dir" architect || has_installed "$dir" reviewer || has_installed "$dir" tester; then w=0; fi
  if has_installed "$dir" reviewer || has_installed "$dir" tester || has_installed "$dir" product-owner; then i=0; fi
  phrase_has() { grep -qF "$1" "$f"; }
  if [ "$w" = 0 ]; then
    phrase_has '### Wrap-up' && phrase_has 'Apply memory updates' && phrase_has '**Open issues**' || return 1
  else
    ! phrase_has '### Wrap-up' || return 1
  fi
  if has_installed "$dir" reviewer || has_installed "$dir" tester; then
    phrase_has 'Wrap up as in Wrap-up' && ! phrase_has 'Write `summary.md` and report the findings' || return 1
  fi
  if [ "$i" = 0 ]; then
    phrase_has 'Never check work produced in the same context.' || return 1
  else
    ! phrase_has 'Never check work produced in the same context.' || return 1
  fi
  return 0
}
tickets_ok() { # <project>: ticket drafting fallbacks match the installed roles
  dir=$1
  f="$dir/.agents/tickets.md"
  if has_installed "$dir" architect; then grep -qF 'Architect in ticket mode' "$f" || return 1; fi
  if ! has_installed "$dir" architect && ! has_installed "$dir" product-owner && ! has_installed "$dir" product-manager; then
    ! grep -qF 'ticket mode' "$f" && grep -qF 'the user writes the ticket from `.agents/templates/ticket.md`' "$f" || return 1
  fi
  if ! has_installed "$dir" product-owner && ! has_installed "$dir" product-manager; then grep -qF 'reorder' "$f" || return 1; fi
  return 0
}
for set in all delivery architect,developer,reviewer,tester architect,developer,reviewer,tester,product-owner architect,developer,reviewer,tester,product-manager delivery,product-owner \
  developer,reviewer,tester architect,reviewer,tester architect,designer,reviewer,tester,product-owner architect,designer,developer,tester architect,designer,developer,reviewer \
  architect,developer architect developer reviewer tester product product-owner architect,product-manager reviewer,tester,product-owner architect,developer,product-owner; do
  X=$(project "docs-$(printf '%s' "$set" | tr ',' '-')")
  inst --project "$X" --roles "$set" >/dev/null 2>&1
  check "$set: no installed file names a missing role" docs_match "$X"
  check "$set: no section is left empty" no_empty_sections "$X"
  check "$set: tables list exactly the installed roles" rows_match "$X"
  check "$set: manifest checksums match" manifest_matches "$X"
  check "$set: the dispatcher's fallbacks match the missing roles" fallbacks_ok "$X"
  check "$set: ticket drafting matches the installed roles" tickets_ok "$X"
  check "$set: wrap-up and the independence rule match the installed roles" checks_ok "$X"
done
X="$WORK/docs-all"
Z="$WORK/docs-architect-developer-reviewer-tester"
check "without a Designer, the Dispatcher skips the Design phase" grep -q 'skip the Design phase' "$Z/.agents/dispatcher.md"
check "without a Designer, the Architect puts design decisions in the plan" grep -q 'put the design decisions in the plan' "$Z/.agents/architect.md"
check "with a Designer, the Dispatcher doesn't skip the Design phase" not grep -q 'skip the Design phase' "$X/.agents/dispatcher.md"
check "with a Designer, the Architect leaves design to it" not grep -q 'put the design decisions in the plan' "$X/.agents/architect.md"
check "with a Designer, the Dispatcher dispatches it" grep -q 'Dispatch the \*\*Designer\*\*' "$X/.agents/dispatcher.md"
check "without product roles, workflow.md sets neither" not grep -q 'Product Owner:\|Product Manager:' "$Z/.memory/workflow.md"
check "with product roles, workflow.md sets both" grep -q '^- Product Manager: none' "$X/.memory/workflow.md"
check "without the Product Owner, workflow.md has no setting for it" not grep -q 'Product Owner:' "$WORK/docs-architect-developer-reviewer-tester-product-manager/.memory/workflow.md"
check "without the Product Manager, workflow.md has no setting for it" not grep -q 'Product Manager:' "$WORK/docs-architect-developer-reviewer-tester-product-owner/.memory/workflow.md"
check "without product roles, the Architect drafts tickets" grep -q 'Architect in ticket mode' "$Z/.agents/tickets.md"
check "without product roles, the user reorders tickets" grep -q 'reorder' "$Z/.agents/tickets.md"
N=$(project next-steps)
out=$(inst --project "$N" --roles architect,developer,reviewer,tester 2>&1)
check "without product roles, the next steps don't mention them" not sh -c 'printf "%s" "$1" | grep -qi "product role"' _ "$out"
for set in architect,developer reviewer,tester developer; do
  N=$(project "next-$(printf '%s' "$set" | tr ',' '-')")
  out=$(inst --project "$N" --roles "$set" 2>&1)
  case $set in
    architect,developer) want_run=1; want_review=0 ;;
    reviewer,tester) want_run=0; want_review=1 ;;
    *) want_run=0; want_review=0 ;;
  esac
  check "$set: next steps mention /shield <request> only with the Architect" sh -c 'printf "%s" "$1" | grep -qF "/shield <request>"; test $? = "$2"' _ "$out" "$((1 - want_run))"
  check "$set: next steps mention /shield-review only without the Architect and with a check role" sh -c 'printf "%s" "$1" | grep -qF "Try /shield-review"; test $? = "$2"' _ "$out" "$((1 - want_review))"
done
check "without optional roles, the status table lists none of their statuses" not grep -q 'BRIEF_READY\|ANSWERED\|ACCEPTED\|CHANGES_REQUESTED\|BREAKDOWN_READY\|ORDER_READY' "$Z/.agents/handoffs.md"
check "without the Product Owner, the tool fallback doesn't mention acceptance" not grep -qi 'testing and acceptance\|test and acceptance' "$Z/.agents/dispatcher.md"
check "without the Product Owner, the Developer does not read acceptance reports" not grep -qi "acceptance reports" "$Z/.agents/developer.md"
check "with all roles, the status table lists the optional statuses" grep -q 'BRIEF_READY' "$X/.agents/handoffs.md"
check "without the Product Owner, there is no acceptance phase" not grep -qi 'acceptance mode\|^### Acceptance' "$Z/.agents/dispatcher.md"
check "with the Product Owner, there is an acceptance phase" grep -q '^### Acceptance' "$X/.agents/dispatcher.md"
check "without the Product Owner, a pass leads to wrap-up" grep -q '`PASS` goes to wrap-up' "$Z/.agents/dispatcher.md"

BM="$WORK/bad-marker-src"
mkdir -p "$BM"
for d in .agents .skills .memory .claude .codex .cursor templates; do cp -R "$ROOT/$d" "$BM/$d"; done
cp "$ROOT/install.sh" "$ROOT/VERSION" "$BM/"
sed 's/^<!-- role: designer -->$/<!-- role: ! -->/' "$ROOT/.agents/dispatcher.md" > "$BM/.agents/dispatcher.md"
refused "a marker with a bare !" "empty role" architect,developer,reviewer,tester "$BM"

section "Nested markers"
NM="$WORK/nest-src"
mkdir -p "$NM"
for d in .agents .skills .memory .claude .codex .cursor templates; do cp -R "$ROOT/$d" "$NM/$d"; done
cp "$ROOT/install.sh" "$ROOT/VERSION" "$NM/"
cat > "$NM/.agents/nest-test.md" <<'EOF'
# Nest test

before
<!-- role: architect -->
outer
<!-- role: !tester -->
inner
<!-- /role -->
after inner
<!-- /role -->
after all
EOF
nest_lines() { # <roles>: the lines of nest-test.md that survive
  X=$(project "nest-$(printf '%s' "$1" | tr ',' '-')")
  "$SH" "$NM/install.sh" --project "$X" --roles "$1" >/dev/null 2>&1 || return 1
  grep -v '^$' "$X/.agents/nest-test.md" | tr '\n' ' '
}
check "with the outer role and without the inner condition, every line is kept" test "$(nest_lines architect)" = '# Nest test before outer inner after inner after all '
check "with both roles, the inner block is dropped and the outer lines are kept" test "$(nest_lines architect,tester)" = '# Nest test before outer after inner after all '
check "without the outer role, the whole block is dropped" test "$(nest_lines tester)" = '# Nest test before after all '
{ head -n 7 "$NM/.agents/nest-test.md"; printf 'inner\n<!-- /role -->\n'; } > "$WORK/unclosed-inner.md"
cp "$WORK/unclosed-inner.md" "$NM/.agents/nest-test.md"
refused "an unclosed inner block" "nest-test.md" architect,tester "$NM"
printf '# Nest test\n<!-- /role -->\n' > "$NM/.agents/nest-test.md"
refused "an extra closing marker" "nest-test.md" architect,tester "$NM"

section "Updating roles"
X=$(project upd-keep)
inst --project "$X" --roles architect,developer,reviewer,tester,product-owner >/dev/null 2>&1
before=$(snapshot "$X")
check "update without --roles succeeds with no terminal" inst --project "$X" --update </dev/null
check "update without --roles changes nothing" same_snapshot "$before" "$X"
check "update without --roles keeps the recorded roles" test "$(recorded_roles "$X")" = 'architect developer reviewer tester product-owner'
out=$(inst --project "$X" --update 2>&1)
check "a second update is already up to date" sh -c 'printf "%s" "$1" | grep -q "Already up to date"' _ "$out"

X=$(project upd-old)
inst --project "$X" --roles all >/dev/null 2>&1
grep -v '^# roles: ' "$X/.agents/shield.manifest" > "$WORK/manifest-without-roles" && cp "$WORK/manifest-without-roles" "$X/.agents/shield.manifest"
check "update from a manifest without roles succeeds" inst --project "$X" --update </dev/null
check "it keeps every role's files" installed_in "$X" $ROLES
check "it records every role" test "$(recorded_roles "$X")" = "$(all_roles)"

X=$(project upd-change)
inst --project "$X" --roles all >/dev/null 2>&1
printf '\nMy designer tweak.\n' >> "$X/.agents/designer.md"
printf '\nMy ticket tweak.\n' >> "$X/.agents/tickets.md"
sed 's/^- Product Owner: none/- Product Owner: agent/' "$X/.memory/workflow.md" > "$WORK/workflow.md" && cp "$WORK/workflow.md" "$X/.memory/workflow.md"
printf '\nMy note.\n' >> "$X/.skills/tools.md"
mem_before=$(snapshot "$X/.memory")
tools_before=$(cksum "$X/.skills/tools.md")
cp "$X/.agents/designer.md" "$WORK/designer.edited"
out=$(inst --project "$X" --update --roles architect,developer,reviewer,tester 2>&1)
rc=$?
check "update to fewer roles succeeds" test "$rc" = 0
removed_gone() { # the removed roles' unedited files are gone
  has_no_role_files "$1" product-owner && has_no_role_files "$1" product-manager \
    && [ ! -e "$1/.claude/agents/shield-designer.md" ] && [ ! -e "$1/.codex/agents/shield-designer.toml" ] && [ ! -e "$1/.cursor/agents/shield-designer.md" ]
}
check "it removes the unedited files of the removed roles" removed_gone "$X"
check "it keeps the core roles' files" sh -c 'for r in architect developer reviewer tester; do test -f "$1/.agents/$r.md" || exit 1; done' _ "$X"
check "it keeps an edited role file" cmp -s "$X/.agents/designer.md" "$WORK/designer.edited"
check "it says the edited file is kept" sh -c 'printf "%s" "$1" | grep -q "kept .*designer.md"' _ "$out"
check "it records the new roles" test "$(recorded_roles "$X")" = 'architect developer reviewer tester'
check "it writes .shield-new beside an edited shared doc" test -f "$X/.agents/tickets.md.shield-new"
check "it leaves .memory byte-identical" same_snapshot "$mem_before" "$X/.memory"
check "it leaves .skills/tools.md untouched" test "$(cksum "$X/.skills/tools.md")" = "$tools_before"
check "it warns about a product role still set to agent" sh -c 'printf "%s" "$1" | grep -q "Product Owner: agent"' _ "$out"
check "it reminds you about .skills/tools.md" sh -c 'printf "%s" "$1" | grep -q "tools.md"' _ "$out"
check "the tools.md notice uses the table names" sh -c 'printf "%s" "$1" | grep -q "remove the rows for Designer, Product Owner and Product Manager"' _ "$out"
check "unedited shared docs no longer name removed roles" not grep -qi 'product owner\|product manager\|designer' "$X/.agents/dispatcher.md" "$X/.agents/README.md" "$X/.agents/models.md"
before=$(snapshot "$X")
out=$(inst --project "$X" --update 2>&1)
check "repeating the update changes nothing" same_snapshot "$before" "$X"
check "repeating the update reports nothing new" sh -c 'printf "%s" "$1" | grep -q "Already up to date"' _ "$out"
check "update to a set without the core roles succeeds" inst --project "$X" --update --roles product-owner
check "it removes the unedited files of the six other roles" sh -c 'for r in architect developer reviewer tester product-manager; do for f in .agents/$r.md .claude/agents/shield-$r.md .codex/agents/shield-$r.toml .cursor/agents/shield-$r.md; do test ! -e "$1/$f" || exit 1; done; done' _ "$X"
check "it keeps the edited Designer file" cmp -s "$X/.agents/designer.md" "$WORK/designer.edited"
check "it leaves the product role's files" has_role_files "$X" product-owner
check "it records the one role" test "$(recorded_roles "$X")" = 'product-owner'
check "it leaves .memory byte-identical" same_snapshot "$mem_before" "$X/.memory"
check "it leaves .skills/tools.md untouched" test "$(cksum "$X/.skills/tools.md")" = "$tools_before"
before=$(snapshot "$X")
check "repeating that update changes nothing" inst --project "$X" --update
check "repeating that update leaves every file as it was" same_snapshot "$before" "$X"
check "update can add roles back" inst --project "$X" --update --roles all
check "adding roles restores their files" installed_in "$X" $ROLES

X=$(project upd-product)
inst --project "$X" --roles all >/dev/null 2>&1
check "update from all roles to the Product Owner alone succeeds" inst --project "$X" --update --roles product-owner
check "the updated docs name no missing role" docs_match "$X" managed
check "the updated docs have no empty section" no_empty_sections "$X"
check "the updated manifest checksums match" manifest_matches "$X"
before=$(snapshot "$X")
check "repeating the update succeeds" inst --project "$X" --update
check "repeating the update changes nothing" same_snapshot "$before" "$X"
check "update can then restore every role" inst --project "$X" --update --roles all
check "restoring installs every role's files" installed_in "$X" $ROLES

X=$(project upd-tamper)
inst --project "$X" --roles all >/dev/null 2>&1
sed 's/^# roles: .*/# roles: architect bogus/' "$X/.agents/shield.manifest" > "$WORK/tampered" && cp "$WORK/tampered" "$X/.agents/shield.manifest"
before=$(snapshot "$X")
out=$(inst --project "$X" --update 2>&1)
rc=$?
check "an update with an unknown recorded role is refused" test "$rc" != 0
check "the refused update names the problem and the way out" sh -c 'printf "%s" "$1" | grep -q "Not a role: bogus" && printf "%s" "$1" | grep -q -- "--roles"' _ "$out"
check "the refused update changes nothing" same_snapshot "$before" "$X"
sed 's/^# roles: .*/# roles: designer/' "$X/.agents/shield.manifest" > "$WORK/tampered" && cp "$WORK/tampered" "$X/.agents/shield.manifest"
before=$(snapshot "$X")
check "an update with recorded roles that miss a requirement is refused" not inst --project "$X" --update
check "that refused update changes nothing" same_snapshot "$before" "$X"

# ---------------------------------------------------------------------------
section "Structure"
for role in $ROLES; do
  a="$ROOT/.claude/agents/shield-$role.md"
  x="$ROOT/.codex/agents/shield-$role.toml"
  c="$ROOT/.cursor/agents/shield-$role.md"
  check "shield-$role starts with frontmatter" test "$(head -n 1 "$a")" = '---'
  check "shield-$role name matches its file" test "$(frontmatter "$a" name)" = "shield-$role"
  check "shield-$role has a description" test -n "$(frontmatter "$a" description)"
  check "shield-$role sets a Claude Code model alias" sh -c 'echo "$1" | grep -Eqx "opus|sonnet|haiku|fable|inherit"' _ "$(frontmatter "$a" model)"
  check "shield-$role can't dispatch other agents" sh -c '! grep -Eq "^tools:.*(:|,) *Agent *(,|$)" "$1"' _ "$a"
  check "shield-$role points at .agents/$role.md, which exists" sh -c 'grep -q ".agents/$2.md" "$1" && test -f "$3/.agents/$2.md"' _ "$a" "$role" "$ROOT"
  check "shield-$role has a row in models.md" test -n "$(model_cell "$role" 3)"
  check "shield-$role Claude Code model matches models.md" test "$(frontmatter "$a" model)" = "$(model_cell "$role" 3)"
  check "shield-$role Claude Code effort matches models.md" test "$(frontmatter "$a" effort)" = "$(model_cell "$role" 4 | sed 's/^-$//')"
  check "shield-$role Codex name matches its file" test "$(toml_value "$x" name)" = "shield-$role"
  check "shield-$role Codex description matches Claude Code's" test "$(toml_value "$x" description)" = "$(frontmatter "$a" description)"
  check "shield-$role Codex model matches models.md" test "$(toml_value "$x" model)" = "$(model_cell "$role" 5)"
  check "shield-$role Codex effort matches models.md" test "$(toml_value "$x" model_reasoning_effort)" = "$(model_cell "$role" 6 | sed 's/^-$//')"
  check "shield-$role Codex instructions match Claude Code's" test "$(toml_body "$x")" = "$(body_of "$a")"
  check "shield-$role Cursor name matches its file" test "$(frontmatter "$c" name)" = "shield-$role"
  check "shield-$role Cursor description matches Claude Code's" test "$(frontmatter "$c" description)" = "$(frontmatter "$a" description)"
  check "shield-$role Cursor model matches models.md" test "$(frontmatter "$c" model)" = "$(model_cell "$role" 7)"
  check "shield-$role Cursor body matches Claude Code's" test "$(body_of "$c")" = "$(body_of "$a")"
done
for role in architect designer reviewer product-owner product-manager; do
  check "shield-$role is read-only in Cursor" test "$(frontmatter "$ROOT/.cursor/agents/shield-$role.md" readonly)" = true
done
for s in $SKILLS; do
  check "skill $s name matches its folder" test "$(frontmatter "$ROOT/.claude/skills/$s/SKILL.md" name)" = "$s"
  check "shared skill $s matches the Claude Code skill" sh -c 'grep -v "^argument-hint: " "$1" | cmp -s - "$2"' _ "$ROOT/.claude/skills/$s/SKILL.md" "$ROOT/.agents/skills/$s/SKILL.md"
  check "skill $s names every tool's mechanics file" sh -c 'for m in .claude/skills/shield/mechanics.md .codex/shield-mechanics.md .cursor/rules/shield-mechanics.mdc; do grep -qF "$m" "$1" && test -f "$2/$m" || exit 1; done' _ "$ROOT/.claude/skills/$s/SKILL.md" "$ROOT"
done
check "every Claude Code agent uses an allowlist" sh -c 'for r in $2; do grep -q "^tools: " "$1/.claude/agents/shield-$r.md" && ! grep -q "^disallowedTools:" "$1/.claude/agents/shield-$r.md" || exit 1; done' _ "$ROOT" "$ROLES"
check "read-only roles have no edit tools" sh -c 'for r in architect designer reviewer tester product-owner product-manager; do ! grep -Eq "^tools:.*(:|,) *(Edit|Write|NotebookEdit) *(,|$)" "$1/.claude/agents/shield-$r.md" || exit 1; done' _ "$ROOT"
for role in $ROLES; do
  check "$role has a row in .skills/tools.md" grep -q "^| $(role_name "$role") |" "$ROOT/.skills/tools.md"
done
for a in "$ROOT"/.claude/agents/shield-*.md "$ROOT"/.codex/agents/shield-*.toml "$ROOT"/.cursor/agents/shield-*.md; do
  id=$(basename "$a")
  id=${id#shield-}
  id=${id%.*}
  check "$(basename "$(dirname "$a")")/$(basename "$a") has a catalogue row" sh -c 'case " $2 " in *" $1 "*) exit 0 ;; esac; exit 1' _ "$id" "$ROLES"
done
markers_ok() { # <file>: role markers are balanced and name only catalogue roles; blocks may nest
  awk -v ids=" $ROLES " '
    /^<!-- role: .* -->$/ {
      open++
      c = $0
      sub(/^<!-- role: /, "", c)
      sub(/ -->$/, "", c)
      n = split(c, t, " ")
      if (n == 0) bad = 1
      for (i = 1; i <= n; i++) {
        x = t[i]
        sub(/^!/, "", x)
        if (x == "") bad = 1
        m = split(x, a, "|")
        for (j = 1; j <= m; j++) if (index(ids, " " a[j] " ") == 0) bad = 1
      }
      next
    }
    /^<!-- \/role -->$/ { if (!open) bad = 1; else open--; next }
    /<!-- \/?role/ { bad = 1 }
    END { exit (bad || open) }' "$1"
}
for f in $(cd "$ROOT" && find .agents .skills .memory .claude .codex .cursor -type f \( -name '*.md' -o -name '*.mdc' \)); do
  check "role markers in $f are well formed" markers_ok "$ROOT/$f"
done
for s in $SKILLS; do
  for r in $ROLES; do
    check "skill $s description doesn't name $r" not sh -c 'grep "^description:" "$1" | grep -qiE "(^|[^[:alnum:]_])$2s?([^[:alnum:]_]|\$)"' _ "$ROOT/.claude/skills/$s/SKILL.md" "$(role_name "$r")"
  done
done
check "the changelog has an entry for this version" grep -q "^## $VERSION " "$ROOT/CHANGELOG.md"
check "no em dashes in shield's files" sh -c '! grep -rl "—" "$1" --include="*.md" --include="*.mdc" --include="*.toml" --include="*.block" --exclude-dir=.git' _ "$ROOT"

# ---------------------------------------------------------------------------
printf '\n%s passed, %s failed (installer run with: %s)\n' "$PASSED" "$FAILED" "$SH"
[ "$FAILED" = 0 ]
