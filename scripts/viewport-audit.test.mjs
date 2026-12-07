// Fixtures for skills/viewport-audit/audit.js. Each one renders a small page at
// one width and names the checks the probe must and must not raise.
// Needs Playwright, so it is skipped where that is not installed. The
// viewport-audit workflow installs it and runs this file:
//   node --test scripts/viewport-audit.test.mjs
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const AUDIT = process.env.AUDIT_JS || resolve(repo, "skills/viewport-audit/audit.js");

let chromium;
try {
  ({ chromium } = createRequire(import.meta.url)("playwright"));
} catch {
  chromium = null;
}

const base = (body, head = '') => `<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1"><style>*{box-sizing:border-box}body{margin:0;font:16px/1.5 system-ui}${head}</style></head><body>${body}</body></html>`;
const cases = [
  { name: 'clean page', w: 320, html: base('<main style="padding:16px"><h1>Hello</h1><p>Some text that wraps fine on a narrow screen without any trouble at all.</p><button style="height:40px;padding:0 16px">Save</button></main>'), none: true },
  { name: 'fixed width box', w: 320, html: base('<div id="x" style="width:480px;background:#eee">wide</div>'), yes: { overflow: '#x' } },
  { name: 'nowrap heading ink', w: 320, html: base('<h1 id="x" style="white-space:nowrap;font-size:48px">Get paid without paperwork</h1>'), yes: { overflow: '#x' } },
  { name: 'stretched ancestor names the table', w: 320, html: base('<div style="display:flex"><div style="flex:1"><div style="padding:16px"><h2>Title</h2><div><table id="t"><tr><td style="white-space:nowrap">aaaaaaaaaaaaaaaaaaaa</td><td style="white-space:nowrap">bbbbbbbbbbbbbbbbbbbbbbbb</td><td style="white-space:nowrap">cccccccccccccccccccccc</td></tr></table></div></div></div></div>'), yes: { overflow: '#t' } },
  { name: 'scroll container is not overflow', w: 320, html: base('<div id="s" style="overflow-x:auto"><table style="min-width:700px"><tr><td>a</td></tr></table></div>'), yes: { scrollers: '#s' }, no: ['overflow'] },
  { name: 'masked by root overflow hidden', w: 320, html: base('<div id="x" style="width:500px;background:#eee">This text is cut off by the root and cannot be reached</div>', 'html,body{overflow-x:hidden}'), yes: { overflow: '#x' }, detail: /hidden by overflow on the root/ },
  { name: 'decorative clipped blob is quiet', w: 320, html: base('<section style="position:relative;overflow:hidden;height:300px"><div style="position:absolute;width:900px;height:900px;left:-200px;background:radial-gradient(red,transparent);filter:blur(40px)"></div><h1>Title</h1></section>'), none: true },
  { name: 'off-canvas drawer clipped by root is quiet', w: 320, html: base('<nav style="position:fixed;top:0;right:0;width:280px;height:100%;transform:translateX(100%);background:#fff"><a href="#">Link</a></nav><p>Body</p>', 'body{overflow-x:hidden}'), no: ['overflow', 'offscreen'] },
  { name: 'dialog wider than viewport', w: 375, html: base('<div id="o" style="position:fixed;inset:0;display:grid;place-items:center;background:rgba(0,0,0,.4)"><div style="width:560px;background:#fff;padding:24px"><h2>Talk to sales</h2><button>Send message</button></div></div>'), yes: { offscreen: '#o' } },
  { name: 'dialog taller than viewport, no scroll', w: 844, h: 390, html: base('<div id="o" style="position:fixed;inset:0;display:grid;place-items:center"><div style="width:400px;height:700px;background:#eee;padding:24px;display:flex;flex-direction:column;justify-content:space-between"><h2>Title</h2><button>Send</button></div></div>'), yes: { offscreen: '#o' } },
  { name: 'dialog that scrolls is fine', w: 844, h: 390, html: base('<div style="position:fixed;inset:0;overflow-y:auto"><div style="width:400px;height:700px;margin:auto;background:#eee;padding:24px;display:flex;flex-direction:column;justify-content:space-between"><h2>Title</h2><button style="height:40px">Send</button></div></div>'), no: ['offscreen'] },
  { name: 'fixed height clips text', w: 320, html: base('<p id="x" style="height:40px;overflow:hidden;width:200px">For agencies with many clients and an accountant who needs access to everything.</p>'), yes: { clipped: '#x' } },
  { name: 'ellipsis is truncated not clipped', w: 320, html: base('<p id="x" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;width:200px">For agencies with many clients and an accountant.</p>'), yes: { truncated: '#x' }, no: ['clipped'] },
  { name: 'line clamp is truncated not clipped', w: 320, html: base('<p id="x" style="display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;width:200px">For agencies with many clients and an accountant who needs access to everything in it.</p>'), yes: { truncated: '#x' }, no: ['clipped'] },
  { name: 'sr-only is ignored', w: 320, html: base('<a href="#main" style="position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0">Skip to content</a><p>Body</p>'), none: true },
  { name: 'text spills a fixed-height button', w: 320, html: base('<button id="x" style="height:40px;width:90px;border:1px solid;background:#06f;color:#fff;padding:0">Start your 14-day free trial today</button>'), yes: { spill: '#x', wrapped: '#x' } },
  { name: 'tight leading heading is not spill', w: 800, html: base('<h1 style="font-size:72px;line-height:1;background:#eee">Tight heading</h1>'), no: ['spill'] },
  { name: 'overlapping text', w: 320, html: base('<div style="position:relative;height:60px"><span id="a">€48,290.00 outstanding</span><span id="b" style="position:absolute;left:40px;top:0">€6,115.50 overdue</span></div>'), yes: { overlap: '#a' } },
  { name: 'badge on avatar and text on image are not overlap', w: 320, html: base('<div style="position:relative;width:200px"><img alt="" width="200" height="100" src="data:image/svg+xml,<svg xmlns=%22http://www.w3.org/2000/svg%22 width=%22200%22 height=%22100%22/>"><h2 style="position:absolute;left:8px;bottom:8px;margin:0">Caption</h2></div>'), no: ['overlap'] },
  { name: 'floating label over input is not overlap', w: 320, html: base('<div style="position:relative"><label for="i" style="position:absolute;left:12px;top:10px">Email</label><input id="i" style="height:44px;width:240px"></div>'), no: ['overlap'] },
  { name: 'sticky header does not overlap content', w: 320, html: base('<header style="position:sticky;top:0;background:#fff;height:56px"><a href="#" style="display:inline-block;padding:16px">Home</a></header><p style="margin-top:-20px">Content tucked under</p>'), no: ['overlap'] },
  { name: 'distorted image', w: 320, html: base('<img id="x" alt="" style="width:300px;height:300px" src="data:image/svg+xml,<svg xmlns=%22http://www.w3.org/2000/svg%22 width=%22600%22 height=%22300%22><rect width=%22600%22 height=%22300%22 fill=%22red%22/></svg>">'), yes: { distorted: '#x' } },
  { name: 'object-fit cover is not distorted', w: 320, html: base('<img alt="" style="width:300px;height:300px;object-fit:cover" src="data:image/svg+xml,<svg xmlns=%22http://www.w3.org/2000/svg%22 width=%22600%22 height=%22300%22/>">'), no: ['distorted'] },
  { name: 'small target', w: 320, html: base('<p>Filters</p><button id="x" style="height:18px;width:18px;padding:0;border:0;margin:20px">x</button>'), yes: { targets: '#x' } },
  { name: 'small target extended by pseudo element', w: 320, html: base('<p>Filters</p><button id="x" style="position:relative;height:18px;width:18px;padding:0;border:0;margin:30px">x</button>', '#x::after{content:"";position:absolute;inset:-13px}'), no: ['targets'] },
  { name: 'inline link in a sentence is not a target', w: 320, html: base('<p>Read the <a href="#">terms</a> before you continue.</p>'), no: ['targets'] },
  { name: 'checkbox in label is not a target', w: 320, html: base('<label style="display:flex;gap:8px;padding:12px"><input type="checkbox"> Remember me</label>'), no: ['targets'] },
  { name: 'long lines', w: 1920, html: base('<p id="x" style="padding:0 16px">' + 'Most studios set their payment terms once and never think about them again. '.repeat(12) + '</p>'), yes: { longLines: '#x' } },
  { name: 'capped measure is quiet', w: 1920, html: base('<p style="max-width:65ch;margin:auto">' + 'Most studios set their payment terms once and never think about them again. '.repeat(12) + '</p>'), no: ['longLines', 'lopsided'] },
  { name: 'squeezed column', w: 320, html: base('<div style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px;padding:8px"><p id="x">Turn a tracked project into a branded invoice</p><p>b</p><p>c</p><p>d</p></div>'), yes: { squeezed: '#x' } },
  { name: 'orphan in grid', w: 800, html: base('<div id="g" style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px">' + '<div style="height:80px;background:#eee">card</div>'.repeat(7) + '</div>'), yes: { orphan: '#g' } },
  { name: 'full grid and centered flex row are not orphans', w: 800, html: base('<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px">' + '<div style="height:80px;background:#eee">card</div>'.repeat(6) + '</div><ul style="list-style:none;padding:0"><li style="display:flex;align-items:center;gap:8px"><div style="width:32px;height:32px;background:#ccc"></div><div><b>Name</b><br>detail</div><span>€12</span></li></ul>'), no: ['orphan'] },
  { name: 'nav wraps to two rows', w: 500, html: base('<header><nav id="n" style="display:flex;flex-wrap:wrap;gap:24px">' + '<a href="#" style="padding:8px 0">Navigation item</a>'.repeat(6) + '</nav></header>'), yes: { wrapped: '#n' } },
  { name: 'lopsided wide page', w: 1920, html: base('<main style="max-width:640px;padding:24px"><h1>Settings</h1><p>Company name and other fields live here on the left.</p></main>'), yes: { lopsided: 'body' } },
  { name: 'centered page is not lopsided', w: 1920, html: base('<main style="max-width:640px;margin:auto;padding:24px"><h1>Settings</h1><p>Company name and other fields live here.</p></main>'), no: ['lopsided'] },
  { name: 'stretched input', w: 1920, html: base('<form style="padding:24px"><input id="x" style="width:100%;height:40px"></form>'), yes: { stretched: '#x' } },
  { name: 'sticky bars cover landscape phone', w: 844, h: 390, html: base('<header id="h" style="position:sticky;top:0;height:96px;background:#eee">Header</header><p style="height:2000px">Body</p><div style="position:fixed;bottom:0;left:0;right:0;height:80px;background:#ddd">Cookie bar</div>'), yes: { covered: 'body' } },
  { name: 'tiny vw text', w: 320, html: base('<p id="x" style="font-size:2.5vw">Fine print that shrinks with the viewport</p>'), yes: { tinyText: '#x' } },
  { name: 'upscaled raster', w: 1200, html: base('<img id="x" alt="" style="width:100%" src="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAGQAAAAyCAIAAAAlV+npAAAAa0lEQVR4nO3QQQkAMAzAwHqqfwcTNQv7hcFBBISbs6vHJj/4KFiwYOXBggUrDxYsWHmwYMHKgwULVh4sWLDyYMGClQcLFqw8WLBg5cGCBSsPFixYebBgwcqDBQtWHixYsPJgwYKVBwsWrLwLYJBZ6t/n/e8AAAAASUVORK5CYII=">'), yes: { upscaled: '#x' } },
  { name: 'no viewport meta', w: 320, html: '<!doctype html><html><body><p>hi</p></body></html>', note: /no viewport meta/ },
  { name: 'zoom blocked', w: 320, html: '<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1"></head><body><p>hi</p></body></html>', note: /blocks zoom/ },
  { name: 'rtl page is not flagged', w: 320, html: base('<main dir="rtl" style="padding:16px"><h1>مرحبا</h1><p>نص عربي يلتف بشكل طبيعي على شاشة ضيقة دون أي مشكلة على الإطلاق.</p></main>'), none: true },
  { name: 'horizontal carousel with snap is a scroller', w: 320, html: base('<div id="c" style="display:flex;gap:12px;overflow-x:auto;padding:0 16px">' + '<div style="flex:0 0 260px;height:120px;background:#eee">Card title</div>'.repeat(5) + '</div>'), yes: { scrollers: '#c' }, no: ['overflow', 'clipped'] },
  { name: 'select and inputs at normal size are quiet', w: 320, html: base('<form style="padding:16px;display:grid;gap:12px"><label>Name<input style="display:block;width:100%;height:40px"></label><label>Plan<select style="display:block;width:100%;height:40px"><option>Studio plan with a long name</option></select></label><button style="height:44px">Save changes</button></form>'), none: true },
  { name: 'text leaves a bordered card through a child', w: 800, html: base('<div style="display:flex;gap:8px"><div id="c" style="border:1px solid #ccc;width:150px;padding:8px"><div><span style="white-space:nowrap">€112,804.25 outstanding today</span></div></div><div style="border:1px solid #ccc;width:150px;padding:8px">ok</div></div>'), yes: { spill: '#c' } },
  { name: 'text inside its own scroller is not overflow', w: 1920, html: base('<main style="max-width:700px;margin:auto"><p>Intro paragraph that is short.</p><pre id="p" style="overflow-x:auto">' + 'curl https://api.example.com/v1/invoices -d customer=cus_123 '.repeat(8) + '</pre></main>'), yes: { scrollers: '#p' }, no: ['overflow', 'lopsided', 'spill'] },
  { name: 'page under an open dialog is not overlap', w: 800, html: base('<main style="padding:24px"><p>' + 'Page text under the scrim. '.repeat(40) + '</p></main><div style="position:fixed;inset:0;display:grid;place-items:center;background:rgba(0,0,0,.4)"><div style="width:400px;background:#fff;padding:24px"><h2>Talk to sales</h2><input style="width:100%;height:40px"><button style="height:40px;margin-top:12px">Send</button></div></div>'), no: ['overlap', 'offscreen'] },
  { name: 'clipped text does not overlap what follows', w: 320, html: base('<div style="width:200px"><p id="x" style="height:40px;overflow:hidden;margin:0">For agencies with many clients and an accountant who needs access to everything.</p><ul style="margin:0"><li>Unlimited invoices</li><li>Reminders</li></ul></div>'), yes: { clipped: '#x' }, no: ['overlap'] },
  { name: 'a spanning last row is not an orphan', w: 800, html: base('<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px"><label>First<input style="width:100%"></label><label>Last<input style="width:100%"></label><label style="grid-column:span 2">Email<input style="width:100%"></label></div>'), no: ['orphan'] },
  { name: 'in-flow link wholly past a masked edge', w: 320, html: base('<footer style="display:flex;justify-content:space-between;padding:20px"><span>© 2026 Trailhead Outfitters</span><nav id="n" style="display:flex;gap:24px"><a href="#">Shipping</a><a href="#">Returns</a><a href="#">Repairs</a><a href="#">Privacy</a><a id="c" href="#">Contact</a></nav></footer>', 'body{overflow-x:hidden}'), yes: { overflow: '#n' } },
  { name: 'wrapped nav spills below a fixed-height sticky header', w: 400, html: base('<header id="h" style="position:sticky;top:0;height:60px;background:#fff;display:flex"><nav style="display:flex;flex-wrap:wrap;gap:8px 24px">' + '<a href="#" style="padding:8px 0">Sleeping systems</a>'.repeat(6) + '</nav></header><h1>Gear for the long way round</h1>'), yes: { spill: '#h' } },
  { name: 'text under an opaque layer does not overlap it', w: 800, html: base('<div style="position:fixed;left:0;right:0;bottom:0;height:80px;background:#fff;z-index:1"><span>We use cookies to remember your cart and measure pages.</span></div><aside style="position:fixed;top:0;left:0;bottom:0;width:460px;background:#fff;z-index:2;display:flex;flex-direction:column;justify-content:flex-end"><button style="height:44px">Keep shopping</button></aside>'), no: ['overlap'] },
  { name: 'a badge hung outside its card is not spill', w: 800, html: base('<div style="position:relative;width:200px;margin:40px;border:1px solid #ccc;padding:16px">Card<span style="position:absolute;top:-10px;right:-30px;background:#c00;color:#fff;padding:2px 8px">New arrival</span></div>'), no: ['spill', 'overlap'] },
  { name: 'a stretched sibling does not hide the cause', w: 320, html: base('<div style="display:flex"><aside style="width:80px;flex:none">Nav</aside><div style="padding:16px"><h1>Settings</h1><section id="x" style="width:100vw;background:#eee">Danger zone</section></div></div>'), yes: { overflow: '#x' } },
  { name: 'a fixed width parent is named over its only child', w: 320, html: base('<div id="x" style="width:420px;padding:0 12px;background:#eee"><nav><a href="#" style="display:block;padding:12px 0">Features</a></nav></div>'), yes: { overflow: '#x' } },
  { name: 'a wide pre is reported once', w: 320, html: base('<article style="padding:16px"><pre id="x">const invoice = await ledgerly.invoices.create({ customer, lines, dueInDays: 30, currency })</pre></article>'), yes: { overflow: '#x' }, no: ['spill'] },
];

let browser;
before(async () => {
  if (chromium) browser = await chromium.launch();
});
after(async () => {
  if (browser) await browser.close();
});

const skip = chromium ? false : "Playwright is not installed";

async function open(html, width, height = 844) {
  const context = await browser.newContext({ viewport: { width, height } });
  await context.addInitScript({ path: AUDIT });
  const page = await context.newPage();
  let body = html;
  await page.route("http://fixture.test/**", (r) => r.fulfill({ contentType: "text/html; charset=utf-8", body }));
  const load = async (next = body) => {
    body = next;
    await page.goto("http://fixture.test/");
    await page.evaluate(() => __viewportAudit.settle());
  };
  await load();
  return { page, load, close: () => context.close() };
}

// A name no fixture raises is a typo, and ruling it out would always pass.
test("every check a fixture rules out is one another fixture raises", () => {
  const raised = new Set(cases.flatMap((c) => Object.keys(c.yes ?? {})));
  assert.deepEqual(cases.flatMap((c) => c.no ?? []).filter((check) => !raised.has(check)), []);
});

for (const c of cases) {
  test(c.name, { skip }, async () => {
    const { page, close } = await open(c.html, c.w, c.h);
    const p = await page.evaluate(() => __viewportAudit.probe());
    await close();
    if (c.none) assert.deepEqual({ found: p.found, notes: p.notes }, { found: {}, notes: [] });
    for (const [check, sel] of Object.entries(c.yes ?? {})) {
      assert.ok((p.found[check] ?? []).some((line) => line.startsWith(sel)), `expected ${check} on ${sel}, got ${JSON.stringify(p.found)}`);
    }
    for (const check of c.no ?? []) assert.equal(p.found[check], undefined, `unexpected ${check}`);
    if (c.detail) assert.match(JSON.stringify(p.found), c.detail);
    if (c.note) assert.ok(p.notes.some((n) => c.note.test(n)), `note missing, got ${p.notes}`);
  });
}

test("breakpoints read media queries in every syntax", { skip }, async () => {
  const queries = "@media (min-width: 48rem){p{color:red}} @media (max-width: 1023px){p{color:red}} @media (400px <= width <= 700px){p{color:red}} @media (width < 1280px){p{color:red}} @media (max-device-width: 480px){p{color:red}}";
  const { page, close } = await open(base("<p>Body</p>", `html{font-size:10px}${queries}`), 320);
  const found = await page.evaluate(() => __viewportAudit.breakpoints());
  await close();
  // 48rem is 768px whatever the root font size, and a device width is no breakpoint.
  assert.deepEqual(found.breakpoints, [400, 701, 768, 1024, 1280]);
  assert.deepEqual(found.viewports.map(([w]) => w), [320, 390, 399, 400, 700, 701, 767, 768, 1023, 1024, 1279, 1280, 1920, 844]);
  assert.deepEqual(found.viewports.at(-1), [844, 390]);
});

test("digest and compare follow a finding across widths and runs", { skip }, async () => {
  const broken = base('<table id="t" style="min-width:720px"><tr><td>Plan</td><td>Price</td></tr></table>');
  const fixed = base('<div id="s" style="overflow-x:auto"><table id="t" style="min-width:720px"><tr><td>Plan</td><td>Price</td></tr></table></div>');
  const { page, load, close } = await open(broken, 320);
  const sweep = async (run, html) => {
    for (const width of [320, 390, 800]) {
      await page.setViewportSize({ width, height: 844 });
      await load(html);
      await page.evaluate((run) => __viewportAudit.probe({ run }), run);
    }
  };
  await sweep("before", broken);
  const digest = await page.evaluate(() => __viewportAudit.digest());
  assert.match(digest[0], /3 viewports: 320 390 800/);
  assert.ok(digest.some((line) => /BROKEN\s+overflow\s+320–390\s+#t/.test(line)), digest.join("\n"));

  await sweep("after", fixed);
  const compared = await page.evaluate(() => __viewportAudit.compare());
  await close();
  assert.match(compared.pageScroll[0], /^2 viewports scrolled sideways before/);
  assert.equal(compared.resolved.length, 1);
  assert.match(compared.resolved[0], /overflow\s+#t/);
  assert.deepEqual(compared.remaining, []);
  assert.equal(compared.added.length, 1);
  assert.match(compared.added[0], /scrollers\s+#s/);
});

test("the probe leaves the markup as it found it", { skip }, async () => {
  const { page, close } = await open(base('<div style="width:500px"><span id="k" style="display:block;width:480px">wide</span><b>plain</b></div>'), 320);
  const [was, now] = await page.evaluate(() => {
    const was = document.body.innerHTML;
    __viewportAudit.probe();
    return [was, document.body.innerHTML];
  });
  await close();
  assert.equal(now, was);
});

test("mark outlines what it finds and unmark removes it", { skip }, async () => {
  const { page, close } = await open(base('<p id="x">Text</p>'), 320);
  const marked = await page.evaluate(() => __viewportAudit.mark(["#x", { sel: "#missing", label: "B" }], { color: "green" }));
  const drawn = await page.evaluate(() => document.querySelectorAll("[data-viewport-audit] > div").length);
  await page.evaluate(() => __viewportAudit.unmark());
  const left = await page.evaluate(() => document.querySelectorAll("[data-viewport-audit]").length);
  await close();
  assert.deepEqual(marked.marks.map((m) => [m.label, m.matched]), [["1", true], ["B", false]]);
  assert.equal(drawn, 1);
  assert.equal(left, 0);
});
