# AGENTS.md

The single source of guidance for agents working in this repository. `CLAUDE.md` imports it and adds nothing.

This is a collection of agent skills for product interfaces, one per directory under `skills/`. It ships through `npx skills add jakubkrehel/skills` and as the Claude Code plugin `interfaces`, so skills-CLI users type `/better-interface` and plugin users `/interfaces:better-interface`.

## Run the checks before you finish

```bash
node scripts/lint.mjs --base origin/main
node --test scripts/lint.test.mjs
```

The linter enforces every mechanical convention, so none of them is written down here. That covers frontmatter, the README line, the invocation switches, links, required sections, mirrored texts, shared thresholds, sentence length and punctuation.

`--base` fails when `skills/` changed and `version` in `.claude-plugin/plugin.json` did not. `claude plugin update` compares that number and nothing else, so an unbumped change never reaches plugin users. After touching a manifest, also run `claude plugin validate .`.

A check that fails on prose you believe is right is a bug in the check. Fix `scripts/lint.mjs` and add the case to `scripts/lint.test.mjs`. A mistake you see twice becomes a check there, never a new sentence here.

## Knowledge or procedure

A domain skill holds knowledge, what is true about typography, color or layout, and takes the `better-*` prefix. A verb skill holds a procedure, such as reviewing a change or exploring variants. A procedure inside a domain skill is a candidate for extraction. A domain rule inside a verb skill belongs to its owner.

## One rule, one skill

Each rule lives in exactly one skill, and every `SKILL.md` names the siblings that own adjacent topics in its hand-off line. Read those lines before adding a rule, and put it with the owner. Other skills name the hand-off or a secondary effect, by skill name in backticks, because each directory ships on its own.

A skill may keep a fact its own output cannot be produced without, such as a threshold it reports against, with the owner named beside it. A recipe or a longer restatement of a sibling's rule never qualifies. That is why the three review formats and the contrast thresholds overlap on purpose.

Where a concern crosses domains, requirements sit with `better-accessibility` and recipes with the domain that builds the thing. Accessibility says when contrast, reduced motion or a pointer alternative is required. `better-colors` and `better-motion` say how to measure or build it.

## What an entry file says

- **A two-sentence opener** on what the skill is and what it does. Never what the domain means or why it matters.
- **A calibration line** on how hard to press. It says which values are exact, what counts as a finding versus a preference and when the right answer is to write nothing. Give it a heading that carries its own point, such as `Evidence, not taste`.
- **Headings that carry the point**, such as `Native elements first` over `Semantics`. Number them only where the steps run in order.
- **A `Before you finish` table** whose left column is a detection pattern, something to search the code for. A row that repeats the principle above it is cut.

A principle states the rule and links its recipe at the point of need. It never restates the supporting file in shorter form, and the supporting file never restates it in longer form. Point at a principle by its heading in bold.

## Who starts a skill

A user-invoked skill can invoke model-invoked skills but can never reach another user-invoked one. Make a skill user-invoked when only a person knows it is wanted. That means it writes throwaway code, runs unattended, commits or reads private history. `better-interface` stays model-invoked because `interface-review` hands its review up to it.

## How the prose reads

- Principles are prescriptive, with exact properties and values. Requirements may be unconditional. A design heuristic names its context and its escape conditions before it gives values.
- Skills tell agents to match the target project's styling system, never to impose one.
- A `description` is one or two plain sentences on what the skill does for the user, with no trigger list.
- Prefer wording that cannot go stale, such as "every skill in this repository" over a count.
- No parentheses or mid-sentence colons standing in for an em dash. End the sentence or use a comma.
- Before adding a sentence, check that the file does not already say it.
- After an edit, read each sentence and ask what it changes. Cut one that cannot be restated as an instruction, a fact or a number. Cut one that could sit unchanged in another project's docs.
