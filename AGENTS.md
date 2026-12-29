# AGENTS.md

## Run the checks before you finish

```bash
node scripts/lint.mjs --base origin/main
node --test scripts/lint.test.mjs
```

The linter holds every mechanical convention and none is repeated here. After touching a manifest, also run `claude plugin validate .`.

A check that fails on prose you believe is right is a bug in the check. Fix `scripts/lint.mjs` and add the case to `scripts/lint.test.mjs`. A mistake you see twice becomes a check there, never a new sentence here.

## Where a rule lives

- A domain skill holds knowledge and is named `better-*`. A verb skill holds a procedure. Move a procedure out of a domain skill and a domain rule out of a verb skill.
- Each rule lives in one skill. Every `SKILL.md` names the siblings that own adjacent topics near its top. Read those lines before adding a rule and put it with its owner.
- Each directory ships on its own. A skill may keep a fact its output cannot be produced without, with the owner named beside it. That is why the review formats and contrast thresholds overlap. A recipe or a longer restatement never qualifies.

## What an entry file says

- **A two-sentence opener** on what the skill is and does, never what the domain means or why it matters.
- **A calibration section** that says which values are exact, what counts as a finding over a preference and when to write nothing. Its heading carries its own point, such as `Evidence, not taste`.
- **Headings that carry the point**, such as `Native elements first` over `Semantics`. Number them only where the steps run in order.
- **A `Before you finish` table** whose left column is something to search the code for, never the principle again.
- **Principles that link their recipe** where it is needed. The entry file and the supporting file never restate each other.

## Who starts a skill

Make a skill user-invoked when only a person knows it is wanted, such as one that writes throwaway code, runs unattended, commits or reads private history. No skill can start a user-invoked one. That is why `better-interface` stays model-invoked, since `interface-review` hands its review up to it.

## How the prose reads

- Principles give exact properties and values. A requirement may be unconditional. A design heuristic names its context and its escape conditions first.
- Skills match the target project's styling system and never impose one.
- A `description` is one or two plain sentences on what the skill does for the user, with no trigger list.
- Prefer wording that cannot go stale, such as "every skill in this repository" over a count.
- No parentheses or mid-sentence colons standing in for an em dash.
- After an edit, cut a sentence the file already says elsewhere, one that is not an instruction, a fact or a number and one that could sit unchanged in another project's docs.
