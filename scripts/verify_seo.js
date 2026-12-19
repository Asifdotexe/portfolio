const fs = require("fs");
const path = require("path");

const SITE_DIR = path.join(__dirname, "..", "_site");
const siteData = JSON.parse(
  fs.readFileSync(path.join(__dirname, "..", "_data", "site.json"), "utf8")
);
const DEFAULT_DESC = siteData.description;

function walkHtml(dir, results = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkHtml(full, results);
    } else if (entry.name.endsWith(".html")) {
      results.push(full);
    }
  }
  return results;
}

function resolveInternalTarget(href) {
  const clean = href.split("#")[0].split("?")[0];
  if (!clean || !clean.startsWith("/")) return true;
  const rel = clean.slice(1);
  const direct = path.join(SITE_DIR, rel);
  if (fs.existsSync(direct) && fs.statSync(direct).isFile()) return true;
  const asIndex = path.join(SITE_DIR, rel, "index.html");
  if (fs.existsSync(asIndex)) return true;
  return false;
}

const errors = [];
const warnings = [];
const htmlFiles = walkHtml(SITE_DIR);

let checkedPages = 0;
let validJsonLdCount = 0;
let brokenLinks = 0;

for (const file of htmlFiles) {
  const relPath = "/" + path.relative(SITE_DIR, file).replace(/\\/g, "/");
  if (relPath === "/404.html") continue;

  checkedPages++;
  const html = fs.readFileSync(file, "utf8");

  if (!/<title>[^<]+<\/title>/i.test(html)) {
    errors.push(`${relPath}: missing <title>`);
  }

  const descMatch = html.match(/<meta\s+name="description"\s+content="([^"]*)"/i);
  if (!descMatch || !descMatch[1].trim()) {
    errors.push(`${relPath}: missing or empty meta description`);
  } else if (relPath !== "/index.html" && descMatch[1] === DEFAULT_DESC) {
    warnings.push(`${relPath}: meta description falls back to site.description`);
  }

  if (!/<link\s+rel="canonical"\s+href="https:\/\/[^"]+"/i.test(html)) {
    errors.push(`${relPath}: missing canonical link`);
  }

  if (!/<meta\s+property="og:image"\s+content="https:\/\/[^"]+"/i.test(html)) {
    errors.push(`${relPath}: missing og:image`);
  }

  const ldMatches = [...html.matchAll(/<script\s+type="application\/ld\+json">([\s\S]*?)<\/script>/gi)];
  if (ldMatches.length === 0) {
    errors.push(`${relPath}: missing JSON-LD`);
  } else {
    for (const m of ldMatches) {
      try {
        JSON.parse(m[1]);
        validJsonLdCount++;
      } catch (e) {
        errors.push(`${relPath}: invalid JSON-LD (${e.message})`);
      }
    }
  }

  const hrefMatches = [...html.matchAll(/<a\s+[^>]*href="(\/[^"]*)"/gi)];
  for (const m of hrefMatches) {
    if (!resolveInternalTarget(m[1])) {
      brokenLinks++;
      errors.push(`${relPath}: broken internal link -> ${m[1]}`);
    }
  }
}

// Verify Theseus Index hub & edition
const hubFile = path.join(SITE_DIR, "reports", "theseus-index", "index.html");
const annualFile = path.join(SITE_DIR, "reports", "theseus-index", "annual-2026", "index.html");
if (!fs.existsSync(hubFile)) errors.push("Missing /reports/theseus-index/index.html");
if (!fs.existsSync(annualFile)) {
  errors.push("Missing /reports/theseus-index/annual-2026/index.html");
} else {
  const annualHtml = fs.readFileSync(annualFile, "utf8");
  if (!annualHtml.includes('"@type": "Report"')) {
    errors.push("/reports/theseus-index/annual-2026/ missing Report JSON-LD @type");
  }
  if (!annualHtml.includes('"@type": "BreadcrumbList"')) {
    errors.push("/reports/theseus-index/annual-2026/ missing BreadcrumbList JSON-LD");
  }
}

// Verify sitemap.xml & llms.txt
const sitemap = fs.readFileSync(path.join(SITE_DIR, "sitemap.xml"), "utf8");
for (const url of ["/reports/theseus-index/", "/reports/theseus-index/annual-2026/"]) {
  if (!sitemap.includes(url)) errors.push(`sitemap.xml missing ${url}`);
}

const llms = fs.readFileSync(path.join(SITE_DIR, "llms.txt"), "utf8");
const llmsFull = fs.readFileSync(path.join(SITE_DIR, "llms-full.txt"), "utf8");

for (const url of ["/reports/theseus-index/", "/reports/theseus-index/annual-2026/"]) {
  if (!llms.includes(url)) errors.push(`llms.txt missing ${url}`);
  if (!llmsFull.includes(url)) errors.push(`llms-full.txt missing ${url}`);
}

// Verify every published blog, journal, and report URL is indexed in both llms.txt and llms-full.txt
for (const file of htmlFiles) {
  const relPath = "/" + path.relative(SITE_DIR, file).replace(/\\/g, "/");
  if (!relPath.endsWith("/index.html")) continue;
  const pageUrl = relPath.slice(0, -"index.html".length);
  if (
    (pageUrl.startsWith("/blogs/") || pageUrl.startsWith("/journals/") || pageUrl.startsWith("/reports/")) &&
    !pageUrl.includes("/tags/") &&
    pageUrl !== "/blogs/" &&
    pageUrl !== "/journals/" &&
    pageUrl !== "/reports/"
  ) {
    if (!llms.includes(pageUrl)) errors.push(`llms.txt missing content URL ${pageUrl}`);
    if (!llmsFull.includes(pageUrl)) errors.push(`llms-full.txt missing content URL ${pageUrl}`);
  }
}

// Verify speaker/leadership positioning, publications, and NDA safety in llms*.txt
const requiredEntities = [
  "Guest lecturing",
  "Abasaheb Garware College",
  "Patkar Varde College",
  "AVISA",
  "10.5281/zenodo.25393776",
  "Elenchus",
  "Yoink",
  "Outstanding Team Award"
];
for (const entity of requiredEntities) {
  if (!llms.includes(entity)) errors.push(`llms.txt missing positioning entity: ${entity}`);
  if (!llmsFull.includes(entity)) errors.push(`llms-full.txt missing positioning entity: ${entity}`);
}
for (const [label, text] of [["llms.txt", llms], ["llms-full.txt", llmsFull]]) {
  if (/6-figure|six-figure/i.test(text)) {
    errors.push(`${label} contains NDA-restricted licensing figure`);
  }
}

console.log(`Checked ${checkedPages} pages, ${validJsonLdCount} JSON-LD blocks, ${brokenLinks} broken internal links.`);
if (warnings.length > 0) {
  console.log(`Warnings (${warnings.length}):`);
  warnings.forEach((w) => console.log(`  - ${w}`));
}
if (errors.length > 0) {
  console.error(`Errors (${errors.length}):`);
  errors.forEach((e) => console.error(`  - ${e}`));
  process.exit(1);
}
console.log("All SEO/GEO checks passed.");
