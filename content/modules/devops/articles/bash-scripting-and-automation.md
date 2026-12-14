---
title: Bash scripting and automation for DevOps
summary: Writing shell scripts that are safe to run in production - shebangs and strict mode, variables and quoting, conditions and loops, functions, exit codes, pipes and text tools (grep, awk, sed, xargs), cron jobs, and a real backup script, plus the bugs ShellCheck catches.
level: beginner
minutes: 16
---
Every DevOps, SRE and platform role uses shell scripts: deployment steps in CI, health checks, log cleanup, backups, setting up machines. Interviews often include a small task like "write a script that finds log files older than 7 days and compresses them" or "count the top 10 IP addresses in this access log". Shell is quick to write and very easy to get subtly wrong: one missing pair of quotes can delete the wrong files. This lesson teaches the parts of Bash you need, the habits that keep scripts safe, and the text tools that make one-liners powerful.

## The first lines of every script

```bash
#!/usr/bin/env bash
set -euo pipefail
IFS=$'\n\t'
```

- The **shebang** `#!/usr/bin/env bash` says which interpreter runs the file. Make it executable with `chmod +x script.sh`.
- `set -e` exits when a command fails, instead of carrying on with broken state.
- `set -u` treats unset variables as errors, which catches typos like `$BAKCUP_DIR`.
- `set -o pipefail` makes a pipeline fail if any command in it fails, not only the last.
- Setting `IFS` to newline and tab stops word splitting on spaces in file names.

This combination is often called **strict mode**. It is not perfect (some commands return non-zero normally, like `grep` with no matches), but it turns silent failures into loud ones.

## Variables and quoting

```bash
name="Korkai"
backup_dir="/var/backups/${name}"
today=$(date +%F)              # command substitution: 2026-12-12
echo "Backing up to ${backup_dir}/${today}"
```

The most important rule in shell: **always quote variables** (`"$var"`). Without quotes, the shell splits the value on spaces and expands `*`, so a file called `my report.txt` becomes two arguments, and an empty variable can turn `rm -rf "$dir/"` into `rm -rf /` if you forget the quotes and `set -u`.

Use `${var:-default}` for a default value and `${var:?message}` to stop with an error when a required variable is missing:

```bash
target="${1:?usage: deploy.sh <environment>}"
```

## Conditions and loops

```bash
if [[ -f "$config" ]]; then
  echo "config found"
elif [[ -d "$config" ]]; then
  echo "that's a directory"
else
  echo "missing config" >&2
  exit 1
fi

for f in /var/log/app/*.log; do
  [[ -e "$f" ]] || continue        # the glob may match nothing
  gzip "$f"
done

while read -r host; do
  ping -c1 -W1 "$host" >/dev/null && echo "$host up" || echo "$host down"
done < hosts.txt
```

Common tests: `-f` file exists, `-d` directory exists, `-z` string is empty, `-n` string is not empty, `==` and `!=` for strings, `-eq`, `-lt`, `-gt` for numbers. Prefer `[[ ]]` in Bash; it is safer than `[ ]`.

## Exit codes, functions and traps

Every command returns an **exit code**: 0 for success, anything else for failure. `$?` holds the last one. Scripts should exit non-zero on failure so CI and cron notice.

```bash
log() { printf '%s %s\n' "$(date +%T)" "$*" >&2; }

cleanup() { rm -rf "$tmpdir"; }
tmpdir=$(mktemp -d)
trap cleanup EXIT                  # runs however the script ends
```

`trap ... EXIT` guarantees cleanup of temporary files even when `set -e` stops the script early.

## Pipes and the text toolkit

The real power of the shell is combining small tools with pipes (`|`).

| Tool | Use |
|---|---|
| `grep` | Find lines matching a pattern (`-i` ignore case, `-v` invert, `-r` recursive, `-E` extended regex) |
| `awk` | Pick columns and compute (`awk '{print $1}'` prints the first field) |
| `sed` | Find and replace in streams (`sed 's/old/new/g'`) |
| `sort`, `uniq -c` | Sort lines; count repeated lines |
| `cut`, `tr` | Cut fields by delimiter; translate characters |
| `find` | Find files by name, age, size |
| `xargs` | Turn input lines into command arguments |
| `jq` | Query and transform JSON |

Interview favourites:

```bash
# Top 10 client IPs in an nginx access log
awk '{print $1}' access.log | sort | uniq -c | sort -rn | head -10

# Count HTTP 5xx responses (status is field 9 in the common log format)
awk '$9 ~ /^5/' access.log | wc -l

# Compress .log files older than 7 days
find /var/log/app -name '*.log' -mtime +7 -print0 | xargs -0 -r gzip

# Disk usage of each folder, biggest first
du -sh /var/* 2>/dev/null | sort -rh | head

# Name of every pod not in Running state
kubectl get pods -o json | jq -r '.items[] | select(.status.phase != "Running") | .metadata.name'
```

`-print0` with `xargs -0` handles file names with spaces and newlines safely.

## A real script: database backup with rotation

```bash
#!/usr/bin/env bash
set -euo pipefail

DB_NAME="${DB_NAME:?set DB_NAME}"
BACKUP_DIR="${BACKUP_DIR:-/var/backups/postgres}"
KEEP_DAYS="${KEEP_DAYS:-14}"

log() { printf '%s %s\n' "$(date '+%F %T')" "$*"; }

mkdir -p "$BACKUP_DIR"
file="$BACKUP_DIR/${DB_NAME}-$(date +%F-%H%M).sql.gz"

log "Backing up $DB_NAME to $file"
pg_dump "$DB_NAME" | gzip > "$file"          # pipefail makes a pg_dump failure fail the script

log "Deleting backups older than $KEEP_DAYS days"
find "$BACKUP_DIR" -name "${DB_NAME}-*.sql.gz" -mtime +"$KEEP_DAYS" -delete

log "Done"
```

Points to mention: configuration through environment variables with defaults, strict mode, `pipefail` catching a failed dump, quoted variables, and a narrow `find` pattern so rotation cannot delete unrelated files. The database password should come from a `.pgpass` file or a secrets manager, never be hard-coded.

## Scheduling with cron

```text
# m  h  dom mon dow  command
  30 2  *   *   *    /opt/scripts/backup.sh >> /var/log/backup.log 2>&1
```

This runs at 02:30 every day. Cron runs with a minimal environment, so use full paths, set needed variables in the script, and redirect output to a log. On systemd machines, **systemd timers** are an alternative with better logging. In Kubernetes, the equivalent is a **CronJob**.

## When not to use Bash

Once a script needs complex data structures, error handling across many steps, or unit tests, move it to Python or Go. A good rule: if it is longer than about a hundred lines or needs arrays of records, switch.

## Use ShellCheck

**ShellCheck** is a free linter that catches unquoted variables, useless `cat`, wrong test syntax and dozens of other bugs. Run it in your editor and in CI on every script.

## Interview questions

**Q:** What does `set -euo pipefail` do?

Exit on any failing command, treat unset variables as errors, and make a pipeline fail if any command in it fails.

**Q:** Why should you quote variables in shell?

Unquoted variables are split on whitespace and glob-expanded, so file names with spaces break and empty values can change a command's meaning, sometimes dangerously.

**Q:** How do you find the 10 most frequent IP addresses in a log?

`awk '{print $1}' access.log | sort | uniq -c | sort -rn | head -10`.

**Q:** How do you make sure a script always deletes its temporary files?

Create them with `mktemp` and register a cleanup function with `trap cleanup EXIT`.

**Q:** A script works in your terminal but fails under cron. Why?

Cron uses a minimal environment: a different PATH, no shell profile and a different working directory. Use absolute paths, set variables explicitly and log the output.

## Further reading

- [Bash Reference Manual (GNU)](https://www.gnu.org/software/bash/manual/bash.html) the official reference for every Bash feature
- [ShellCheck](https://www.shellcheck.net/) paste a script and see its bugs explained
