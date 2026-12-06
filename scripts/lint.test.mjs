import assert from "node:assert/strict";
import { cpSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { lint, punctuationProblems, sentences } from "./lint.mjs";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..");

function mutated(file, edit) {
  const root = mkdtempSync(join(tmpdir(), "skills-lint-"));
  for (const entry of [".claude-plugin", "skills", "README.md", "AGENTS.md", "opencode.json"]) {
    cpSync(join(repo, entry), join(root, entry), { recursive: true });
  }
  writeFileSync(join(root, file), edit(readFileSync(join(root, file), "utf8")));
  return lint(root).join("\n");
}

test("the repository passes", () => {
  assert.deepEqual(lint(repo), []);
});

test("a code span counts as one word and a link does not hide a sentence break", () => {
  const long = Array.from({ length: 31 }, () => "word").join(" ");
  assert.equal(sentences(`${long}.`)[0].words, 31);
  assert.equal(sentences("Use `a b c d e` here. [file.md](file.md) holds the rest.").length, 2);
  assert.equal(sentences("Use `a b c d e` here.")[0].words, 3);
});

test("punctuation", () => {
  const messages = (text) => punctuationProblems(text).map((p) => p.message);
  assert.deepEqual(messages("Scale `0.25`\u2013`1` over 150\u2013200ms."), []);
  assert.deepEqual(messages("Fast \u2013 but not too fast."), ["en dash outside a numeric range"]);
  assert.deepEqual(messages("Fast \u2014 but not too fast."), ["em dash"]);
  assert.deepEqual(messages("It\u2019s fast."), ["curly quote"]);
  assert.deepEqual(messages("Surfaces, icons, and motion."), ["serial comma"]);
  assert.deepEqual(messages("Read every state, walk each one, and report the rest."), []);
});

const cases = [
  ["a description that drifts from its README line", "skills/better-ui/SKILL.md", (t) => t.replace("Polishes surfaces", "Polishes all surfaces"), /line for "better-ui" must read/],
  ["a name that drifts from its directory", "skills/break/SKILL.md", (t) => t.replace("name: break", "name: breaks"), /must match directory/],
  ["one half of the user-invoked switch", "skills/break/SKILL.md", (t) => t.replace("disable-model-invocation: true\n", ""), /must be set together/],
  ["a cross-skill relative link", "skills/better-ui/SKILL.md", (t) => `${t}\n[layout](../better-layout/SKILL.md)\n`, /leaves the skill directory/],
  ["a broken anchor", "skills/better-ui/SKILL.md", (t) => t.replace("surfaces.md#image-outlines", "surfaces.md#nope"), /broken anchor/],
  ["a supporting file nothing links to", "skills/better-ui/SKILL.md", (t) => t.replaceAll("(icons.md", "(surfaces.md"), /not linked from anywhere/],
  ["a missing Reporting section", "skills/better-ui/SKILL.md", (t) => t.replace("## Reporting", "## Output"), /needs a `## Reporting` section/],
  ["a sentence over the ceiling", "skills/better-ui/SKILL.md", (t) => `${t}\n${Array.from({ length: 31 }, () => "word").join(" ")}.\n`, /sentence has 31 words/],
  ["a principle pointed at by number", "skills/better-ui/SKILL.md", (t) => `${t}\nSee principle 3.\n`, /by number/],
  ["a sibling skill that does not exist", "skills/better-ui/SKILL.md", (t) => `${t}\nThat belongs to \`better-forms\`.\n`, /does not exist/],
  ["a mirrored file edited alone", "skills/variant/picker.md", (t) => t.replace(/^- .*$/gm, "- changed"), /drifted from/],
  ["a mirrored paragraph edited alone", "skills/break/SKILL.md", (t) => t.replace("A scratch route inside the app holds the real component,", "A scratch route inside the app holds the real component"), /word for word/],
  ["a contrast threshold changed in one skill", "skills/better-colors/contrast.md", (t) => t.replace("| Text | 4.5:1 |", "| Text | 4:1 |"), /shared contrast threshold/],
  ["a README line for a skill that is gone", "README.md", (t) => t.replaceAll("better-ui", "better-uix"), /no line for skill "better-ui"/],
];

for (const [name, file, edit, expected] of cases) {
  test(`rejects ${name}`, () => assert.match(mutated(file, edit), expected));
}
