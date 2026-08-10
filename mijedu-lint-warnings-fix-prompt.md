# Task: Fix ESLint warnings (46 total)

Two rules only: `react-hooks/exhaustive-deps` and `react-refresh/only-export-components`. Do not touch `@typescript-eslint/no-explicit-any` errors — that's a separate task.

Work file-by-file, run lint after each file, commit/checkpoint per file or small group so changes are reviewable individually.

---

## 1. `react-refresh/only-export-components`

**What it means:** a file exports something other than React components (a constant, a hook, a type, a util function) alongside a component. This breaks Fast Refresh.

**Fix pattern:**
- Find the non-component export(s) flagged in the file.
- Move each one to an appropriate separate file (e.g. constants → `constants.ts`, a hook defined inline → its own file under `hooks/`, shared types → `types.ts`).
- Update the import in the original file and anywhere else that used that export.
- Re-run lint on the file to confirm the warning is gone and nothing else broke.

**Do not** just rename or restructure the component to force it to be the only export if that changes its public API or how it's imported elsewhere — check call sites first.

## 2. `react-hooks/exhaustive-deps`

**What it means:** a `useEffect`, `useCallback`, or `useMemo` is missing a dependency it actually uses, or has one it doesn't need.

**Fix pattern, in this order of preference:**
1. **Missing dependency, safe to add:** just add it to the array. This is the common case.
2. **Missing dependency, but adding it causes an infinite loop or unwanted re-runs:** don't just silence with `eslint-disable-next-line`. Instead, check whether the value should be wrapped in `useCallback`/`useMemo` at its source, or whether the effect logic should read the value via a ref instead of a dependency (for cases like "run once, but read latest value").
3. **Genuinely intentional omission** (rare): only use `// eslint-disable-next-line react-hooks/exhaustive-deps` with a one-line comment explaining *why* it's safe to omit. Don't blanket-disable without a stated reason — this is the exception, not the default fix.

**Important:** if fixing a missing dependency changes when/how often an effect runs, actually test that component's behavior after the fix — this rule occasionally surfaces a real stale-closure bug where the old code was silently using outdated state/props. Flag any case where the "fix" noticeably changes behavior rather than just satisfying the linter, and note it in the commit message so it gets a second look.

---

## Process

1. Run `npx eslint . --quiet` filtered to just these two rules (or filter output) to get the full current list with file paths and line numbers.
2. Fix in batches of ~5-10 files at a time.
3. After each batch: run lint again to confirm those warnings are cleared and no new errors were introduced, and do a quick smoke test of any component whose effect timing changed.
4. Report back per batch: files touched, warnings cleared, and flag any case from rule 2.3 above (genuine behavior change) for manual review.

## Out of scope

- `@typescript-eslint/no-explicit-any` errors (181 of them) — separate task, do not fix opportunistically here even if you notice one in a file you're already editing.
- No new features, no refactors beyond what's needed to clear these two rules.
