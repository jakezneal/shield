#!/bin/sh
# S.H.I.E.L.D installer: install, update or remove shield in a project.
#
# POSIX sh. Run it from a local clone of the shield repository:
#   ./install.sh --project /path/to/project
#
# Safety rules this script keeps:
#   - It only touches files listed in its manifest, plus clearly marked sections
#     of AGENTS.md, CLAUDE.md and .gitignore.
#   - It never overwrites a file it didn't install, or one you've edited, unless
#     you pass --force; originals are then backed up under .shield/backups/.
#   - It never overwrites .memory/, .skills/local.md, .skills/tools.md or .tickets/.
#   - Only the roles you choose are installed, and every installed document is
#     filtered to describe just those roles (see "Role markers" in AGENTS.md).
#   - Each role is one agent file per tool, generated from a single source
#     (.claude/agents/shield-<role>.md here) that holds the role's full text. Each
#     command is one SKILL.md with the steps for the installed tools written in.
#   - Claude Code agents get the extra tools listed in .skills/tools.md; the
#     manifest records the merged file, so a table change isn't a local edit.
#   - Running it twice in a row changes nothing the second time.

set -eu

SRC_DIR=$(CDPATH='' cd -- "$(dirname -- "$0")" && pwd)
VERSION=$(cat "$SRC_DIR/VERSION" 2>/dev/null || printf 'unknown')
MANIFEST=.agents/shield.manifest
SEED_FILES='.skills/local.md .skills/tools.md .memory/project.md .memory/commands.md .memory/decisions.md .memory/pitfalls.md .memory/product.md .memory/workflow.md'
ALL_TOOLS='claude codex cursor'
MD_START='<!-- shield:start'
MD_END='<!-- shield:end'
GI_START='# shield:start'
GI_END='# shield:end'

MODE=install
TARGET=''
DRY_RUN=0
FORCE=0
TOOLS=''
ROLES=''
ROLES_ARG=''
ROLES_GIVEN=0
STAMP=$(date +%Y%m%d-%H%M%S)
CHANGES=0
KEPT_EDITS=0

usage() {
  cat <<EOF
S.H.I.E.L.D installer $VERSION

Usage:
  install.sh --project <path> [options]
  install.sh --here [options]

Modes (default: install):
  --update      Update an existing installation. Files you've edited are kept,
                and the new version is written beside them as <file>.shield-new.
                Also applies .skills/tools.md to the Claude Code agents.
  --uninstall   Remove shield's files and marked sections. Keeps .memory/,
                .skills/local.md, .skills/tools.md and .shield/ (run history).

Options:
  --roles <list> Which roles to install, comma-separated: role names, a group
                (delivery, product) or all. Asked for when it isn't given on a
                fresh install. Any set is accepted if each role's requirements
                are met. Updates keep the roles chosen last time.
  --tools <list> Which tools to install adapters for, comma-separated, from
                claude, codex and cursor. Default: all three on install, and
                the tools chosen last time on update.
  --dry-run     Show what would change, without changing anything.
  --force       Replace files that clash with shield's, or that you've edited.
                Originals are backed up under .shield/backups/<timestamp>/.
  -h, --help    Show this help.
  --version     Show the shield version.
EOF
}

say() { printf '%s\n' "$*"; }
warn() { printf 'warning: %s\n' "$*" >&2; }
die() { printf 'error: %s\n' "$*" >&2; exit 1; }

set_mode() {
  [ "$MODE" = install ] || die "choose only one of --update and --uninstall"
  MODE=$1
}

while [ $# -gt 0 ]; do
  case $1 in
    --project) [ $# -ge 2 ] || die "--project needs a path"; TARGET=$2; shift 2 ;;
    --project=*) TARGET=${1#--project=}; shift ;;
    --here) TARGET=$(pwd); shift ;;
    --tools) [ $# -ge 2 ] || die "--tools needs a list, such as claude,cursor"; TOOLS=$2; shift 2 ;;
    --tools=*) TOOLS=${1#--tools=}; shift ;;
    --roles) [ $# -ge 2 ] || die "--roles needs a list, such as delivery or architect,developer,reviewer,tester"; ROLES_ARG=$2; ROLES_GIVEN=1; shift 2 ;;
    --roles=*) ROLES_ARG=${1#--roles=}; ROLES_GIVEN=1; shift ;;
    --update) set_mode update; shift ;;
    --uninstall) set_mode uninstall; shift ;;
    --dry-run) DRY_RUN=1; shift ;;
    --force) FORCE=1; shift ;;
    -h|--help) usage; exit 0 ;;
    --version) say "$VERSION"; exit 0 ;;
    *) usage >&2; die "unknown option: $1" ;;
  esac
done

[ -n "$TARGET" ] || { usage >&2; die "choose a target with --project <path> or --here"; }

normalise_tools() { # <comma or space separated list>: prints known tools in a fixed order
  list=$(printf '%s' "$1" | tr ',' ' ')
  [ -n "$(printf '%s' "$list" | tr -d ' ')" ] || die "--tools needs at least one of: claude, codex, cursor"
  for t in $list; do
    case $t in claude|codex|cursor) ;; *) die "unknown tool in --tools: $t (choose from claude, codex, cursor)" ;; esac
  done
  out=''
  for t in $ALL_TOOLS; do
    case " $list " in *" $t "*) out="$out $t" ;; esac
  done
  printf '%s' "${out# }"
}
if [ -n "$TOOLS" ]; then TOOLS=$(normalise_tools "$TOOLS"); fi
has_tool() { case " $TOOLS " in *" $1 "*) return 0 ;; esac; return 1; }
[ -d "$TARGET" ] || die "target is not a directory: $TARGET"
TARGET=$(CDPATH='' cd -- "$TARGET" && pwd)
[ "$TARGET" != "$SRC_DIR" ] || die "refusing to install shield into its own source folder"
[ -f "$SRC_DIR/.agents/dispatcher.md" ] || die "shield's files weren't found next to install.sh ($SRC_DIR)"

if command -v sha256sum >/dev/null 2>&1; then
  hash_file() { sha256sum "$1" | cut -d ' ' -f 1; }
elif command -v shasum >/dev/null 2>&1; then
  hash_file() { shasum -a 256 "$1" | cut -d ' ' -f 1; }
else
  die "sha256sum or shasum is required"
fi

TMP=$(mktemp -d "${TMPDIR:-/tmp}/shield.XXXXXX")
STAGE=$TMP/stage
trap 'rm -rf "$TMP"' EXIT
trap 'exit 130' INT TERM

# ---------------------------------------------------------------- roles
# The catalogue (.agents/roles.md) is the single list of roles: one table row each,
# parsed into $TMP/catalogue as id|group|requires|name|job.

parse_catalogue() {
  [ -f "$SRC_DIR/.agents/roles.md" ] || die "shield's role catalogue wasn't found (.agents/roles.md in $SRC_DIR)"
  awk -F '|' '
    /^[ \t]*\|/ {
      name = $2; gsub(/^[ \t]+|[ \t]+$/, "", name)
      lname = tolower(name)
      if (lname == "role" || name ~ /^:?-+:?$/) next
      id = lname; gsub(/[ \t]+/, "-", id)
      grp = tolower($3); gsub(/[ \t]/, "", grp)
      req = tolower($4); gsub(/[ \t]/, "", req); if (req == "") req = "-"
      job = $5; gsub(/^[ \t]+|[ \t]+$/, "", job)
      if (id !~ /^[a-z][a-z0-9-]*$/ || grp !~ /^[a-z][a-z0-9-]*$/ || req !~ /^(-|[a-z][a-z0-9,-]*)$/ || job == "") { bad = 1; exit }
      print id "|" grp "|" req "|" name "|" job
    }
    END { exit bad }' "$SRC_DIR/.agents/roles.md" > "$TMP/catalogue" || die ".agents/roles.md has a malformed row"
  [ -s "$TMP/catalogue" ] || die ".agents/roles.md lists no roles"
  ALL_IDS=$(awk -F '|' '{ printf "%s%s", sep, $1; sep = " " }' "$TMP/catalogue")
  ROLE_GROUPS=$(awk -F '|' '!seen[$2]++ { printf "%s%s", sep, $2; sep = " " }' "$TMP/catalogue")
}

role_name() { awk -F '|' -v r="$1" '$1 == r { print $4; exit }' "$TMP/catalogue"; }

join_names() { # <ids...>: "A, B and C"
  out=''
  n=$#
  i=0
  for id in "$@"; do
    i=$((i + 1))
    if [ "$i" = 1 ]; then out=$(role_name "$id")
    elif [ "$i" = "$n" ]; then out="$out and $(role_name "$id")"
    else out="$out, $(role_name "$id")"; fi
  done
  printf '%s' "$out"
}

resolve_roles() { # <list>: sets ROLES in catalogue order and returns 0, or sets ROLES_ERR and returns 1
  ROLES_ERR=''
  words=$(printf '%s' "$1" | tr ',' ' ' | tr 'A-Z' 'a-z')
  result=$(awk -v words="$words" -v catalogue="$TMP/catalogue" '
    BEGIN {
      n = 0
      while ((getline line < catalogue) > 0) {
        split(line, f, "|")
        n++; id[n] = f[1]; grp[n] = f[2]; req[n] = f[3]; idx[f[1]] = n; isgroup[f[2]] = 1
      }
      nw = split(words, w, " ")
      if (nw == 0) { print "err No roles given"; exit }
      for (i = 1; i <= nw; i++) {
        if (w[i] == "all") { for (k = 1; k <= n; k++) pick[k] = 1 }
        else if (w[i] in isgroup) { for (k = 1; k <= n; k++) if (grp[k] == w[i]) pick[k] = 1 }
        else if (w[i] in idx) pick[idx[w[i]]] = 1
        else { bad = w[i]; gsub(/[^a-z0-9-]/, "?", bad); print "err Not a role: " bad; exit }
      }
      for (k = 1; k <= n; k++) {
        if (!pick[k] || req[k] == "-") continue
        m = split(req[k], q, ",")
        for (j = 1; j <= m; j++) if (!(q[j] in idx) || !pick[idx[q[j]]]) need = need (need == "" ? "" : "; ") id[k] " needs " q[j]
      }
      if (need != "") { print "err Missing roles: " need; exit }
      out = ""
      for (k = 1; k <= n; k++) if (pick[k]) out = out (out == "" ? "" : " ") id[k]
      print "ok " out
    }')
  case $result in
    'ok '*) ROLES=${result#ok }; return 0 ;;
    'err '*) ROLES_ERR=${result#err }; return 1 ;;
    *) die "couldn't read the role list" ;;
  esac
}

role_hint() {
  printf 'Choose from roles (%s), groups (%s) or all.' "$ALL_IDS" "$(printf '%s' "$ROLE_GROUPS" | sed 's/ /, /g')"
}

prompt_roles() {
  say "Choose the roles to install: names separated by commas, a group ($(printf '%s' "$ROLE_GROUPS" | sed 's/ /, /g')) or all."
  for g in $ROLE_GROUPS; do
    say ""
    say "$(printf '%s' "$g" | cut -c1 | tr 'a-z' 'A-Z')$(printf '%s' "$g" | cut -c2-)"
    awk -F '|' -v g="$g" '
      $2 == g {
        label = ""
        if ($3 != "-") { r = $3; gsub(/,/, ", ", r); label = "needs " r }
        printf "  %-16s%s%s\n", $1, $5, (label == "" ? "" : " (" label ")")
      }' "$TMP/catalogue"
  done
  say ""
  while :; do
    printf 'Roles: '
    if ! IFS= read -r answer && [ -z "$answer" ]; then
      printf '\n'
      die "no roles were chosen, so nothing was installed. Pass --roles, for example --roles delivery."
    fi
    if resolve_roles "$answer"; then break; fi
    printf '%s. Try again.\n' "$ROLES_ERR" >&2
  done
}

installed_roles() { # roles recorded at the last install or update; all of them for manifests that predate --roles
  r=$(sed -n 's/^# roles: //p' "$TARGET/$MANIFEST" | head -n 1)
  if [ -z "$r" ]; then printf '%s' "$ALL_IDS"; return 0; fi
  printf '%s' "$r"
}

has_role() { case " $ROLES " in *" $1 "*) return 0 ;; esac; return 1; }

role_changes() { # <old roles>: tells the user what to do by hand when the roles changed
  added=''
  removed=''
  for id in $ALL_IDS; do
    case " $1 " in *" $id "*) was=1 ;; *) was=0 ;; esac
    if has_role "$id"; then
      if [ "$was" = 0 ]; then added="$added $id"; fi
    elif [ "$was" = 1 ]; then removed="$removed $id"; fi
  done
  if [ -n "$added" ]; then notice note ".skills/tools.md is never changed by shield: add rows for $(join_names $added)"; fi
  if [ -n "$removed" ]; then notice note ".skills/tools.md is never changed by shield: remove the rows for $(join_names $removed)"; fi
  for id in $ALL_IDS; do
    if has_role "$id"; then continue; fi
    n=$(role_name "$id")
    [ -f "$TARGET/.memory/workflow.md" ] || continue
    v=$(awk -v n="$n" 'index($0, "- " n ":") == 1 { v = substr($0, length(n) + 4); gsub(/[ \t]/, "", v); if (v == "agent" || v == "human") print v; exit }' "$TARGET/.memory/workflow.md")
    if [ -n "$v" ]; then warn ".memory/workflow.md sets $n: $v, but that role isn't installed, so shield treats it as none. Set it to none."; fi
  done
}

# ---------------------------------------------------------------- reporting

report() { printf '  %-9s %s\n' "$1" "$2"; CHANGES=$((CHANGES + 1)); }
notice() { printf '  %-9s %s\n' "$1" "$2"; }

# ---------------------------------------------------------------- file actions
# Every change goes through these, so --dry-run is honoured everywhere.

copy_in() { # <source path> [destination path], both relative; copies the staged version
  if [ "$DRY_RUN" = 1 ]; then return 0; fi
  mkdir -p "$(dirname "$TARGET/${2:-$1}")"
  cp "$STAGE/$1" "$TARGET/${2:-$1}"
}

backup() { # <path>
  if [ "$DRY_RUN" = 1 ]; then return 0; fi
  mkdir -p "$(dirname "$TARGET/.shield/backups/$STAMP/$1")"
  cp -p "$TARGET/$1" "$TARGET/.shield/backups/$STAMP/$1"
}

prune_dirs() { # <path>: remove parent folders that are now empty
  d=$(dirname "$1")
  while [ "$d" != . ]; do
    rmdir "$TARGET/$d" 2>/dev/null || break
    d=$(dirname "$d")
  done
}

remove_file() { # <path>
  if [ "$DRY_RUN" = 1 ]; then return 0; fi
  rm -f "$TARGET/$1"
  prune_dirs "$1"
}

write_over() { # <temp file> <path>: keeps the target's permissions
  if [ "$DRY_RUN" = 1 ]; then return 0; fi
  cat "$1" > "$TARGET/$2"
}

# ---------------------------------------------------------------- manifest

list_managed() { # the managed paths for the chosen tools and roles; agents and commands are generated from their sources
  for id in $ROLES; do
    [ -f "$SRC_DIR/.claude/agents/shield-$id.md" ] || die "the source for the $id role wasn't found (.claude/agents/shield-$id.md in $SRC_DIR)"
  done
  (
    cd "$SRC_DIR"
    find .agents -type f -name '*.md'
    printf '%s\n' .skills/principles.md .skills/registry.md .memory/README.md
    for id in $ROLES; do
      if has_tool claude; then printf '%s\n' ".claude/agents/shield-$id.md"; fi
      if has_tool codex; then printf '%s\n' ".codex/agents/shield-$id.toml"; fi
      if has_tool cursor; then printf '%s\n' ".cursor/agents/shield-$id.md"; fi
    done
    if has_tool claude; then
      find .claude/skills -type f -name SKILL.md -path '.claude/skills/shield*'
    fi
    if has_tool codex || has_tool cursor; then
      find .claude/skills -type f -name SKILL.md -path '.claude/skills/shield*' | sed 's|^\.claude/skills/|.agents/skills/|'
    fi
  ) | sed 's|^\./||' | LC_ALL=C sort -u
}

recorded_hash() { # <path>: hash recorded at the last install or update
  if [ -f "$TMP/old_manifest" ]; then
    awk -v p="$1" '!/^#/ && $2 == p { print $1; exit }' "$TMP/old_manifest"
  fi
}

installed_version() {
  sed -n '1s/^# shield //p' "$TARGET/$MANIFEST"
}

installed_tools() { # tools recorded at the last install or update; all of them for manifests that predate --tools
  t=$(sed -n 's/^# tools: //p' "$TARGET/$MANIFEST" | head -n 1)
  printf '%s' "${t:-$ALL_TOOLS}"
}

write_manifest() {
  {
    printf '# shield %s\n' "$VERSION"
    printf '# tools: %s\n' "$TOOLS"
    printf '# roles: %s\n' "$ROLES"
    printf '# Checksums of the shield files installed here, used by install.sh --update and --uninstall. Do not edit.\n'
    cat "$TMP/new_manifest"
  } > "$TMP/manifest_out"
  if [ -f "$TARGET/$MANIFEST" ] && cmp -s "$TMP/manifest_out" "$TARGET/$MANIFEST"; then
    return 0
  fi
  if [ "$DRY_RUN" != 1 ]; then
    mkdir -p "$(dirname "$TARGET/$MANIFEST")"
    cp "$TMP/manifest_out" "$TARGET/$MANIFEST"
  fi
  report written "$MANIFEST"
}

# ---------------------------------------------------------------- staging
# Every file is installed from $STAGE: shield's own copy filtered to the chosen
# roles, except that agents and commands are generated (one file per role and tool,
# one file per command), and Claude Code agents get the project's extra tools from
# .skills/tools.md.

role_tools() ( # <role>: the role's valid extra tools from .skills/tools.md, comma-separated
  [ -f "$TARGET/.skills/tools.md" ] || exit 0
  cell=$(awk -F '|' -v r="$1" '/^ *[|]/ { n = $2; gsub(/^ +| +$/, "", n); n = tolower(n); gsub(/ +/, "-", n); if (n == r) { print $3; exit } }' "$TARGET/.skills/tools.md")
  set -f
  IFS=,
  out=''
  for t in $cell; do
    t=$(printf '%s' "$t" | tr -d ' `')
    case $t in
      ''|-) continue ;;
      *[!A-Za-z0-9_.*-]*) warn ".skills/tools.md: skipped '$t' for $1 (not a tool name)"; continue ;;
      mcp__?*__\*) ;;
      *\**) warn ".skills/tools.md: skipped '$t' for $1 (use mcp__<server>__* for a whole server)"; continue ;;
      Agent) warn ".skills/tools.md: skipped Agent for $1 (roles never dispatch agents)"; continue ;;
      Edit|Write|NotebookEdit)
        if [ "$1" != developer ]; then warn ".skills/tools.md: skipped $t for $1 (only the Developer edits files)"; continue; fi ;;
    esac
    out="${out:+$out, }$t"
  done
  printf '%s' "$out"
)

render_agent() { # <role id> <input file> <output file>: drops the Cursor-only key and adds the role's extra tools to its tools: line
  extra=$(role_tools "$1")
  awk -v extra="$extra" '
    NR == 1 && $0 == "---" { fm = 1; print; next }
    fm && $0 == "---" { fm = 0; print; next }
    fm && index($0, "cursor-readonly: ") == 1 { next }
    fm && extra != "" && index($0, "tools: ") == 1 {
      line = $0
      n = split(substr($0, 8), have, /, */)
      for (i = 1; i <= n; i++) seen[have[i]] = 1
      m = split(extra, add, /, /)
      for (i = 1; i <= m; i++) if (!(add[i] in seen)) { line = line ", " add[i]; seen[add[i]] = 1 }
      print line
      next
    }
    { print }' "$2" > "$3"
}

render_doc() { # <label> <input file> <output file>: keeps only what applies to the installed roles, and squeezes repeated blank lines
  awk -v have=" $ROLES " -v all=" $ALL_IDS " -v src="$1" '
    function rid(s) { gsub(/^[ \t]+|[ \t]+$/, "", s); s = tolower(s); gsub(/[ \t]+/, "-", s); return s }
    function known(id) { return index(all, " " id " ") > 0 }
    function present(id) { return index(have, " " id " ") > 0 }
    function fail(msg) { print "error: " src " line " NR ": " msg | "cat 1>&2"; close("cat 1>&2"); failed = 1; exit 1 }
    function emit(s) {
      if (s ~ /^[ \t]*$/) { if (blank) return; blank = 1 } else blank = 0
      print s
    }
    function holds(cond,   n, t, i, x, neg, m, a, j, any) {
      n = split(cond, t, " ")
      if (n == 0) fail("role marker without a condition")
      for (i = 1; i <= n; i++) {
        x = t[i]; neg = 0
        if (substr(x, 1, 1) == "!") { neg = 1; x = substr(x, 2) }
        if (x == "") fail("empty role in marker")
        m = split(x, a, "|")
        if (neg && m > 1) fail("a negated role condition takes one role")
        any = 0
        for (j = 1; j <= m; j++) {
          if (!known(a[j])) fail("unknown role in marker: " a[j])
          if (present(a[j])) any = 1
        }
        if (neg ? any : !any) return 0
      }
      return 1
    }
    BEGIN { depth = 0; live = 1 }
    /^<!-- role: .* -->$/ {
      c = $0; sub(/^<!-- role: /, "", c); sub(/ -->$/, "", c)
      depth++
      ok[depth] = holds(c)
      live = live && ok[depth]
      next
    }
    /^<!-- \/role -->$/ {
      if (depth == 0) fail("closing role marker without an opening one")
      depth--
      live = 1
      for (i = 1; i <= depth; i++) live = live && ok[i]
      next
    }
    /<!-- \/?role/ { fail("malformed role marker") }
    !live { next }
    /^[ \t]*\|/ {
      nf = split($0, f, "|")
      if (!intable) {
        intable = 1; first = 1; ndrop = 0; split("", drop)
        for (i = 2; i < nf; i++) { id = rid(f[i]); if (known(id) && !present(id)) { drop[i] = 1; ndrop++ } }
      } else {
        first = 0
        id = rid(f[2])
        if (known(id) && !present(id)) next
      }
      if (ndrop > 0) {
        line = f[1]
        for (i = 2; i <= nf; i++) if (!(i in drop)) line = line "|" f[i]
        emit(line)
        next
      }
      emit($0)
      next
    }
    { intable = 0; emit($0) }
    END { if (failed) exit 1; if (depth > 0) { print "error: " src ": a role block is never closed" | "cat 1>&2"; exit 1 } }
  ' "$2" > "$3"
}

# .agents/models.md holds each role's models: Claude Code (column 3), its effort (4), Codex (5), its effort (6) and Cursor (7).
model_cell() { # <role id> <column>
  awk -F '|' -v r="$1" -v c="$2" '
    /^[ \t]*\|/ {
      n = $2; gsub(/^[ \t]+|[ \t]+$/, "", n); n = tolower(n); gsub(/[ \t]+/, "-", n)
      if (n == r) { v = $(c); gsub(/[ \t`]/, "", v); print v; exit }
    }' "$SRC_DIR/.agents/models.md"
}

model_ok() { # <role id> <what> <value>: a model name is present and safe to write into an agent file
  case $3 in
    '') die ".agents/models.md has no $2 for $1" ;;
    *[!][A-Za-z0-9._:=/-]*) die ".agents/models.md: '$3' isn't a valid $2 for $1" ;;
  esac
}

fm_value() { # <file> <key>: value of a top-level frontmatter key
  awk -v k="$2" 'NR == 1 && $0 != "---" { exit } NR > 1 && $0 == "---" { exit } NR > 1 && index($0, k ": ") == 1 { print substr($0, length(k) + 3); exit }' "$1"
}

fm_body() { # <file>: everything after the frontmatter, without the blank line that follows it
  awk 'n >= 2 { if (!started && $0 == "") next; started = 1; print; next } $0 == "---" { n++ }' "$1"
}

gen_codex() { # <role id> <rendered source> <output file>
  gm=$(model_cell "$1" 5)
  ge=$(model_cell "$1" 6)
  model_ok "$1" "Codex model" "$gm"
  case $ge in ''|-) ge='' ;; *) model_ok "$1" "Codex effort" "$ge" ;; esac
  gd=$(fm_value "$2" description | sed -e 's/\\/\\\\/g' -e 's/"/\\"/g')
  fm_body "$2" > "$TMP/agent_body"
  if grep -q "'''" "$TMP/agent_body"; then die "the text for the $1 role contains three single quotes, which Codex's developer_instructions can't hold"; fi
  {
    printf 'name = "shield-%s"\n' "$1"
    printf 'description = "%s"\n' "$gd"
    printf 'model = "%s"\n' "$gm"
    if [ -n "$ge" ]; then printf 'model_reasoning_effort = "%s"\n' "$ge"; fi
    printf "developer_instructions = '''\n"
    cat "$TMP/agent_body"
    printf "'''\n"
  } > "$3"
}

gen_cursor() { # <role id> <rendered source> <output file>
  gm=$(model_cell "$1" 7)
  model_ok "$1" "Cursor model" "$gm"
  gr=$(fm_value "$2" cursor-readonly)
  case $gr in true|false) ;; *) die ".claude/agents/shield-$1.md needs cursor-readonly: true or false" ;; esac
  {
    printf -- '---\n'
    printf 'name: shield-%s\n' "$1"
    printf 'description: %s\n' "$(fm_value "$2" description)"
    printf 'model: %s\n' "$gm"
    printf 'readonly: %s\n' "$gr"
    printf -- '---\n\n'
    fm_body "$2"
  } > "$3"
}

stage_agent() { # <tool> <managed path>: one tool's agent file, built from the Claude Code source
  ag=${2##*/shield-}
  ag=${ag%.*}
  render_doc ".claude/agents/shield-$ag.md" "$SRC_DIR/.claude/agents/shield-$ag.md" "$TMP/agent_base" || die "couldn't prepare .claude/agents/shield-$ag.md for these roles"
  case $1 in
    claude) render_agent "$ag" "$TMP/agent_base" "$STAGE/$2" ;;
    codex) gen_codex "$ag" "$TMP/agent_base" "$STAGE/$2" ;;
    cursor) gen_cursor "$ag" "$TMP/agent_base" "$STAGE/$2" ;;
  esac
}

build_mechanics() { # the steps for each installed tool, one "## In <Tool>" section each, in $TMP/mechanics.md
  : > "$TMP/mechanics.md"
  for tl in $TOOLS; do
    [ -f "$SRC_DIR/.$tl/shield-mechanics.md" ] || die "shield's steps for $tl weren't found (.$tl/shield-mechanics.md in $SRC_DIR)"
    if [ -s "$TMP/mechanics.md" ]; then printf '\n' >> "$TMP/mechanics.md"; fi
    cat "$SRC_DIR/.$tl/shield-mechanics.md" >> "$TMP/mechanics.md"
  done
}

stage_skill() { # <source path> <output file> <1 to drop argument-hint>: the command with the installed tools' steps written in
  awk -v mech="$TMP/mechanics.md" -v drop="$3" '
    NR == 1 && $0 == "---" { fm = 1 }
    $0 == "<!-- mechanics -->" { skipping = 1; seen++; while ((getline line < mech) > 0) print line; close(mech); next }
    skipping { if ($0 == "<!-- /mechanics -->") skipping = 0; next }
    drop == 1 && fm && index($0, "argument-hint: ") == 1 { next }
    fm && NR > 1 && $0 == "---" { fm = 0 }
    { print }
    END { if (seen != 1 || skipping) exit 1 }' "$SRC_DIR/$1" > "$TMP/skill_in" || die "$1 needs exactly one complete mechanics block"
  render_doc "$1" "$TMP/skill_in" "$2" || die "couldn't prepare $1 for these roles"
}

stage_files() {
  build_mechanics
  { cat "$TMP/managed"; printf '%s\n' $SEED_FILES; } > "$TMP/stage_list"
  while IFS= read -r f; do
    mkdir -p "$(dirname "$STAGE/$f")"
    case $f in
      .claude/agents/shield-*.md) stage_agent claude "$f" ;;
      .codex/agents/shield-*.toml) stage_agent codex "$f" ;;
      .cursor/agents/shield-*.md) stage_agent cursor "$f" ;;
      .claude/skills/*/SKILL.md) stage_skill "$f" "$STAGE/$f" 0 ;;
      .agents/skills/*/SKILL.md) stage_skill ".claude/skills/${f#.agents/skills/}" "$STAGE/$f" 1 ;;
      *.md) render_doc "$f" "$SRC_DIR/$f" "$STAGE/$f" || die "couldn't prepare $f for these roles" ;;
      *) cp "$SRC_DIR/$f" "$STAGE/$f" ;;
    esac
  done < "$TMP/stage_list"
}

# ---------------------------------------------------------------- managed files

install_managed() {
  conflicts=''
  while IFS= read -r f; do
    if [ -e "$TARGET/$f" ] && ! cmp -s "$STAGE/$f" "$TARGET/$f"; then
      conflicts="$conflicts  $f
"
    fi
  done < "$TMP/managed"
  if [ -n "$conflicts" ] && [ "$FORCE" != 1 ]; then
    printf 'These files already exist and were not installed by shield:\n%s' "$conflicts" >&2
    die "nothing was changed. Move them aside, or rerun with --force to back them up and replace them."
  fi

  while IFS= read -r f; do
    if [ ! -e "$TARGET/$f" ]; then
      copy_in "$f"
      report added "$f"
    elif ! cmp -s "$STAGE/$f" "$TARGET/$f"; then
      backup "$f"
      copy_in "$f"
      report replaced "$f (original saved in .shield/backups/$STAMP/)"
    fi
    printf '%s  %s\n' "$(hash_file "$STAGE/$f")" "$f" >> "$TMP/new_manifest"
  done < "$TMP/managed"
}

agent_file_for() { # <role id>: where the role's instructions are, in the first installed tool
  for tl in $TOOLS; do
    case $tl in
      claude) printf '%s' ".claude/agents/shield-$1.md" ;;
      codex) printf '%s' ".codex/agents/shield-$1.toml" ;;
      cursor) printf '%s' ".cursor/agents/shield-$1.md" ;;
    esac
    return 0
  done
}

read_by() { # <path>: an edited file kept in this update that still mentions it (it would stop working without it)
  while IFS= read -r k; do
    if [ "$k" != "$1" ] && grep -qF -- "$1" "$TARGET/$k" 2>/dev/null; then printf '%s' "$k"; return 0; fi
  done < "$TMP/kept_edited"
  return 0
}

retired_note() { # <path>: why an edited file shield no longer ships is being left for you
  case $1 in
    .agents/*.md)
      rn=${1#.agents/}
      rn=${rn%.md}
      case " $ALL_IDS " in
        *" $rn "*)
          if has_role "$rn"; then
            printf '%s' "you edited it. Shield no longer reads it: the role's text is now in $(agent_file_for "$rn"). Move your changes there, then delete it"
          else
            printf '%s' "you edited it. Shield no longer reads it: a role's text is now in its agent file. Delete it when ready"
          fi
          return 0 ;;
      esac ;;
    .claude/skills/shield/mechanics.md|.codex/shield-mechanics.md|.cursor/rules/shield-mechanics.mdc)
      printf '%s' "you edited it. Shield no longer reads it: each shield command now holds the steps for your tools. Delete it when ready"
      return 0 ;;
  esac
  printf '%s' "you edited it; no longer part of shield for these tools and roles, so delete it when ready"
}

update_managed() {
  : > "$TMP/kept_edited"
  while IFS= read -r f; do
    src_h=$(hash_file "$STAGE/$f")
    old_h=$(recorded_hash "$f")
    if [ ! -e "$TARGET/$f" ]; then
      copy_in "$f"
      if [ -n "$old_h" ]; then report restored "$f"; else report added "$f"; fi
    else
      cur_h=$(hash_file "$TARGET/$f")
      if [ "$cur_h" = "$src_h" ]; then
        :
      elif [ -n "$old_h" ] && [ "$cur_h" = "$old_h" ]; then
        copy_in "$f"
        report updated "$f"
      elif [ "$FORCE" = 1 ]; then
        backup "$f"
        copy_in "$f"
        report replaced "$f (your version saved in .shield/backups/$STAMP/)"
      elif [ -n "$old_h" ] && [ "$src_h" = "$old_h" ]; then
        printf '%s\n' "$f" >> "$TMP/kept_edited" # edited locally, and shield has nothing new for it
      else
        copy_in "$f" "$f.shield-new"
        report kept "$f (you edited it; new version in $f.shield-new)"
        printf '%s\n' "$f" >> "$TMP/kept_edited"
        KEPT_EDITS=1
      fi
    fi
    printf '%s  %s\n' "$src_h" "$f" >> "$TMP/new_manifest"
  done < "$TMP/managed"

  # Files shield no longer ships. One that an edited file you kept still mentions
  # stays (and stays in the manifest) until you've merged that file.
  awk '!/^#/ && NF == 2 { print $2 }' "$TMP/old_manifest" > "$TMP/old_paths"
  while IFS= read -r f; do
    if grep -qxF -- "$f" "$TMP/managed"; then continue; fi
    if [ ! -e "$TARGET/$f" ]; then continue; fi
    rb=$(read_by "$f")
    if [ -n "$rb" ]; then
      printf '%s  %s\n' "$(recorded_hash "$f")" "$f" >> "$TMP/new_manifest"
      notice kept "$f (shield no longer ships it, but your edited $rb still reads it. Merge shield's new version of that file, and the next update removes this one)"
    elif [ "$(hash_file "$TARGET/$f")" = "$(recorded_hash "$f")" ]; then
      remove_file "$f"
      report removed "$f (no longer part of shield for these tools and roles)"
    else
      notice kept "$f ($(retired_note "$f"))"
    fi
  done < "$TMP/old_paths"
}

uninstall_managed() {
  awk '!/^#/ && NF == 2 { print $2 }' "$TMP/old_manifest" > "$TMP/old_paths"
  while IFS= read -r f; do
    if [ -e "$TARGET/$f.shield-new" ]; then
      remove_file "$f.shield-new"
      report removed "$f.shield-new"
    fi
    if [ ! -e "$TARGET/$f" ]; then continue; fi
    if [ "$(hash_file "$TARGET/$f")" = "$(recorded_hash "$f")" ]; then
      remove_file "$f"
      report removed "$f"
    elif [ "$FORCE" = 1 ]; then
      backup "$f"
      remove_file "$f"
      report removed "$f (your version saved in .shield/backups/$STAMP/)"
    else
      notice kept "$f (you edited it; delete it yourself, or rerun with --force)"
    fi
  done < "$TMP/old_paths"
  remove_file "$MANIFEST"
  report removed "$MANIFEST"
}

seed_files() {
  for f in $SEED_FILES; do
    if [ ! -e "$TARGET/$f" ]; then
      copy_in "$f"
      report created "$f"
    fi
  done
}

# ---------------------------------------------------------------- marked sections

has_marker() { # <file> <line prefix>
  awk -v s="$2" 'index($0, s) == 1 { found = 1 } END { exit !found }' "$1"
}

replace_block() { # <file> <block file> <start> <end>: prints the result
  awk -v start="$3" -v end="$4" -v blockfile="$2" '
    skipping { if (index($0, end) == 1) skipping = 0; next }
    index($0, start) == 1 {
      while ((getline line < blockfile) > 0) print line
      close(blockfile)
      skipping = 1
      next
    }
    { print }
  ' "$1"
}

append_block() { # <file> <block file>: prints the result
  cat "$1"
  if [ -s "$1" ]; then
    if [ "$(tail -c 1 "$1" | wc -l | tr -d ' ')" != 1 ]; then printf '\n'; fi
    printf '\n'
  fi
  cat "$2"
}

remove_block() { # <file> <start> <end>: prints the result, minus the blank line before the block
  awk -v start="$2" -v end="$3" '
    skipping { if (index($0, end) == 1) skipping = 0; next }
    index($0, start) == 1 { skipping = 1; held = 0; next }
    held { print hold; held = 0 }
    /^[[:space:]]*$/ { hold = $0; held = 1; next }
    { print }
    END { if (held) print hold }
  ' "$1"
}

ensure_block() { # <file> <template> <start> <end>
  dest="$TARGET/$1"
  block="$SRC_DIR/templates/$2"
  if [ -L "$dest" ]; then
    notice skipped "$1 (it's a symlink; check it reaches a file with shield's section)"
    return 0
  fi
  if [ ! -e "$dest" ]; then
    if [ "$DRY_RUN" != 1 ]; then cp "$block" "$dest"; fi
    report created "$1"
    return 0
  fi
  if has_marker "$dest" "$3"; then
    if ! has_marker "$dest" "$4"; then
      warn "$1 has a shield start marker but no end marker, so it was left alone. Fix the markers and rerun."
      return 0
    fi
    replace_block "$dest" "$block" "$3" "$4" > "$TMP/block_out"
  else
    append_block "$dest" "$block" > "$TMP/block_out"
  fi
  if ! cmp -s "$TMP/block_out" "$dest"; then
    write_over "$TMP/block_out" "$1"
    report updated "$1"
  fi
}

ensure_claude_import() {
  dest="$TARGET/CLAUDE.md"
  if [ -f "$dest" ] && [ ! -L "$dest" ] && ! has_marker "$dest" "$MD_START" \
    && grep -Eq '^@(\./)?AGENTS\.md[[:space:]]*$' "$dest"; then
    return 0 # already imports AGENTS.md
  fi
  ensure_block CLAUDE.md CLAUDE.block.md "$MD_START" "$MD_END"
}

ensure_blocks() {
  ensure_block AGENTS.md AGENTS.block.md "$MD_START" "$MD_END"
  if has_tool claude; then
    ensure_claude_import
  else
    remove_block_from CLAUDE.md "$MD_START" "$MD_END"
  fi
  ensure_block .gitignore gitignore.block "$GI_START" "$GI_END"
}

remove_block_from() { # <file> <start> <end>
  dest="$TARGET/$1"
  if [ ! -f "$dest" ] || [ -L "$dest" ]; then return 0; fi
  if ! has_marker "$dest" "$2" || ! has_marker "$dest" "$3"; then return 0; fi
  remove_block "$dest" "$2" "$3" > "$TMP/block_out"
  if grep -q '[^[:space:]]' "$TMP/block_out"; then
    write_over "$TMP/block_out" "$1"
    report updated "$1 (shield section removed)"
  else
    if [ "$DRY_RUN" != 1 ]; then rm -f "$dest"; fi
    report removed "$1"
  fi
}

# ---------------------------------------------------------------- main

: > "$TMP/new_manifest"
parse_catalogue

if [ "$DRY_RUN" = 1 ]; then say "Dry run: nothing will be changed."; fi

case $MODE in
  install)
    if [ -f "$TARGET/$MANIFEST" ]; then
      die "shield $(installed_version) is already installed in $TARGET. Use --update to update it."
    fi
    TOOLS=${TOOLS:-$ALL_TOOLS}
    if [ "$ROLES_GIVEN" = 1 ]; then
      resolve_roles "$ROLES_ARG" || die "$ROLES_ERR. $(role_hint)"
    elif [ -t 0 ] || [ "${SHIELD_INTERACTIVE:-}" = 1 ]; then
      prompt_roles
    else
      die "choose roles with --roles, for example --roles delivery or --roles all (roles: $ALL_IDS; groups: $(printf '%s' "$ROLE_GROUPS" | sed 's/ /, /g'), all)."
    fi
    list_managed > "$TMP/managed"
    say "Installing shield $VERSION into $TARGET for: $TOOLS (roles: $ROLES)"
    stage_files
    if command -v git >/dev/null 2>&1 && ! git -C "$TARGET" rev-parse --git-dir >/dev/null 2>&1; then
      notice note "this isn't a git repository; shield's branch and review steps work best with git"
    fi
    install_managed
    seed_files
    ensure_blocks
    write_manifest
    ;;
  update)
    [ -f "$TARGET/$MANIFEST" ] || die "shield isn't installed in $TARGET. Run without --update to install it."
    cp "$TARGET/$MANIFEST" "$TMP/old_manifest"
    TOOLS=${TOOLS:-$(installed_tools)}
    OLD_ROLES=$(installed_roles)
    if [ "$ROLES_GIVEN" = 1 ]; then
      resolve_roles "$ROLES_ARG" || die "$ROLES_ERR. $(role_hint)"
    else
      resolve_roles "$OLD_ROLES" || die "the roles recorded in $MANIFEST are not valid ($ROLES_ERR). Pass --roles to choose them again. $(role_hint)"
    fi
    list_managed > "$TMP/managed"
    say "Updating shield $(installed_version) to $VERSION in $TARGET for: $TOOLS (roles: $ROLES)"
    stage_files
    update_managed
    role_changes "$OLD_ROLES"
    seed_files
    ensure_blocks
    write_manifest
    ;;
  uninstall)
    [ -f "$TARGET/$MANIFEST" ] || die "shield isn't installed in $TARGET."
    cp "$TARGET/$MANIFEST" "$TMP/old_manifest"
    say "Removing shield $(installed_version) from $TARGET"
    uninstall_managed
    remove_block_from AGENTS.md "$MD_START" "$MD_END"
    remove_block_from CLAUDE.md "$MD_START" "$MD_END"
    if [ -d "$TARGET/.shield" ]; then
      notice kept ".gitignore entry for .shield/ (the folder still holds run history)"
    else
      remove_block_from .gitignore "$GI_START" "$GI_END"
    fi
    ;;
esac

# ---------------------------------------------------------------- summary

say ""
if [ "$CHANGES" = 0 ]; then
  say "Already up to date."
  exit 0
fi
if [ "$DRY_RUN" = 1 ]; then
  say "Dry run complete: $CHANGES change(s) would be made."
  exit 0
fi

case $MODE in
  install)
    say "Installed shield $VERSION."
    say ""
    say "Next steps:"
    say "  1. Review the new files (git status) and commit them."
    say "  2. Start a new session in your tool so it loads the shield agents and skills."
    if has_tool codex; then
      say "     In Codex, trust the project so it loads .codex/agents/."
    fi
    say "  3. Run /shield-init (\$shield-init in Codex) to choose tickets and how"
    say "     roles are used, and to fill in .memory/."
    if has_role architect; then
      say "  4. Try /shield <request> (\$shield <request> in Codex)."
    elif has_role reviewer || has_role tester; then
      say "  4. Try /shield-review on your own changes (\$shield-review in Codex)."
    fi
    ;;
  update)
    say "Updated shield to $VERSION."
    if [ "$KEPT_EDITS" = 1 ]; then
      say ""
      say "Some files you've edited were kept. Merge each <file>.shield-new into"
      say "its file, then delete the .shield-new copy."
    fi
    say "Start a new session in your tool to pick up the changes."
    ;;
  uninstall)
    say "Removed shield. Kept .memory/, .skills/local.md, .skills/tools.md and any .shield/ run history."
    ;;
esac
