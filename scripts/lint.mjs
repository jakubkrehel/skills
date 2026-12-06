#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const MAX_SENTENCE_WORDS = 30;
const LINK_START = "\u0001";

const DOMAIN_SKILLS_PREFIX = "better-";
const ORCHESTRATOR = "better-interface";

// Each pair is one text with the noun swapped. The lines still differing after
// the swap are the example markup, so the ceiling is their count.
const MIRRORED_NOUNS = /(?<![A-Za-z])(variants?|states?|picker|switcher|piece|component)(?![A-Za-z])/gi;
const MIRRORED_FILES = [
  {
    a: "skills/variant/picker.md",
    b: "skills/state-machine/switcher.md",
    maxDifferingLines: 10,
  },
];
const MIRRORED_PARAGRAPHS = [
  {
    files: ["skills/break/SKILL.md", "skills/state-machine/SKILL.md"],
    startsWith: "A scratch route inside the app holds the real component",
  },
];

// Both skills report against these, so both must carry all of them.
const SHARED_CONTRAST_ROWS = [
  { files: ["skills/better-accessibility/SKILL.md", "skills/better-colors/contrast.md"], pattern: /\|[^|\n]*\bText\b[^|\n]*\|\s*4\.5:1\s*\|/ },
  { files: ["skills/better-accessibility/SKILL.md", "skills/better-colors/contrast.md"], pattern: /Large text, at least `24px` or `18\.67px` bold \| 3:1 \|/ },
  { files: ["skills/better-accessibility/SKILL.md", "skills/better-colors/contrast.md"], pattern: /\|[^|\n]*UI component[^|\n]*\|\s*3:1\s*\|/ },
];

export function parseFrontmatter(text) {
  const match = text.match(/^---\n([\s\S]*?)\n---\n/);
  if (!match) return null;
  const fields = {};
  for (const line of match[1].split("\n")) {
    const kv = line.match(/^([A-Za-z_-]+):\s*(.*)$/);
    if (kv) fields[kv[1]] = kv[2].replace(/^"(.*)"$/, "$1");
  }
  return { fields, body: text.slice(match[0].length) };
}

export function stripCode(text) {
  return text
    .replace(/^---\n[\s\S]*?\n---\n/, "")
    .replace(/^([ \t]*)(```|~~~)[\s\S]*?^\1\2[ \t]*$/gm, "")
    .replace(/<!--[\s\S]*?-->/g, "");
}

export function proseOnly(text) {
  return stripCode(text)
    .replace(/^[ \t]*>[ \t]?/gm, "")
    .replace(/`[^`\n]*`/g, "CODE")
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, `${LINK_START}$1`);
}

export function sentences(text) {
  const out = [];
  const blocks = proseOnly(text).split(/\n\s*\n|\n(?=\s*(?:[-*]|\d+\.)\s)|\n(?=\|)|\n(?=#)/);
  for (const block of blocks) {
    if (/^\s*\|/.test(block)) {
      for (const cell of block.split("|")) pushSentences(cell, out);
    } else {
      pushSentences(block.replace(/^\s*(?:[-*]|\d+\.|#+|>)\s+/, ""), out);
    }
  }
  return out;
}

function pushSentences(chunk, out) {
  const flat = chunk.replace(/\s+/g, " ").trim();
  if (!flat) return;
  for (const raw of flat.split(/(?<=[.!?]["')*]*)\s+(?=[A-Z`*"'(\[\u0001])/)) {
    const s = raw.replaceAll(LINK_START, "");
    const words = s.split(" ").filter((w) => /[A-Za-z0-9]/.test(w));
    if (words.length) out.push({ text: s, words: words.length });
  }
}

export function punctuationProblems(text) {
  const problems = [];
  const prose = proseOnly(text).replaceAll(LINK_START, "");
  prose.split("\n").forEach((line, i) => {
    if (/\u2014/.test(line)) problems.push({ line: i + 1, message: "em dash" });
    if (/[\u2018\u2019\u201C\u201D]/.test(line)) problems.push({ line: i + 1, message: "curly quote" });
    if (/\u2013/.test(line.replace(/(?:[0-9a-z%)]|CODE)\u2013(?:[0-9(]|CODE)/g, ""))) {
      problems.push({ line: i + 1, message: "en dash outside a numeric range" });
    }
    // Single-word items only: a comma before "and" between clauses is correct.
    if (/\b(?!CODE\b)\w+, (?!CODE\b)\w+, (?:and|or) \w+/.test(line)) problems.push({ line: i + 1, message: "serial comma" });
  });
  return problems;
}

export function headingProblems(text) {
  const problems = [];
  stripCode(text)
    .split("\n")
    .forEach((line) => {
      const m = line.match(/^(#{1,6})\s+(.*)$/);
      if (!m) return;
      const title = m[2].replace(/`[^`]*`/g, "").replace(/^\d+\.\s*/, "");
      const words = title.split(/\s+/).filter(Boolean);
      const capitalised = words.slice(1).filter((w) => /^[A-Z][a-z]+$/.test(w));
      if (words.length >= 4 && capitalised.length >= words.length - 2) {
        problems.push(`heading is not sentence case: "${m[2]}"`);
      }
      if (/^Common mistakes$/i.test(title)) problems.push('heading "Common mistakes" must be "Before you finish"');
    });
  return problems;
}

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

function slugs(text) {
  return new Set(
    stripCode(text)
      .split("\n")
      .filter((l) => /^#{1,6}\s/.test(l))
      .map((l) =>
        l
          .replace(/^#+\s+/, "")
          .toLowerCase()
          .replace(/[^\w\- ]/g, "")
          .replace(/ /g, "-"),
      ),
  );
}

export function lint(root, { baseRef } = {}) {
  const errors = [];
  const fail = (file, message) => errors.push(`${file}: ${message}`);
  const read = (p) => readFileSync(join(root, p), "utf8");

  const skillsDir = join(root, "skills");
  const skillNames = readdirSync(skillsDir).filter((n) => statSync(join(skillsDir, n)).isDirectory());
  const readme = read("README.md");

  const plugin = JSON.parse(read(".claude-plugin/plugin.json"));
  const marketplace = JSON.parse(read(".claude-plugin/marketplace.json"));
  if (plugin.name !== "interfaces") fail(".claude-plugin/plugin.json", 'name must be "interfaces"');
  if (marketplace.name !== plugin.name || marketplace.plugins?.[0]?.name !== plugin.name) {
    fail(".claude-plugin/marketplace.json", "marketplace and plugin names must match plugin.json");
  }
  if (!/^\d+\.\d+\.\d+$/.test(plugin.version ?? "")) fail(".claude-plugin/plugin.json", "version must be MAJOR.MINOR.PATCH");
  const opencode = JSON.parse(read("opencode.json"));
  if (!opencode.skills?.paths?.includes("skills")) fail("opencode.json", 'skills.paths must include "skills"');

  for (const name of skillNames) {
    const dir = `skills/${name}`;
    const entry = `${dir}/SKILL.md`;
    if (!existsSync(join(root, entry))) {
      fail(dir, "missing SKILL.md");
      continue;
    }
    const text = read(entry);
    const fm = parseFrontmatter(text);
    if (!fm) {
      fail(entry, "missing frontmatter");
      continue;
    }
    const { fields, body } = fm;
    if (fields.name !== name) fail(entry, `frontmatter name "${fields.name}" must match directory "${name}"`);
    if (!fields.description) fail(entry, "missing description");

    const h1 = body.match(/^# (.+)$/m);
    if (!h1) fail(entry, "missing H1");
    else if (/[:`]|\u2014/.test(h1[1])) fail(entry, `H1 must be a plain name: "${h1[1]}"`);

    const yamlPath = `${dir}/agents/openai.yaml`;
    let implicitOff = false;
    if (!existsSync(join(root, yamlPath))) fail(dir, "missing agents/openai.yaml");
    else {
      const yaml = read(yamlPath);
      const display = yaml.match(/display_name:\s*"?([^"\n]+)"?/)?.[1] ?? "";
      if (display.toLowerCase().replace(/\s+/g, "-") !== name) {
        fail(yamlPath, `display_name "${display}" must be the skill name "${name}" in title case`);
      }
      implicitOff = /allow_implicit_invocation:\s*false/.test(yaml);
    }
    const modelOff = fields["disable-model-invocation"] === "true";
    if (modelOff !== implicitOff) {
      fail(entry, "disable-model-invocation and policy.allow_implicit_invocation: false must be set together");
    }

    const readmeLine = readme.split("\n").find((l) => l.startsWith(`- [**${name}**](skills/${name}/SKILL.md):`));
    if (!readmeLine) fail("README.md", `no line for skill "${name}"`);
    else {
      const plain = readmeLine.replace(/^- \[\*\*[^*]+\*\*\]\([^)]+\):\s*/, "").replace(/\*\*/g, "");
      const expected = fields.description + (modelOff ? " User-invoked." : "");
      if (plain !== expected) fail("README.md", `line for "${name}" must read: ${expected}`);
    }

    const isDomain = name.startsWith(DOMAIN_SKILLS_PREFIX) && name !== ORCHESTRATOR;
    if (isDomain) {
      if (!/^## Reporting$/m.test(body)) fail(entry, "domain skill needs a `## Reporting` section");
      if (!body.includes("(reporting.md)")) fail(entry, "domain skill must link reporting.md");
      if (!existsSync(join(root, dir, "reporting.md"))) fail(dir, "domain skill needs reporting.md");
    }
    const table = body.match(/^## Before you finish\n+((?:\|.*\n?)+)/m);
    if (isDomain && !table) fail(entry, "domain skill needs a `## Before you finish` table");
    if (table && table[1].split("\n")[0].split("|").length - 2 !== 2) {
      fail(entry, "`Before you finish` table must have two columns");
    }

    const files = walk(join(root, dir)).filter((f) => f.endsWith(".md"));
    const linked = new Set([join(root, entry)]);
    for (const file of files) {
      const rel = relative(root, file);
      const content = readFileSync(file, "utf8");
      const noCode = stripCode(content).replace(/`[^`\n]*`/g, "");
      for (const [, target] of noCode.matchAll(/\]\(([^)\s]+)\)/g)) {
        if (/^(https?:|mailto:)/.test(target)) continue;
        const [path, hash] = target.split("#");
        const dest = path ? resolve(dirname(file), path) : file;
        if (!dest.startsWith(join(root, dir) + "/")) {
          fail(rel, `link leaves the skill directory: ${target}. Name the sibling skill in backticks instead`);
          continue;
        }
        if (!existsSync(dest)) {
          fail(rel, `broken link: ${target}`);
          continue;
        }
        linked.add(dest);
        if (hash && !slugs(readFileSync(dest, "utf8")).has(hash)) fail(rel, `broken anchor: ${target}`);
      }
      for (const [, ref] of noCodeRefs(content)) {
        if (/^(better-[a-z-]+)$/.test(ref) && !skillNames.includes(ref) && !/[.*]/.test(ref)) {
          fail(rel, `names a skill that does not exist: \`${ref}\``);
        }
      }
      if (/\bprinciples? #?\d+\b/i.test(proseOnly(content))) {
        fail(rel, "points at a principle by number. Use its heading in bold");
      }
      lintProse(rel, content, fail);
    }
    for (const file of files) {
      if (!linked.has(file)) fail(relative(root, file), "supporting file is not linked from anywhere in its skill");
    }
  }

  for (const line of readme.split("\n")) {
    const m = line.match(/^- \[\*\*([^*]+)\*\*\]\(skills\//);
    if (m && !skillNames.includes(m[1])) fail("README.md", `lists a skill with no directory: ${m[1]}`);
  }

  for (const { a, b, maxDifferingLines } of MIRRORED_FILES) {
    const la = read(a).split("\n");
    const lb = read(b).split("\n");
    if (la.length !== lb.length) {
      fail(a, `must mirror ${b} line for line (${la.length} lines against ${lb.length})`);
      continue;
    }
    const swap = (l) => l.replace(MIRRORED_NOUNS, "X");
    const differing = la.filter((l, i) => swap(l) !== swap(lb[i])).length;
    if (differing > maxDifferingLines) fail(a, `drifted from ${b}: ${differing} lines differ, at most ${maxDifferingLines} may`);
  }
  for (const { files, startsWith } of MIRRORED_PARAGRAPHS) {
    const paragraphs = files.map((f) => read(f).split("\n").find((l) => l.startsWith(startsWith)));
    if (paragraphs.some((p) => !p) || new Set(paragraphs).size !== 1) {
      fail(files[0], `paragraph starting "${startsWith}" must match ${files[1]} word for word`);
    }
  }
  for (const { files, pattern } of SHARED_CONTRAST_ROWS) {
    for (const f of files) if (!pattern.test(read(f))) fail(f, `missing shared contrast threshold row ${pattern}`);
  }

  for (const doc of ["AGENTS.md"]) if (existsSync(join(root, doc))) lintProse(doc, read(doc), fail, { sentenceLength: false });

  if (baseRef) {
    const git = (...args) => execFileSync("git", args, { cwd: root, encoding: "utf8" });
    const changed = git("diff", "--name-only", `${baseRef}...HEAD`).split("\n").filter(Boolean);
    const dirty = git("status", "--porcelain").split("\n").filter(Boolean).map((l) => l.slice(3));
    if ([...changed, ...dirty].some((f) => f.startsWith("skills/"))) {
      const before = JSON.parse(git("show", `${baseRef}:.claude-plugin/plugin.json`)).version;
      if (before === plugin.version) {
        fail(".claude-plugin/plugin.json", `skills/ changed since ${baseRef} but version is still ${before}. Bump it`);
      }
    }
  }

  return errors;
}

function noCodeRefs(content) {
  return stripCode(content).matchAll(/`([^`\n]+)`/g);
}

function lintProse(file, content, fail, { sentenceLength = true } = {}) {
  for (const s of sentenceLength ? sentences(content) : []) {
    if (s.words > MAX_SENTENCE_WORDS) fail(file, `sentence has ${s.words} words, limit ${MAX_SENTENCE_WORDS}: "${s.text.slice(0, 70)}..."`);
  }
  for (const p of punctuationProblems(content)) fail(file, `${p.message} (prose line ${p.line})`);
  for (const h of headingProblems(content)) fail(file, h);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
  const baseIndex = process.argv.indexOf("--base");
  const errors = lint(root, { baseRef: baseIndex > -1 ? process.argv[baseIndex + 1] : undefined });
  for (const e of errors) console.error(e);
  console.error(errors.length ? `\n${errors.length} problem${errors.length === 1 ? "" : "s"}` : "lint: ok");
  process.exit(errors.length ? 1 : 0);
}
