#!/bin/sh
# Parity check between two copies of shield's installer. Development only: it is not installed.
#
#   sh tests/parity.sh [--skip <group,...>] <old source> <new source>
#
# Runs the same matrix of installs, updates, uninstalls, migrations and refusals
# with each source, then compares every resulting file (content, permissions,
# symlinks), and every command's stdout, stderr and exit code, byte for byte. It
# also fails if either installer changes its own source folder.
# The two sources must report the same VERSION. A TypeScript source needs its
# node_modules (npm ci). Build the old one outside the repository, for example:
#
#   mkdir /tmp/old && git archive b9e9816 | tar -x -C /tmp/old
#
# --skip leaves out groups of scenarios that a source can't run or is meant to
# differ in, and the summary names them:
#   catalogue-sources    scenarios that edit catalogue.ts (needs it on both sides)
#   write-path-folders   folders where a .shield-new file or the manifest should
#                        be written, and --force over a folder at a managed path
#   agent-frontmatter    agent sources without complete frontmatter and text
# Against 0.7.0 or earlier, skip all three.
#
# Not covered: how lines on stdout and stderr interleave (they are recorded
# separately), the role prompt at a real terminal (SHIELD_INTERACTIVE stands in),
# and any platform but macOS: parity has only been shown there.
#
# Paths, and the .shield/backups/<timestamp> names, are normalised before comparing.
# PARITY_KEEP=1 keeps the output folder. TEST_SHELL=dash runs the installers under dash.

set -u

usage() { printf 'usage: sh tests/parity.sh [--skip <group,...>] <old source> <new source>\n' >&2; exit 2; }
GROUPS_KNOWN='catalogue-sources write-path-folders agent-frontmatter'
SKIP=''
add_skip() { # <group,...>
  for g in $(printf '%s' "$1" | tr ',' ' '); do
    case " $GROUPS_KNOWN " in
      *" $g "*) SKIP="${SKIP:+$SKIP }$g" ;;
      *) printf 'unknown group in --skip: %s (choose from: %s)\n' "$g" "$GROUPS_KNOWN" >&2; exit 2 ;;
    esac
  done
}
while [ $# -gt 0 ]; do
  case $1 in
    --skip) [ $# -ge 2 ] || usage; add_skip "$2"; shift 2 ;;
    --skip=*) add_skip "${1#--skip=}"; shift ;;
    -*) usage ;;
    *) break ;;
  esac
done
skipped() { case " $SKIP " in *" $1 "*) return 0 ;; esac; return 1; }
[ $# -eq 2 ] || usage
OLD=$(CDPATH='' cd -- "$1" && pwd) || exit 2
NEW=$(CDPATH='' cd -- "$2" && pwd) || exit 2
SH=${TEST_SHELL:-sh}
OUT=$(CDPATH='' cd -- "$(mktemp -d "${TMPDIR:-/tmp}/shield-parity.XXXXXX")" && pwd)
if [ "${PARITY_KEEP:-}" = 1 ]; then printf 'Output kept in %s\n' "$OUT"; else trap 'rm -rf "$OUT"' EXIT; fi

if [ "$(cat "$OLD/VERSION")" != "$(cat "$NEW/VERSION")" ]; then
  printf 'The two sources report different versions (%s and %s). Set VERSION equal in a scratch copy first.\n' "$(cat "$OLD/VERSION")" "$(cat "$NEW/VERSION")" >&2
  exit 2
fi
if ! skipped catalogue-sources; then
  for side in "$OLD" "$NEW"; do
    if [ ! -f "$side/catalogue.ts" ]; then
      printf '%s has no catalogue.ts. Pass --skip catalogue-sources to compare it.\n' "$side" >&2
      exit 2
    fi
  done
fi

# ---------------------------------------------------------------- helpers
# Everything below runs once per side, with SRC, SIDE, P (projects), LOG and AUX set.

sedi() { # <file> <sed args...>
  f=$1
  shift
  sed "$@" "$f" > "$f.tmp.$$" && cat "$f.tmp.$$" > "$f" && rm -f "$f.tmp.$$"
}
tweak() { if [ -f "$1" ]; then printf '\nMy tweak.\n' >> "$1"; fi; return 0; }
proj() { mkdir -p "$P/$1"; }
hash_of() { if command -v sha256sum >/dev/null 2>&1; then sha256sum "$1" | cut -d ' ' -f 1; else shasum -a 256 "$1" | cut -d ' ' -f 1; fi; }
slug() { printf '%s' "$1" | tr -c 'A-Za-z0-9\n' '-'; }

run() { # <label> <args...>: runs the installer from FROM (default: this side's source) in the folder CWD, recording stdout, stderr and the exit code
  label=$1
  shift
  n=$(($(cat "$LOG/.n" 2>/dev/null || echo 0) + 1))
  printf '%s\n' "$n" > "$LOG/.n"
  id=$(printf '%03d-%s' "$n" "$(slug "$label")")
  (cd "${CWD:-$P}" && env ${EXTRA:-} "$SH" "${FROM:-$SRC}/install.sh" "$@" < "${STDIN:-/dev/null}" > "$LOG/$id.out" 2> "$LOG/$id.err"; echo $? > "$LOG/$id.rc")
}
ins() { # <label> <project> <args...>
  label=$1
  pr=$2
  shift 2
  run "$label" --project "$P/$pr" "$@"
}

copy_src() { # <dest>: a copy of this side's source without history, run folders or packages
  mkdir -p "$1"
  (cd "$SRC" && tar cf - --exclude=.git --exclude=.shield --exclude=node_modules .) | (cd "$1" && tar xf -)
  if [ -d "$SRC/node_modules" ]; then ln -s "$SRC/node_modules" "$1/node_modules"; fi
}
variant() { # <name>: a fresh copy of the source in $AUX/<name>, which is returned in V
  V=$AUX/$1
  copy_src "$V"
}
broken() { # <message>: a scenario doesn't do what it says, so the comparison means nothing
  printf 'parity.sh: %s\n' "$1" >&2
  : > "$OUT/broken"
  exit 2
}
cat_edit() { # <catalogue.ts> <role id> <from> <to>: a sed substitution within that role's entry
  cp "$1" "$AUX/catalogue.before"
  sedi "$1" "/^      id: \"$2\",/,/^    },/s#$3#$4#"
  if cmp -s "$1" "$AUX/catalogue.before"; then broken "editing $2 in catalogue.ts changed nothing: $3"; fi
}
# Sources up to 0.7.0 hold a cursor-readonly line in each agent's frontmatter. A variant whose
# result would depend on it drops it first, so that both sides edit the same text.
drop_readonly() { # <agent source>
  sedi "$1" '/^cursor-readonly: /d'
}
said() { # <text>: the last call's stderr holds the text
  last=$(printf '%03d' "$(cat "$LOG/.n")")
  grep -qF -- "$1" "$LOG/$last"-*.err || broken "call $last didn't write to stderr: $1"
}
source_state() { # <source>: every file, symlink and folder of a source, except history, run folders and packages
  (cd "$1" && find . \( -name .git -o -name .shield -o -name node_modules -o -name .DS_Store \) -prune -o -print | LC_ALL=C sort | while IFS= read -r f; do
    if [ -L "$f" ]; then printf 'link %s -> %s\n' "$f" "$(readlink "$f")"
    elif [ -f "$f" ]; then printf '%s %s %s\n' "$(ls -ld "$f" | cut -c1-10)" "$(cksum < "$f")" "$f"
    else printf 'folder %s\n' "$f"; fi
  done)
}

ROLE_SETS='all delivery architect,developer,reviewer,tester architect,developer,reviewer,tester,product-owner architect,developer,reviewer,tester,product-manager delivery,product-owner
developer,reviewer,tester architect,reviewer,tester architect,designer,reviewer,tester,product-owner architect,designer,developer,tester architect,designer,developer,reviewer
architect,developer architect developer reviewer tester product product-owner architect,product-manager reviewer,tester,product-owner architect,developer,product-owner reviewer,tester'
TOOL_SETS='claude codex cursor codex,cursor claude,codex,cursor'

# ---------------------------------------------------------------- scenarios

scenario_matrix() {
  for set in $ROLE_SETS; do
    for tl in $TOOL_SETS; do
      name=m-$(slug "$set")--$(slug "$tl")
      proj "$name"
      ins "install $name" "$name" --roles "$set" --tools "$tl"
      case $tl in
        claude,codex,cursor)
          ins "update $name" "$name" --update
          ins "dry update $name" "$name" --update --dry-run
          ins "uninstall $name" "$name" --uninstall
          ;;
      esac
    done
    # the default tool set, with the roles given in another order and case
    name=m-default-$(slug "$set")
    proj "$name"
    ins "install $name" "$name" --roles "$set"
  done
  proj m-case
  ins "install uppercase roles" m-case --roles 'Tester,ARCHITECT, developer'
  proj m-eq
  ins "install with = options" m-eq --roles=reviewer,tester --tools=cursor,claude
  proj m-all-groups
  ins "install groups" m-all-groups --roles delivery,product,all
}

scenario_basics() {
  proj fresh
  ins "install" fresh --roles all
  ins "second install is refused" fresh --roles all
  ins "update with nothing new" fresh --update
  ins "dry-run uninstall" fresh --uninstall --dry-run
  proj dry
  ins "dry-run install" dry --roles all --dry-run
  ins "dry-run install, tools" dry --roles delivery --tools codex --dry-run
  ins "dry-run update of nothing" dry --update --dry-run
  ins "dry-run uninstall of nothing" dry --uninstall --dry-run
  ins "uninstall of nothing" dry --uninstall
  ins "update of nothing" dry --update

  proj existing
  printf '# Project rules\n\nUse tabs.\n' > "$P/existing/AGENTS.md"
  printf '# Claude notes\n\nBe concise.\n' > "$P/existing/CLAUDE.md"
  printf 'node_modules/\n.env\n' > "$P/existing/.gitignore"
  mkdir -p "$P/existing/.memory" "$P/existing/.claude/agents" "$P/existing/.claude/skills/other"
  printf 'Real project knowledge.\n' > "$P/existing/.memory/project.md"
  printf -- '---\nname: other\ndescription: x\n---\n' > "$P/existing/.claude/agents/other.md"
  printf 'other skill\n' > "$P/existing/.claude/skills/other/SKILL.md"
  ins "dry-run install into an existing project" existing --roles all --dry-run
  ins "install into an existing project" existing --roles all
  ins "uninstall from an existing project" existing --uninstall
  ins "install again after uninstalling" existing --roles all

  proj fresh-uninstall
  ins "install" fresh-uninstall --roles all
  ins "uninstall from a fresh project" fresh-uninstall --uninstall

  proj history
  ins "install" history --roles all
  mkdir -p "$P/history/.shield/runs/2026-11-16-example"
  printf 'plan\n' > "$P/history/.shield/runs/2026-11-16-example/plan.md"
  ins "uninstall keeps run history" history --uninstall

  proj clash
  mkdir -p "$P/clash/.claude/agents"
  printf 'not shield\n' > "$P/clash/.claude/agents/shield-architect.md"
  ins "install refuses a clash" clash --roles all
  ins "dry-run install with --force over a clash" clash --roles all --force --dry-run
  ins "install --force over a clash" clash --roles all --force
  ins "update --force with nothing to do" clash --update --force

  proj force-clean
  ins "install --force on a clean project" force-clean --roles all --force

  proj kept
  ins "install" kept --roles all
  printf '\nMy tweak.\n' >> "$P/kept/.claude/agents/shield-developer.md"
  ins "uninstall keeps an edited file" kept --uninstall
  proj kept-force
  ins "install" kept-force --roles all
  printf '\nMy tweak.\n' >> "$P/kept-force/.claude/agents/shield-developer.md"
  printf 'stray\n' > "$P/kept-force/.agents/dispatcher.md.shield-new"
  ins "dry-run uninstall --force over an edited file" kept-force --uninstall --force --dry-run
  ins "uninstall --force over an edited file" kept-force --uninstall --force
}

scenario_update() {
  variant v2
  printf '0.2.0\n' > "$V/VERSION"
  printf '\nChanged in 0.2.0.\n' >> "$V/.claude/agents/shield-developer.md"
  printf '\nChanged in 0.2.0.\n' >> "$V/.claude/agents/shield-tester.md"
  rm "$V/.agents/templates/queue.md"
  printf '# New doc\n' > "$V/.agents/new-doc.md"
  V2=$V
  for tl in claude,codex,cursor claude cursor,codex; do
    name=u-$(slug "$tl")
    proj "$name"
    (FROM=; ins "install" "$name" --roles all --tools "$tl")
    tweak "$P/$name/.claude/agents/shield-developer.md"
    tweak "$P/$name/.claude/agents/shield-reviewer.md"
    printf '\nMy tweak.\n' >> "$P/$name/.agents/handoffs.md"
    printf '\nMy tweak.\n' >> "$P/$name/.agents/README.md"
    (FROM=$V2; ins "dry-run update to 0.2.0" "$name" --update --dry-run)
    (FROM=$V2; ins "update to 0.2.0" "$name" --update)
    (FROM=$V2; ins "repeat the update" "$name" --update)
    (FROM=$V2; ins "update --force" "$name" --update --force)
    ins "update back" "$name" --update
    ins "update back, repeated" "$name" --update
  done
  # the new version beside an edited file, then merged
  proj u-merge
  ins "install" u-merge --roles delivery
  printf '\nMy tweak.\n' >> "$P/u-merge/.claude/agents/shield-developer.md"
  (FROM=$V2; ins "update keeps the edit" u-merge --update)
  cp "$P/u-merge/.claude/agents/shield-developer.md.shield-new" "$P/u-merge/.claude/agents/shield-developer.md"
  rm -f "$P/u-merge/.claude/agents/shield-developer.md.shield-new"
  (FROM=$V2; ins "update after merging" u-merge --update)
  ins "uninstall after update" u-merge --uninstall
  # a missing file is restored, and one with no recorded hash is added
  proj u-restore
  ins "install" u-restore --roles all
  rm "$P/u-restore/.agents/handoffs.md" "$P/u-restore/.claude/agents/shield-tester.md"
  ins "update restores missing files" u-restore --update
  sedi "$P/u-restore/.agents/shield.manifest" '/tickets.md$/d'
  ins "update with an entry missing from the manifest" u-restore --update
  sedi "$P/u-restore/.agents/shield.manifest" '/tickets.md$/d'
  printf '\nMy tweak.\n' >> "$P/u-restore/.agents/tickets.md"
  ins "update with an edited file and no recorded hash" u-restore --update
}

scenario_tools() {
  proj tools
  ins "install claude only" tools --roles all --tools claude
  ins "update keeps the tools" tools --update
  ins "switch to cursor,codex" tools --update --tools cursor,codex
  ins "repeat" tools --update
  ins "switch to cursor" tools --update --tools cursor
  ins "unknown tool" tools --update --tools claude,vim
  ins "empty tool list" tools --update --tools ,
  ins "switch to claude" tools --update --tools claude
  ins "switch back to all" tools --update --tools codex,claude,cursor
  proj old-manifest
  ins "install" old-manifest --roles all --tools claude
  grep -v '^# tools: ' "$P/old-manifest/.agents/shield.manifest" > "$AUX/mf" && cp "$AUX/mf" "$P/old-manifest/.agents/shield.manifest"
  ins "update from a manifest without tools" old-manifest --update
  proj old-roles
  ins "install" old-roles --roles all
  grep -v '^# roles: ' "$P/old-roles/.agents/shield.manifest" > "$AUX/mf" && cp "$AUX/mf" "$P/old-roles/.agents/shield.manifest"
  ins "update from a manifest without roles" old-roles --update
  proj tools-claude-md
  printf '# Notes\n' > "$P/tools-claude-md/CLAUDE.md"
  ins "install all tools over a CLAUDE.md" tools-claude-md --roles delivery
  ins "drop claude" tools-claude-md --update --tools codex
  ins "bring claude back" tools-claude-md --update --tools claude,codex
}

scenario_role_tools() {
  proj rt-ref
  ins "install" rt-ref --roles all
  proj rt
  ins "install" rt --roles all
  sedi "$P/rt/.skills/tools.md" \
    -e 's/^| Developer | - |/| Developer | `mcp__storybook__*`, mcp__storybook__docs-list |/' \
    -e 's/^| Reviewer | - |/| Reviewer | mcp__storybook__docs-list, Agent, Write, mcp__*, bad;name |/' \
    -e 's/^| Tester | - |/| Tester | Edit, NotebookEdit, mcp__a__*, mcp__b__*, mcp__a__*, Read |/' \
    -e 's/^| Designer | - |/| Designer | , -, `x y`, mcp__ |/' \
    -e 's/^| Product Owner | - |/| Product Owner | mcp__storybook__docs-show |/'
  ins "dry-run update with role tools" rt --update --dry-run
  ins "update with role tools" rt --update
  ins "repeat the update" rt --update
  printf '\nMy tweak.\n' >> "$P/rt/.claude/agents/shield-developer.md"
  sedi "$P/rt/.skills/tools.md" 's/^| Developer | .*/| Developer | mcp__storybook__docs-show |/'
  ins "table change with an edited agent" rt --update
  sedi "$P/rt/.skills/tools.md" 's/^| Product Owner | .*/| Product Owner | - |/'
  ins "tools taken out" rt --update
  ins "update for one tool" rt --update --tools codex
  ins "update back to claude" rt --update --tools claude
  ins "uninstall with role tools" rt --uninstall
  proj rt-missing
  ins "install" rt-missing --roles architect,developer
  rm "$P/rt-missing/.skills/tools.md"
  ins "update with no tools table" rt-missing --update
}

scenario_blocks() {
  proj sym
  printf '# Rules\n' > "$P/sym/AGENTS.md"
  ln -s AGENTS.md "$P/sym/CLAUDE.md"
  ins "install with CLAUDE.md symlinked" sym --roles all
  ins "uninstall with CLAUDE.md symlinked" sym --uninstall
  proj sym-gi
  ln -s nowhere "$P/sym-gi/.gitignore"
  ins "install with a dangling .gitignore symlink" sym-gi --roles all
  proj imports
  printf '@AGENTS.md\n' > "$P/imports/CLAUDE.md"
  ins "install with a CLAUDE.md that imports" imports --roles all
  ins "uninstall with a CLAUDE.md that imports" imports --uninstall
  proj imports2
  printf '# Mine\n@./AGENTS.md  \nmore\n' > "$P/imports2/CLAUDE.md"
  ins "install with a CLAUDE.md that imports, in the middle" imports2 --roles all
  proj broken
  ins "install" broken --roles all
  grep -v '^<!-- shield:end' "$P/broken/AGENTS.md" > "$AUX/ag" && cp "$AUX/ag" "$P/broken/AGENTS.md"
  ins "update with a missing end marker" broken --update
  ins "uninstall with a missing end marker" broken --uninstall
  proj broken-gi
  ins "install" broken-gi --roles all
  grep -v '^# shield:end' "$P/broken-gi/.gitignore" > "$AUX/ag" && cp "$AUX/ag" "$P/broken-gi/.gitignore"
  ins "update with a missing .gitignore end marker" broken-gi --update
  proj noeol
  printf '# Rules without a final newline' > "$P/noeol/AGENTS.md"
  printf 'dist' > "$P/noeol/.gitignore"
  printf 'x' > "$P/noeol/CLAUDE.md"
  ins "install over files with no final newline" noeol --roles all
  ins "uninstall over files with no final newline" noeol --uninstall
  proj empty-files
  : > "$P/empty-files/AGENTS.md"
  : > "$P/empty-files/.gitignore"
  ins "install over empty files" empty-files --roles all
  ins "uninstall over empty files" empty-files --uninstall
  proj mid
  printf '# Top\n\ntext\n\n' > "$P/mid/AGENTS.md"
  ins "install" mid --roles all
  printf '\nafter the block\n\nmore\n' >> "$P/mid/AGENTS.md"
  printf 'a\n\n\n' > "$P/mid/.gitignore"
  ins "update" mid --update
  sedi "$P/mid/AGENTS.md" 's/^- Work is never.*/- Edited inside the block./'
  sedi "$P/mid/.gitignore" 's/^.shield.$/.shield-edited/'
  ins "update replaces edited blocks" mid --update
  ins "dry-run uninstall" mid --uninstall --dry-run
  ins "uninstall with text after the block" mid --uninstall
  proj blank-after
  printf '   \n\n\t\n' > "$P/blank-after/AGENTS.md"
  ins "install over a file of blank lines" blank-after --roles all
  ins "uninstall over a file of blank lines" blank-after --uninstall
  proj two-blocks
  ins "install" two-blocks --roles all
  cat "$P/two-blocks/AGENTS.md" "$P/two-blocks/AGENTS.md" > "$AUX/ag" && cp "$AUX/ag" "$P/two-blocks/AGENTS.md"
  ins "update with two blocks" two-blocks --update
  ins "uninstall with two blocks" two-blocks --uninstall
  proj git
  (cd "$P/git" && git init -q . > /dev/null 2>&1)
  ins "install into a git repository" git --roles all
  proj nongit
  ins "install outside a git repository" nongit --roles all
  proj "with space"
  ins "install into a path with a space" "with space" --roles reviewer,tester
  ins "uninstall from a path with a space" "with space" --uninstall
}

scenario_paths() {
  proj real
  ln -s real "$P/link"
  ins "install through a symlink" link --roles tester
  proj rel
  (CWD=$P; run "install with a relative path" --project rel/ --roles tester)
  (CWD=$P; run "update with a relative path" --project ./rel/../rel --update)
  proj here
  (CWD=$P/here; run "install with --here" --here --roles reviewer)
  (CWD=$P/here; run "update with --here" --here --update)
  (CWD=$P/here; run "uninstall with --here" --here --uninstall)
  run "install with --project= and a missing target" --project="$P/does-not-exist" --roles all
  ins "install into a folder that does not exist" fresh-file --roles all
  : > "$P/a-file"
  run "install with a file as the target" --project "$P/a-file" --roles all
  run "install into shield's own folder" --project "$SRC" --roles all
  run "install into a subfolder-less trailing slash" --project "$P/real//" --update
}

scenario_cli() {
  (CWD=$P; run "no arguments")
  run "--help" --help
  run "-h" -h
  run "--version" --version
  run "unknown option" --bogus
  run "--project without a path" --project
  run "--tools without a list" --here --tools
  run "--roles without a list" --here --roles
  run "--update and --uninstall" --here --update --uninstall
  run "--uninstall and --update" --here --uninstall --update
  proj cli
  run "help after other options" --project "$P/cli" --roles all --help
  run "version after other options" --project "$P/cli" --version
  run "bad option after a good one" --project "$P/cli" --roles all --nope
  run "tools normalisation" --project "$P/cli" --tools 'codex claude' --roles tester
  run "--tools with only spaces" --project "$P/cli" --tools ' '
  run "unknown tool on install" --project "$P/cli" --tools vim --roles tester
  run "--dry-run --force install" --project "$P/cli" --roles tester --dry-run --force
  run "--tools=" --project "$P/cli" --tools= --roles tester
}

scenario_roles() {
  for set in product reviewer,tester architect developer; do
    proj "only-$(slug "$set")"
    ins "install only $set" "only-$(slug "$set")" --roles "$set"
  done
  proj r-none
  ins "no roles and no terminal" r-none
  ins "no roles and no terminal, dry-run" r-none --dry-run
  ins "empty roles list" r-none --roles ,
  ins "blank roles list" r-none --roles ' '
  ins "unknown role" r-none --roles delivery,cto
  ins "unknown role with odd characters" r-none --roles 'delivery,c$t;o!'
  ins "designer alone" r-none --roles designer
  ins "designer with the developer" r-none --roles designer,developer
  ins "update on a project that isn't installed" r-none --update --roles all
  if ! skipped catalogue-sources; then
    variant rq
    cat_edit "$V/catalogue.ts" product-manager 'requires: \[\],' 'requires: ["product-owner"],'
    (FROM=$V; ins "a role without the role it requires" r-none --roles delivery,product-manager)
    (FROM=$V; ins "two roles missing requirements" r-none --roles product-manager,designer)
    (FROM=$V; ins "requirements met" r-none --roles product,delivery)
    variant rq2
    cat_edit "$V/catalogue.ts" product-manager 'requires: \[\],' 'requires: ["product-owner", "ghost"],'
    (FROM=$V; ins "a requirement that isn't a role" r-none --roles all)
    (FROM=$V; ins "a requirement that isn't a role, product only" r-none --roles product-manager)
  fi

  # the prompt
  proj prompt-delivery
  STDIN=$AUX/in1 ; printf 'delivery\n' > "$STDIN"
  (EXTRA=SHIELD_INTERACTIVE=1; ins "prompt: delivery" prompt-delivery)
  proj prompt-retry
  printf 'bogus\ndesigner\nall\n' > "$STDIN"
  (EXTRA=SHIELD_INTERACTIVE=1; ins "prompt: retries" prompt-retry)
  proj prompt-eof
  (EXTRA=SHIELD_INTERACTIVE=1; STDIN=/dev/null; ins "prompt: end of input" prompt-eof)
  printf 'tester' > "$STDIN"
  proj prompt-noeol
  (EXTRA=SHIELD_INTERACTIVE=1; ins "prompt: answer without a newline" prompt-noeol)
  printf 'bogus' > "$STDIN"
  proj prompt-noeol-bad
  (EXTRA=SHIELD_INTERACTIVE=1; ins "prompt: bad answer without a newline" prompt-noeol-bad)
  printf '\n\n  Tester , DEVELOPER \n' > "$STDIN"
  proj prompt-blank
  (EXTRA=SHIELD_INTERACTIVE=1; ins "prompt: blank lines then an answer" prompt-blank)
  printf 'tester\n' > "$STDIN"
  proj prompt-update
  ins "install" prompt-update --roles delivery
  (EXTRA=SHIELD_INTERACTIVE=1; ins "prompt: update never asks" prompt-update --update)
  proj prompt-dry
  (EXTRA=SHIELD_INTERACTIVE=1; ins "prompt: dry-run" prompt-dry --dry-run)
  proj prompt-given
  (EXTRA=SHIELD_INTERACTIVE=1; ins "prompt: --roles given" prompt-given --roles reviewer)
  STDIN=
}

scenario_update_roles() {
  proj upd-keep
  ins "install five roles" upd-keep --roles architect,developer,reviewer,tester,product-owner
  ins "update keeps them" upd-keep --update
  proj upd-change
  ins "install" upd-change --roles all
  printf '\nMy designer tweak.\n' >> "$P/upd-change/.claude/agents/shield-designer.md"
  printf '\nMy ticket tweak.\n' >> "$P/upd-change/.agents/tickets.md"
  sedi "$P/upd-change/.memory/workflow.md" 's/^- Product Owner: none/- Product Owner: agent/'
  printf -- '- Designer: human\n' >> "$P/upd-change/.memory/workflow.md"
  printf '\nMy note.\n' >> "$P/upd-change/.skills/tools.md"
  ins "dry-run update to fewer roles" upd-change --update --roles architect,developer,reviewer,tester --dry-run
  ins "update to fewer roles" upd-change --update --roles architect,developer,reviewer,tester
  said 'sets Designer: human'
  ins "repeat" upd-change --update
  ins "update to the Product Owner alone" upd-change --update --roles product-owner
  ins "repeat that" upd-change --update
  ins "add roles back" upd-change --update --roles all
  ins "drop one role" upd-change --update --roles architect,designer,developer,reviewer,tester,product-owner
  ins "swap a role" upd-change --update --roles architect,designer,developer,reviewer,tester,product-manager
  ins "update --force to fewer roles" upd-change --update --roles tester --force
  proj upd-product
  ins "install" upd-product --roles all
  ins "update to the Product Owner alone" upd-product --update --roles product-owner
  ins "repeat" upd-product --update
  ins "restore every role" upd-product --update --roles all
  proj upd-tamper
  ins "install" upd-tamper --roles all
  sedi "$P/upd-tamper/.agents/shield.manifest" 's/^# roles: .*/# roles: architect bogus/'
  ins "update with an unknown recorded role" upd-tamper --update
  sedi "$P/upd-tamper/.agents/shield.manifest" 's/^# roles: .*/# roles: designer/'
  ins "update with recorded roles that miss a requirement" upd-tamper --update
  ins "update with --roles after a bad record" upd-tamper --update --roles tester
  proj upd-tamper2
  ins "install" upd-tamper2 --roles all
  sedi "$P/upd-tamper2/.agents/shield.manifest" -e 's/^# roles: .*/# roles: /'
  ins "update with an empty recorded roles line" upd-tamper2 --update
  sedi "$P/upd-tamper2/.agents/shield.manifest" -e '1s/.*/not a header/'
  ins "update with no version header" upd-tamper2 --update
  ins "uninstall with no version header" upd-tamper2 --uninstall
  proj upd-tamper3
  ins "install" upd-tamper3 --roles all
  sedi "$P/upd-tamper3/.agents/shield.manifest" -e 's/^[0-9a-f]*  \.agents\/handoffs.md$/deadbeef  .agents\/handoffs.md/'
  printf 'garbage line\n\n  \nonlyone\n' >> "$P/upd-tamper3/.agents/shield.manifest"
  ins "update with a wrong recorded hash and odd lines" upd-tamper3 --update
  ins "uninstall" upd-tamper3 --uninstall
  proj upd-tamper4
  ins "install" upd-tamper4 --roles all
  printf 'abc  .agents/ghost.md\n' >> "$P/upd-tamper4/.agents/shield.manifest"
  printf 'mine\n' > "$P/upd-tamper4/.agents/ghost.md"
  ins "update with an unrecognised file in the manifest" upd-tamper4 --update
  ins "uninstall with an unrecognised file in the manifest" upd-tamper4 --uninstall
}

old_layout() { # <project>: turns a fresh install into what 0.5.0 left behind
  pr=$1
  add_old() { # <path> <text>
    mkdir -p "$(dirname "$P/$pr/$1")"
    printf '%s\n' "$2" > "$P/$pr/$1"
    printf '%s  %s\n' "$(hash_of "$P/$pr/$1")" "$1" >> "$P/$pr/.agents/shield.manifest"
  }
  for r in architect designer developer reviewer tester product-owner product-manager; do add_old ".agents/$r.md" "# Old $r"; done
  add_old .claude/skills/shield/mechanics.md "old mechanics"
  add_old .codex/shield-mechanics.md "old mechanics"
  add_old .cursor/rules/shield-mechanics.mdc "old mechanics"
  sedi "$P/$pr/.agents/shield.manifest" '1s/.*/# shield 0.5.0/'
}

scenario_migrate() {
  proj migrate
  ins "install" migrate --roles all
  old_layout migrate
  printf '\nMy designer tweak.\n' >> "$P/migrate/.agents/designer.md"
  ins "dry-run update from 0.5.0" migrate --update --dry-run
  ins "update from 0.5.0" migrate --update
  ins "repeat" migrate --update
  proj migrate-fewer
  ins "install" migrate-fewer --roles delivery
  old_layout migrate-fewer
  ins "update from 0.5.0, for fewer roles" migrate-fewer --update --roles reviewer,tester
  proj migrate-tools
  ins "install" migrate-tools --roles all --tools cursor
  old_layout migrate-tools
  printf '\nMine.\n' >> "$P/migrate-tools/.claude/skills/shield/mechanics.md"
  printf '\nMine.\n' >> "$P/migrate-tools/.cursor/rules/shield-mechanics.mdc"
  printf '\nMine.\n' >> "$P/migrate-tools/.agents/reviewer.md"
  ins "update from 0.5.0 with edited mechanics files" migrate-tools --update
  ins "repeat" migrate-tools --update
  ins "uninstall" migrate-tools --uninstall

  proj migrate-edited
  ins "install" migrate-edited --roles all
  old_layout migrate-edited
  A=.claude/agents/shield-architect.md
  printf -- '---\nname: shield-architect\ndescription: Old.\ntools: Read\nmodel: opus\n---\n\nRead `.agents/architect.md` and `.agents/handoffs.md`.\n' > "$P/migrate-edited/$A"
  awk -v p="$A" -v h="$(hash_of "$P/migrate-edited/$A")" '/^#/ { print; next } $2 == p { printf "%s  %s\n", h, p; next } { print }' "$P/migrate-edited/.agents/shield.manifest" > "$AUX/mf" && cp "$AUX/mf" "$P/migrate-edited/.agents/shield.manifest"
  printf '\nMy tweak.\n' >> "$P/migrate-edited/$A"
  ins "update with an edited old agent" migrate-edited --update
  ins "repeat" migrate-edited --update
  cp -R "$P/migrate-edited" "$P/migrate-uninstall"
  cp -R "$P/migrate-edited" "$P/migrate-edited-force"
  ins "uninstall while the old file is carried" migrate-uninstall --uninstall
  ins "uninstall --force while the old file is carried" migrate-edited-force --uninstall --force
  cp "$P/migrate-edited/$A.shield-new" "$P/migrate-edited/$A"
  rm -f "$P/migrate-edited/$A.shield-new"
  ins "update after merging" migrate-edited --update
  ins "repeat after merging" migrate-edited --update
  cp -R "$P/migrate-edited" "$P/migrate-force"
  ins "update --force" migrate-force --update --force
  # an edited agent that is not the old one, still naming a role file
  proj migrate-two
  ins "install" migrate-two --roles all
  old_layout migrate-two
  printf '\nSee `.agents/tester.md` and .agents/reviewer.md.\n' >> "$P/migrate-two/.claude/agents/shield-developer.md"
  printf '\nMine\n' >> "$P/migrate-two/.agents/tester.md"
  ins "update with two carried files" migrate-two --update
  ins "repeat" migrate-two --update
}

scenario_bad_sources() {
  proj bs
  # marker errors, appended to a shared doc
  i=0
  for text in '<!-- role: architect -->' '<!-- /role -->' '<!-- role: cto -->
x
<!-- /role -->' '<!-- role:  -->
x
<!-- /role -->' '<!-- role: ! -->
x
<!-- /role -->' '<!-- role: !architect|tester -->
x
<!-- /role -->' '<!-- role architect -->' 'text <!-- /role --> more' '<!-- role: architect|tester -->
x
<!-- /role -->' '<!-- role: !architect !tester -->
x
<!-- /role -->' '<!-- role: designer -->
<!-- role bad -->
<!-- /role -->' '<!-- role: designer -->
<!-- role: cto -->
<!-- /role -->
<!-- /role -->' '<!-- role: designer -->
<!-- role: tester -->
y
<!-- /role -->' '<!-- role: Architect -->
upper
<!-- /role -->' '<!--  role: architect -->'; do
    i=$((i + 1))
    variant "marker$i"
    printf '\n%s\n' "$text" >> "$V/.agents/README.md"
    (FROM=$V; ins "marker error $i, architect and tester" bs --roles architect,tester --dry-run)
    (FROM=$V; ins "marker error $i, all" bs --roles all --dry-run)
    (FROM=$V; ins "marker error $i, developer" bs --roles developer --dry-run)
    rm -rf "$V"
  done
  # marker errors in the other kinds of source file
  variant marker-agent
  drop_readonly "$V/.claude/agents/shield-tester.md"
  printf '\n<!-- role: cto -->\n' >> "$V/.claude/agents/shield-tester.md"
  (FROM=$V; ins "marker error in an agent" bs --roles tester --dry-run)
  (FROM=$V; ins "marker error in an agent that isn't installed" bs --roles developer --dry-run)
  variant marker-skill
  printf '\n<!-- /role -->\n' >> "$V/.claude/skills/shield-plan/SKILL.md"
  (FROM=$V; ins "marker error in a skill" bs --roles developer --dry-run)
  (FROM=$V; ins "marker error in a skill, claude only" bs --roles developer --tools claude --dry-run)
  variant marker-seed
  printf '\n<!-- role: cto -->\n' >> "$V/.memory/project.md"
  (FROM=$V; ins "marker error in a seed" bs --roles developer --dry-run)
  variant marker-dispatcher
  sedi "$V/.agents/dispatcher.md" 's/^<!-- role: designer -->$/<!-- role: ! -->/'
  (FROM=$V; ins "a marker with a bare !" bs --roles architect,developer,reviewer,tester)

  # tables and blank lines
  variant tables
  printf '# Table test\n\n| Item | Architect | Developer | Product Owner |\n|---|---|---|---|\n| one | a | d | p |\n| Developer | x | y | z |\n| Product Owner | q | r | s |\n|  Designer  | 1 | 2 | 3 |\n| Product Manager | 1 | 2 | 3 |\n\ntext\n\n\n  | indented | Reviewer |\n  | --- | --- |\n  | x | y |\n| Designer | Reviewer |\n|---|---|\n| Tester | x |\n\n\n\nend\n<!-- role: tester -->\nt only\n\n\n\n<!-- /role -->\n\n\n<!-- role: !tester -->\nnot t\n<!-- /role -->\n\n\nlast line without newline' > "$V/.agents/table-test.md"
  printf '| not a table | Architect\n|\n| |\n|| Tester |\n| tester |\n| Role Name | Tester |\n| Role-Name | x |\n| Product-Owner | x |\n\n' >> "$V/.agents/table-test.md"
  printf '  \n\t\n \n' >> "$V/.agents/table-test.md"
  printf 'a\r\nb\r\n\r\n\r\nc\r\n' > "$V/.agents/crlf-test.md"
  for set in all architect tester developer,reviewer product delivery,product-owner reviewer,tester,architect; do
    (FROM=$V; ins "tables $set" "tables-$(slug "$set")" --roles "$set" --dry-run)
    proj "tables-$(slug "$set")"
    (FROM=$V; ins "tables $set, real" "tables-$(slug "$set")" --roles "$set")
  done

  # nested markers
  variant nest
  printf '# Nest test\n\nbefore\n<!-- role: architect -->\nouter\n<!-- role: !tester -->\ninner\n<!-- /role -->\nafter inner\n<!-- /role -->\nafter all\n' > "$V/.agents/nest-test.md"
  for set in architect architect,tester tester developer; do
    proj "nest-$(slug "$set")"
    (FROM=$V; ins "nested markers $set" "nest-$(slug "$set")" --roles "$set")
  done
  printf '# Nest test\n\nbefore\n<!-- role: architect -->\nouter\n<!-- role: !tester -->\ninner\n<!-- /role -->\n' > "$V/.agents/nest-test.md"
  (FROM=$V; ins "an unclosed inner block" bs --roles architect,tester)
  printf '# Nest test\n<!-- /role -->\n' > "$V/.agents/nest-test.md"
  (FROM=$V; ins "an extra closing marker" bs --roles architect,tester)

  # generated agents
  variant quote
  printf "\nA stray ''' here.\n" >> "$V/.claude/agents/shield-developer.md"
  (FROM=$V; ins "three single quotes" bs --roles architect,developer)
  (FROM=$V; ins "three single quotes, Claude Code only" bs --roles architect,developer --tools claude)
  (FROM=$V; ins "three single quotes, role not installed" bs --roles architect,tester)
  variant quote-filtered
  printf "\n<!-- role: designer -->\nA stray ''' here.\n<!-- /role -->\n" >> "$V/.claude/agents/shield-developer.md"
  (FROM=$V; ins "three single quotes in a dropped block" bs --roles developer)
  (FROM=$V; ins "three single quotes in a kept block" bs --roles architect,designer,developer)
  variant desc
  sedi "$V/.claude/agents/shield-developer.md" 's/^description: .*/description: A "quoted" \\ back\\slash description with `ticks` and a | pipe./'
  proj bs-desc
  (FROM=$V; ins "description escaping" bs-desc --roles developer)
  variant fm2
  drop_readonly "$V/.claude/agents/shield-developer.md"
  awk '{ print } /^color:/ { print "---"; print "extra: 1"; print "---" }' "$V/.claude/agents/shield-developer.md" > "$AUX.fm2" && cp "$AUX.fm2" "$V/.claude/agents/shield-developer.md"
  proj bs-fm2
  (FROM=$V; ins "an agent with a second frontmatter fence" bs-fm2 --roles developer --tools claude,codex)
  variant tools-dup
  sedi "$V/.claude/agents/shield-developer.md" 's/^tools: .*/tools: Read,Edit,  Write,Read , Bash/'
  proj bs-tools
  ins "install" bs-tools --roles developer
  sedi "$P/bs-tools/.skills/tools.md" 's/^| Developer | - |/| Developer | Read, Bash, mcp__a__b |/'
  (FROM=$V; ins "install over a source with an odd tools line" bs-tools --update)

  # missing pieces
  variant no-dispatcher
  rm "$V/.agents/dispatcher.md"
  (FROM=$V; ins "no dispatcher" bs --roles all)
  variant no-agent
  rm "$V/.claude/agents/shield-tester.md"
  (FROM=$V; ins "no agent source" bs --roles all)
  (FROM=$V; ins "no agent source, not asked for" bs --roles reviewer)
  variant no-mech
  rm "$V/.codex/shield-mechanics.md"
  (FROM=$V; ins "no Codex mechanics" bs --roles all)
  (FROM=$V; ins "no Codex mechanics, claude only" bs --roles all --tools claude --dry-run)
  variant no-mech2
  rm "$V/.cursor/shield-mechanics.md"
  (FROM=$V; ins "no Cursor mechanics" bs --roles all --tools cursor)
  variant mech2
  printf '<!-- mechanics -->\n<!-- /mechanics -->\n' >> "$V/.claude/skills/shield-plan/SKILL.md"
  (FROM=$V; ins "two mechanics blocks" bs --roles all)
  variant mech3
  sedi "$V/.claude/skills/shield-plan/SKILL.md" '/^<!-- \/mechanics -->$/d'
  (FROM=$V; ins "an unclosed mechanics block" bs --roles all)
  variant mech4
  sedi "$V/.claude/skills/shield-plan/SKILL.md" '/^<!-- mechanics -->$/d; /^<!-- \/mechanics -->$/d'
  (FROM=$V; ins "no mechanics block" bs --roles all)
  variant no-skill
  rm -r "$V/.claude/skills/shield-init"
  proj bs-noskill
  (FROM=$V; ins "a skill removed" bs-noskill --roles all)
  (FROM=$V; ins "a skill removed, update" bs-noskill --update)
  variant no-version
  rm "$V/VERSION"
  (FROM=$V; run "no VERSION, version" --version)
  (FROM=$V; ins "no VERSION" bs --roles tester --dry-run)
  variant extra-docs
  printf '# Extra\n' > "$V/.agents/templates/extra.md"
  printf '# Odd\n' > "$V/.agents/sub dir.md"
  mkdir -p "$V/.agents/deep/er"
  printf '# Deep\n' > "$V/.agents/deep/er/Z.md"
  printf '# Deep\n' > "$V/.agents/deep/a.md"
  printf 'x\n' > "$V/.agents/notes.txt"
  printf 'x\n' > "$V/.agents/.hidden.md"
  proj bs-extra
  (FROM=$V; ins "extra documents" bs-extra --roles tester)
  ins "update back" bs-extra --update
  variant extra-skill
  mkdir -p "$V/.claude/skills/shield-extra" "$V/.claude/skills/other" "$V/.claude/skills/shieldx"
  printf -- '---\nname: shield-extra\n---\n<!-- mechanics -->\n<!-- /mechanics -->\nbody\n' > "$V/.claude/skills/shield-extra/SKILL.md"
  printf -- '---\nname: shieldx\nargument-hint: x\n---\n<!-- mechanics -->\n<!-- /mechanics -->\nbody\n' > "$V/.claude/skills/shieldx/SKILL.md"
  printf 'x\n' > "$V/.claude/skills/other/SKILL.md"
  printf 'x\n' > "$V/.claude/skills/shield-extra/other.md"
  proj bs-extraskill
  (FROM=$V; ins "extra skills" bs-extraskill --roles tester)
  ins "update back" bs-extraskill --update
}

scenario_catalogue_sources() { # bad and unusual values in catalogue.ts
  proj cs
  dev_model() { # <name> <from> <to>: a variant with one edit to the Developer's entry
    variant "$1"
    cat_edit "$V/catalogue.ts" developer "$2" "$3"
  }
  CURSOR='cursor: { model: "claude-sonnet-5-5" }'
  CODEX_MODEL='codex: { model: "gpt-6.2-sol"'
  CODEX_EFFORT='\(codex: { model: "gpt-6.2-sol", effort: \)"medium"'
  dev_model models-empty "$CURSOR" 'cursor: { model: "" }'
  (FROM=$V; ins "an empty Cursor model" cs --roles architect,developer)
  (FROM=$V; ins "an empty Cursor model, other tools" cs --roles architect,developer --tools claude,codex)
  (FROM=$V; ins "an empty Cursor model, role not installed" cs --roles architect)
  dev_model models-codex "$CODEX_MODEL" 'codex: { model: "gpt 6;x"'
  (FROM=$V; ins "a bad Codex model" cs --roles developer --tools codex)
  dev_model models-effort "$CODEX_EFFORT" '\1"me\\"dium"'
  (FROM=$V; ins "a bad Codex effort" cs --roles developer --tools codex)
  dev_model models-effort2 "$CODEX_EFFORT" '\1""'
  (FROM=$V; ins "an empty Codex effort" cs --roles developer --tools codex)
  dev_model models-effort3 "$CODEX_EFFORT" '\1"-"'
  (FROM=$V; ins "a dash Codex effort" cs --roles developer)
  dev_model models-no-effort '\(codex: { model: "gpt-6.2-sol"\), effort: "medium"' '\1'
  proj cs-no-effort
  (FROM=$V; ins "no Codex effort, real" cs-no-effort --roles developer)
  dev_model models-chars "$CURSOR" 'cursor: { model: "a[b]c.d_e:f=g/h-i" }'
  proj cs-chars
  (FROM=$V; ins "model characters that are allowed" cs-chars --roles developer)
  dev_model models-chars2 "$CURSOR" 'cursor: { model: "a\\\\b" }'
  (FROM=$V; ins "a backslash in a model" cs --roles developer)
  dev_model models-chars3 "$CURSOR" 'cursor: { model: "a$b" }'
  (FROM=$V; ins "a dollar sign in a model" cs --roles developer)
  dev_model models-missing 'models: {' 'nomodels: {'
  (FROM=$V; ins "no models for a role" cs --roles developer)
  (FROM=$V; ins "no models for a role, Claude Code only" cs --roles developer --tools claude)
  dev_model readonly 'cursorReadonly: false,' 'cursorReadonly: "maybe",'
  (FROM=$V; ins "a bad cursorReadonly" cs --roles developer)
  (FROM=$V; ins "a bad cursorReadonly, other tools" cs --roles developer --tools codex,claude)
  dev_model readonly2 'cursorReadonly: false,' ''
  (FROM=$V; ins "no cursorReadonly" cs --roles developer)
  variant no-catalogue
  mv "$V/catalogue.ts" "$AUX/catalogue.gone"
  (FROM=$V; ins "no role catalogue" cs --roles all)
  (FROM=$V; run "no role catalogue, help" --help)
  variant cat-bad
  cat_edit "$V/catalogue.ts" tester 'job: ' 'jobb: '
  (FROM=$V; ins "a malformed catalogue entry" cs --roles all)
  variant cat-bad2
  cat_edit "$V/catalogue.ts" tester 'group: "delivery"' 'group: "Delivery Group"'
  (FROM=$V; ins "a bad group" cs --roles all)
  variant cat-bad4
  cat_edit "$V/catalogue.ts" tester 'job: ".*",' 'job: "",'
  (FROM=$V; ins "an empty job" cs --roles all)
  variant cat-empty
  printf 'export const catalogue = { groups: [], roles: [] };\n' > "$V/catalogue.ts"
  (FROM=$V; ins "a catalogue with no roles" cs --roles all)
  variant cat-dup
  cat_edit "$V/catalogue.ts" developer 'name: "Developer"' 'name: "Tester"'
  cat_edit "$V/catalogue.ts" developer 'id: "developer"' 'id: "tester"'
  (FROM=$V; ins "a duplicate role" cs --roles tester)
  variant cat-order
  cat_edit "$V/catalogue.ts" designer 'requires: \["architect"\]' 'requires: ["zz-architect"]'
  cat_edit "$V/catalogue.ts" architect 'name: "Architect"' 'name: "ZZ-Architect"'
  cat_edit "$V/catalogue.ts" architect 'id: "architect"' 'id: "zz-architect"'
  (FROM=$V; ins "an unknown role in the catalogue only" cs --roles tester)
}

scenario_agent_frontmatter() { # agent sources that would give agents without a description or instructions
  proj af
  A=.claude/agents/shield-developer.md
  refused() { # <name> <sed script>: a variant with the Developer's source edited, refused for each tool
    variant "$1"
    cp "$V/$A" "$AUX/agent.before"
    sedi "$V/$A" "$2"
    if cmp -s "$V/$A" "$AUX/agent.before"; then broken "editing the Developer's source changed nothing: $2"; fi
    for tl in claude codex cursor; do
      (FROM=$V; ins "$1, $tl" af --roles developer --tools "$tl")
      said "$A needs frontmatter"
    done
  }
  refused af-no-opening '1d'
  refused af-no-closing '2,/^---$/{/^---$/d;}'
  refused af-no-name '/^name: /d'
  refused af-no-description '/^description: /d'
  refused af-no-body '/^color: /{n;q;}'
}

folder_at() { # <project> <path>: a folder, holding a file, where there is a file or nothing
  mkdir -p "$(dirname "$P/$1/$2")"
  if [ -f "$P/$1/$2" ]; then mv "$P/$1/$2" "$AUX/displaced"; fi
  mkdir "$P/$1/$2"
  printf 'mine\n' > "$P/$1/$2/mine"
}

scenario_write_path_folders() { # needs the 0.2.0 copy that scenario_update builds
  A=.claude/agents/shield-developer.md
  proj wf-manifest
  folder_at wf-manifest .agents/shield.manifest
  ins "dry-run install with a folder at the manifest" wf-manifest --roles all --dry-run
  ins "install with a folder at the manifest" wf-manifest --roles all
  said "shield can't write a file where there is a folder:"
  ins "install --force with a folder at the manifest" wf-manifest --roles all --force
  proj wf-new
  ins "install" wf-new --roles all
  printf '\nMy tweak.\n' >> "$P/wf-new/$A"
  folder_at wf-new "$A.shield-new"
  ins "update that wouldn't write the .shield-new" wf-new --update
  (FROM=$V2; ins "dry-run update with a folder at a .shield-new" wf-new --update --dry-run)
  (FROM=$V2; ins "update with a folder at a .shield-new" wf-new --update)
  said "shield can't write a file where there is a folder:"
  (FROM=$V2; ins "update --force with a folder at an unneeded .shield-new" wf-new --update --force)
  proj wf-force
  folder_at wf-force "$A"
  folder_at wf-force .claude/skills/shield/SKILL.md
  ins "dry-run install --force over folders at managed paths" wf-force --roles all --force --dry-run
  ins "install --force over folders at managed paths" wf-force --roles all --force
  said "shield can't write a file where there is a folder:"
  proj wf-force-update
  ins "install" wf-force-update --roles all
  folder_at wf-force-update "$A"
  (FROM=$V2; ins "dry-run update --force over a folder at a managed path" wf-force-update --update --force --dry-run)
  (FROM=$V2; ins "update --force over a folder at a managed path" wf-force-update --update --force)
  said "shield can't write a file where there is a folder:"
}

# Targets outside the projects are kept in the compared side folder, and reached by
# relative links, so that both sides hold the same link text.
scenario_faulty_files() { # needs the 0.2.0 copy that scenario_update builds
  A=.claude/agents/shield-developer.md
  UP=../../../../outside # from <side>/p/<project>/.claude/agents to <side>/outside
  linked() { # <name>: puts a symlink to a file outside the project at its Developer agent
    mkdir -p "$P/$1/.claude/agents"
    printf 'mine\n' > "$P/../outside/$1.md"
    ln -sf "$UP/$1.md" "$P/$1/$A"
  }
  linked ff-force
  ins "install over a symlink to a file outside" ff-force --roles all
  ins "dry-run install --force over a symlink to a file outside" ff-force --roles all --force --dry-run
  ins "install --force over a symlink to a file outside" ff-force --roles all --force
  (FROM=$V2; ins "update through the symlink" ff-force --update)
  ins "uninstall over the symlink" ff-force --uninstall
  proj ff-update
  ins "install" ff-update --roles all
  linked ff-update
  (FROM=$V2; ins "update over a symlink to an edited file outside" ff-update --update)
  (FROM=$V2; ins "update --force over a symlink to a file outside" ff-update --update --force)
  proj ff-uninstall
  ins "install" ff-uninstall --roles all
  linked ff-uninstall
  ins "uninstall over a symlink to a file outside" ff-uninstall --uninstall
  ins "install again over it" ff-uninstall --roles all
  proj ff-uninstall-force
  ins "install" ff-uninstall-force --roles all
  linked ff-uninstall-force
  ins "uninstall --force over a symlink to a file outside" ff-uninstall-force --uninstall --force

  proj ff-seed
  mkdir -p "$P/ff-seed/.memory"
  ln -s ../../../outside/no-such-seed.md "$P/ff-seed/.memory/project.md"
  ins "install with a dangling seed symlink" ff-seed --roles all
  said 'symlinks that point to nothing'
  ins "install --force with a dangling seed symlink" ff-seed --roles all --force
  proj ff-seed-update
  ins "install" ff-seed-update --roles all
  ln -sf ../../../outside/no-such-seed.md "$P/ff-seed-update/.memory/project.md"
  (FROM=$V2; ins "update with a dangling seed symlink" ff-seed-update --update)
  said 'symlinks that point to nothing'
  ins "uninstall with a dangling seed symlink" ff-seed-update --uninstall

  if [ "$(id -u)" != 0 ]; then # permissions don't stop root from reading a file
    proj ff-unreadable
    ins "install" ff-unreadable --roles all
    chmod 000 "$P/ff-unreadable/$A"
    ins "update with an unreadable file and nothing new" ff-unreadable --update
    said "couldn't read $A (permission denied)"
    (FROM=$V2; ins "dry-run update with an unreadable file" ff-unreadable --update --dry-run)
    (FROM=$V2; ins "update with an unreadable file" ff-unreadable --update)
    ins "uninstall with an unreadable file" ff-unreadable --uninstall
    chmod 644 "$P/ff-unreadable/$A" # so that it can be compared
  fi

  proj ff-folder
  folder_at ff-folder "$A"
  ins "install over a folder at a managed path" ff-folder --roles all
  proj ff-folder-update
  ins "install" ff-folder-update --roles all
  folder_at ff-folder-update "$A"
  ins "update over a folder with nothing new" ff-folder-update --update
  said "couldn't read $A (it's a folder)"
  (FROM=$V2; ins "update over a folder at a managed path" ff-folder-update --update)
  ins "uninstall over a folder at a managed path" ff-folder-update --uninstall
}

scenario_modes() {
  # file permissions: new files take the default, edited targets keep theirs
  proj perms
  ins "install" perms --roles delivery
  chmod 755 "$P/perms/.agents/dispatcher.md" "$P/perms/AGENTS.md"
  chmod 600 "$P/perms/.claude/agents/shield-tester.md"
  printf '\nMy tweak.\n' >> "$P/perms/.agents/README.md"
  chmod 640 "$P/perms/.agents/README.md"
  (FROM=$V2; ins "update with odd permissions" perms --update)
  ins "update back with odd permissions" perms --update
  ins "update --force with odd permissions" perms --update --force --roles tester
  sedi "$P/perms/AGENTS.md" 's/^- Work is never.*/- x/'
  ins "block replaced in a file with odd permissions" perms --update
  chmod 600 "$P/perms/.gitignore" "$P/perms/CLAUDE.md"
  ins "uninstall with odd permissions" perms --uninstall --force
}

# ---------------------------------------------------------------- run

modes() { # lists permissions and symlinks, so they are compared too
  (cd "$1" && find . -name .git -prune -o \( -type f -o -type l \) -print | LC_ALL=C sort | while IFS= read -r f; do
    if [ -L "$f" ]; then printf 'link %s -> %s\n' "$f" "$(readlink "$f")"; else printf '%s %s\n' "$(ls -ld "$f" | cut -c1-10)" "$f"; fi
  done)
}

run_side() { # <side> <source>
  SIDE=$1
  SRC=$2
  P=$OUT/$SIDE/p
  LOG=$OUT/$SIDE/log
  AUX=$OUT/$SIDE-aux
  mkdir -p "$P" "$LOG" "$AUX" "$OUT/$SIDE/modes" "$OUT/$SIDE/outside"
  scenario_basics
  scenario_update
  scenario_tools
  scenario_role_tools
  scenario_blocks
  scenario_paths
  scenario_cli
  scenario_roles
  scenario_update_roles
  scenario_migrate
  scenario_bad_sources
  if ! skipped catalogue-sources; then scenario_catalogue_sources; fi
  if ! skipped write-path-folders; then scenario_write_path_folders; fi
  if ! skipped agent-frontmatter; then scenario_agent_frontmatter; fi
  scenario_faulty_files
  scenario_modes
  # normalise what legitimately differs between the two runs
  for d in "$P"/*; do
    [ -d "$d/.shield/backups" ] || continue
    i=0
    for b in $(ls -1 "$d/.shield/backups"); do
      i=$((i + 1))
      mv "$d/.shield/backups/$b" "$d/.shield/backups/T$i"
    done
  done
  for f in "$LOG"/*; do
    sed -E -e "s|$AUX|<AUX>|g" -e "s|$SRC|<SRC>|g" -e "s|$OUT/$SIDE|<SIDE>|g" -e 's/[0-9]{8}-[0-9]{6}/<STAMP>/g' "$f" > "$f.n" && mv "$f.n" "$f"
  done
  for d in "$P"/* "$OUT/$SIDE/outside"; do if [ -d "$d" ]; then modes "$d" > "$OUT/$SIDE/modes/$(basename "$d")"; fi; done
  mv "$LOG/.n" "$OUT/$SIDE/count"
}

# the matrix is the slow part, so it gets its own folders and runs beside the rest
run_matrix_side() { # <side> <source>
  SIDE=$1
  SRC=$2
  P=$OUT/$SIDE-m/p
  LOG=$OUT/$SIDE-m/log
  AUX=$OUT/$SIDE-m-aux
  mkdir -p "$P" "$LOG" "$AUX" "$OUT/$SIDE-m/modes"
  scenario_matrix
  for f in "$LOG"/*; do
    sed -E -e "s|$AUX|<AUX>|g" -e "s|$SRC|<SRC>|g" -e "s|$OUT/$SIDE-m|<SIDE>|g" -e 's/[0-9]{8}-[0-9]{6}/<STAMP>/g' "$f" > "$f.n" && mv "$f.n" "$f"
  done
  for d in "$P"/*; do if [ -d "$d" ]; then modes "$d" > "$OUT/$SIDE-m/modes/$(basename "$d")"; fi; done
  mv "$LOG/.n" "$OUT/$SIDE-m/count"
}

# scenario_modes needs the 0.2.0 copy that scenario_update builds
V2=''

source_state "$OLD" > "$OUT/source-old"
source_state "$NEW" > "$OUT/source-new"

printf 'Running the matrix with both installers (this takes a few minutes)...\n'
( run_side old "$OLD" ) &
( run_side new "$NEW" ) &
( run_matrix_side old "$OLD" ) &
( run_matrix_side new "$NEW" ) &
wait
[ ! -e "$OUT/broken" ] || { printf 'Parity: NOT COMPARED, a scenario is broken (see above).\n' >&2; exit 2; }

total=0
status=0
changed=0
for side in old new; do
  if [ "$side" = old ]; then src=$OLD; else src=$NEW; fi
  source_state "$src" > "$OUT/source-$side.after"
  if ! diff "$OUT/source-$side" "$OUT/source-$side.after" > "$OUT/source-$side.diff"; then
    status=1
    changed=1
    printf 'The source folder of the %s installer changed during the run (%s):\n' "$side" "$src"
    head -n 40 "$OUT/source-$side.diff"
  fi
done
for part in '' -m; do
  a=$(cat "$OUT/old$part/count" 2>/dev/null || echo 0)
  b=$(cat "$OUT/new$part/count" 2>/dev/null || echo 0)
  total=$((total + a))
  if [ "$a" != "$b" ] || [ "$a" = 0 ]; then
    printf 'The two runs made a different number of calls (%s and %s).\n' "$a" "$b"
    status=1
  fi
  if ! diff -r "$OUT/old$part" "$OUT/new$part" > "$OUT/diff$part.txt" 2>&1; then
    status=1
    printf 'DIFFERENCES%s:\n' "$part"
    head -n 150 "$OUT/diff$part.txt"
  fi
done

files=$(find "$OUT/old" "$OUT/old-m" -type f | wc -l | tr -d ' ')
fails=$(cat "$OUT"/old/log/*.rc "$OUT"/old-m/log/*.rc | grep -vc '^0$')
printf '%s installer calls per side, %s files compared per side, %s of the calls exited non-zero.\n' "$total" "$files" "$fails"
if [ "$changed" = 0 ]; then printf 'Neither source folder changed.\n'; fi
printf 'Skipped groups: %s.\n' "${SKIP:-none}"
if [ "$status" = 0 ]; then
  printf 'Parity: no differences in files, permissions, stdout, stderr or exit codes.\n'
else
  printf 'Parity: DIFFERENCES FOUND.\n'
fi
exit "$status"
