// Turn a published post into a newsletter email, and optionally a Buttondown draft.
//
//   node _reactive/email.mjs _posts/2026-12-11-some-post.md            # files only
//   node _reactive/email.mjs _posts/2026-12-11-some-post.md --draft    # + Buttondown draft
//   node _reactive/email.mjs _posts/... --update em_xxx   # refresh an existing draft in place
//   node _reactive/email.mjs _posts/... --from http://127.0.0.1:4000/2026/12/11/some-post.html
//
// Email clients can't run the reactive cells, so each cell's rendered output is
// screenshotted from the live page (or --from URL) and the code block becomes an
// image. Cells with no visible output (data loading) are dropped. Files go to
// _email/<slug>/ (gitignored): email.md, subject.txt, and one PNG per chart.
//
// --draft uploads the PNGs to Buttondown and creates a DRAFT. It never sends:
// Buttondown's POST /v1/emails defaults to status "about_to_send" (sends at
// once), so the request sets status "draft" explicitly and the script fails
// loudly if the reply says anything else. Review and send from Buttondown.
// The API key comes from BUTTONDOWN_API_KEY, or the macOS Keychain item
// "buttondown-api-key" (security add-generic-password -s buttondown-api-key -a "$USER" -w).

import { chromium } from "playwright";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const API = "https://api.buttondown.com/v1";

const args = process.argv.slice(2);
const postPath = args.find((a, i) => !a.startsWith("--") && !["--from", "--update"].includes(args[i - 1]));
const updIdx = args.indexOf("--update");
const update = updIdx >= 0 ? args[updIdx + 1] : null;
const draft = args.includes("--draft") || !!update;
const fromIdx = args.indexOf("--from");
const from = fromIdx >= 0 ? args[fromIdx + 1] : null;
if (!postPath) {
  console.error("usage: node _reactive/email.mjs <_posts/file.md> [--from URL] [--draft | --update EMAIL_ID]");
  process.exit(1);
}

// --- the post -------------------------------------------------------------
const src = readFileSync(resolve(postPath), "utf8");
const fm = src.match(/^---\n([\s\S]*?)\n---\n/);
if (!fm) throw new Error("no front matter");
const front = Object.fromEntries(
  fm[1].split("\n").map((l) => l.match(/^(\w+):\s*(.*)$/)).filter(Boolean).map((m) => [m[1], m[2].trim()]),
);
const unquote = (s) => s?.replace(/^(["'])(.*)\1$/, "$2");
const title = unquote(front.title);
const description = unquote(front.description);
const body = src.slice(fm[0].length);

const name = basename(postPath).match(/^(\d{4})-(\d{2})-(\d{2})-(.+)\.(md|markdown)$/);
if (!name) throw new Error("post filename should be YYYY-MM-DD-slug.md");
const [, y, m, d, slug] = name;
if (front.permalink || front.categories || front.category)
  throw new Error("post sets permalink/categories; work out its URL and pass --from");
const siteUrl = readFileSync(join(ROOT, "_config.yml"), "utf8").match(/^url:\s*(\S+)/m)[1];
const postUrl = `${siteUrl}/${y}/${m}/${d}/${slug}`;
const pageUrl = from ?? postUrl;

const warn = [];
if (/\$\{/.test(body.replace(/```[\s\S]*?```/g, ""))) warn.push("prose has ${…} live values; they appear as code in the email");
if (/\$\$|\\\(|\\\[/.test(body)) warn.push("post has math; check how it reads in the email");

// --- screenshot each cell's output ---------------------------------------
const out = join(ROOT, "_email", slug);
mkdirSync(out, { recursive: true });
const cells = [...body.matchAll(/```js\n[\s\S]*?```\n?/g)];

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 760, height: 1200 }, deviceScaleFactor: 2 });
const resp = await page.goto(`${pageUrl}${pageUrl.includes("?") ? "&" : "?"}v=${Date.now()}`);
if (!resp.ok()) throw new Error(`${pageUrl} returned ${resp.status()}; is the post published?`);
await page.waitForTimeout(6000);
const els = await page.$$(".reactive-cell");
if (els.length !== cells.length)
  throw new Error(`post has ${cells.length} js cells but the page has ${els.length} outputs`);
// Each output becomes one of: an image (anything drawn: svg, canvas, img),
// text (prose written in a cell, carried over as cleaned HTML), or nothing
// (empty, or only input controls such as sliders, which can't work in email).
const outputs = [];
let n = 0;
for (const el of els) {
  const box = await el.boundingBox();
  const kind = !box || box.height < 20 ? "none" : await el.evaluate((e) => {
    const drawn = [...e.querySelectorAll("svg, canvas, img")].some((g) => g.getBoundingClientRect().width > 100);
    if (drawn) return "image";
    const c = e.cloneNode(true);
    c.querySelectorAll("form, input, select, button, label, style, script").forEach((x) => x.remove());
    return c.textContent.trim() ? "text" : "none";
  });
  if (kind === "image") {
    const alt = await el.evaluate((e) =>
      (e.querySelector("h2")?.textContent || e.querySelector("figcaption")?.textContent || "Chart").trim());
    const file = `${String(++n).padStart(2, "0")}.png`;
    await el.screenshot({ path: join(out, file) });
    outputs.push({ kind, file, alt });
  } else if (kind === "text") {
    const html = await el.evaluate((e) => {
      const c = e.cloneNode(true);
      c.querySelectorAll("form, input, select, button, label, style, script").forEach((x) => x.remove());
      c.querySelectorAll("*").forEach((x) => { x.removeAttribute("class"); x.removeAttribute("style"); x.removeAttribute("id"); });
      return c.innerHTML.replace(/<\/?(div|span)>/g, "").trim();
    });
    outputs.push({ kind, html });
  } else outputs.push({ kind });
}
await browser.close();
const images = outputs.filter((o) => o.kind === "image");
if (outputs.some((o) => o.kind === "text")) warn.push("some cells render text; it's carried over as HTML, so check it in the preview");

// --- the email markdown ---------------------------------------------------
const render = (src) => {
  let k = 0;
  const md = body
    .replace(/```js\n[\s\S]*?```\n?/g, () => {
      const o = outputs[k++];
      if (o.kind === "image") {
        const alt = o.alt.replace(/[[\]]/g, "").replace(/\s+/g, " ").trim();
        return `![${alt.length > 140 ? alt.slice(0, 139) + "…" : alt}](${src(o.file)})\n`;
      }
      if (o.kind === "text") return `\n${o.html}\n\n`;
      return "";
    })
    .replace(/\n{3,}/g, "\n\n")
    // site-relative links (/assets/..., /2024/...) break in email; make them absolute
    .replace(/\]\(\/(?!\/)/g, `](${siteUrl}/`)
    .replace(/\b(href|src)="\/(?!\/)/g, `$1="${siteUrl}/`)
    .trim();
  return `${md}\n`;
};
writeFileSync(join(out, "email.md"), render((f) => f));
writeFileSync(join(out, "subject.txt"), `${title}\n`);
console.log(`wrote ${out}/ (email.md, subject.txt, ${images.length} images)`);
for (const w of warn) console.log(`warning: ${w}`);
if (!draft) process.exit(0);

// --- Buttondown draft -----------------------------------------------------
let key = process.env.BUTTONDOWN_API_KEY;
if (!key) {
  try {
    key = execFileSync("security", ["find-generic-password", "-s", "buttondown-api-key", "-w"], { encoding: "utf8" }).trim();
  } catch {
    throw new Error("no API key: set BUTTONDOWN_API_KEY or add Keychain item buttondown-api-key");
  }
}
const auth = { Authorization: `Token ${key}` };

const hosted = {};
for (const im of images) {
  const form = new FormData();
  form.append("image", new Blob([readFileSync(join(out, im.file))], { type: "image/png" }), `${slug}-${im.file}`);
  const r = await fetch(`${API}/images`, { method: "POST", headers: auth, body: form });
  if (!r.ok) throw new Error(`image upload ${im.file}: ${r.status} ${await r.text()}`);
  hosted[im.file] = (await r.json()).image;
}

const email = {
  subject: title,
  body: `<!-- buttondown-editor-mode: plaintext -->\n${render((f) => hosted[f])}`,
  status: "draft", // the API default sends immediately
  canonical_url: postUrl,
  ...(description ? { description } : {}),
};
if (update) {
  // Only ever touch an email Buttondown says is still a draft.
  const cur = await fetch(`${API}/emails/${update}`, { headers: auth });
  const c = await cur.json().catch(() => ({}));
  if (!cur.ok) throw new Error(`fetch ${update}: ${cur.status} ${JSON.stringify(c)}`);
  if (c.status !== "draft") throw new Error(`${update} is "${c.status}", not a draft; not touching it`);
  delete email.status; // PATCH changes only the fields sent
}
const r = await fetch(update ? `${API}/emails/${update}` : `${API}/emails`, {
  method: update ? "PATCH" : "POST",
  headers: { ...auth, "Content-Type": "application/json" },
  body: JSON.stringify(email),
});
const res = await r.json().catch(() => ({}));
if (!r.ok) throw new Error(`create email: ${r.status} ${JSON.stringify(res)}`);
if (res.status !== "draft")
  throw new Error(`!!! Buttondown returned status "${res.status}", not "draft" (id ${res.id}). Check Buttondown now.`);
console.log(`Buttondown draft ${update ? "updated" : "created"}: "${res.subject}" (id ${res.id}). Review and send it from Buttondown's Drafts.`);
