const { Resvg } = require("@resvg/resvg-js");
const fs = require("fs");
const path = require("path");

const GENERATED_DIR = path.join(__dirname, "..", "_site", "assets", "images", "og", "generated");
const generatedCache = new Set();

function escapeXml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function wrapLines(text, maxChars, maxLines) {
  const words = String(text || "").trim().split(/\s+/).filter(Boolean);
  const lines = [];
  let current = "";

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= maxChars) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length === maxLines - 1) break;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  if (lines.length === maxLines && words.join(" ").length > lines.join(" ").length) {
    lines[maxLines - 1] = lines[maxLines - 1].replace(/\s+\S*$/, "") + "…";
  }
  return lines;
}

function slugFromUrl(pageUrl) {
  if (!pageUrl || pageUrl === "/") return "home";
  return pageUrl
    .replace(/^\/|\/$/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .toLowerCase();
}

function resolveCategory(pageUrl, tags, layout) {
  if (layout === "journal.njk" || (Array.isArray(tags) && tags.includes("journals"))) return "Journal";
  if (layout === "blog.njk" || (Array.isArray(tags) && tags.includes("blogs"))) return "Writing";
  if (pageUrl && pageUrl.includes("/bookshelf")) return "Bookshelf";
  if (pageUrl && pageUrl.includes("/bookmarks")) return "Bookmarks";
  if (pageUrl && pageUrl.includes("/projects")) return "Projects";
  if (pageUrl && pageUrl.includes("/events")) return "Teaching";
  if (pageUrl && pageUrl.includes("/certifications")) return "Credentials";
  return "Portfolio";
}

function generateOgImage({ pageUrl, title, description, tags, layout }) {
  const slug = slugFromUrl(pageUrl);
  const publicPath = `/assets/images/og/generated/${slug}.png`;

  if (generatedCache.has(slug)) {
    return publicPath;
  }

  fs.mkdirSync(GENERATED_DIR, { recursive: true });
  const outPath = path.join(GENERATED_DIR, `${slug}.png`);

  const displayTitle = title && title !== "Home" ? title : "Asif Sayyed — Data Scientist & Builder";
  const category = resolveCategory(pageUrl, tags, layout);
  const titleLines = wrapLines(displayTitle, 28, 3);
  const descLines = wrapLines(description || "Data scientist, builder, and educator.", 56, 2);

  const titleStartY = titleLines.length === 1 ? 290 : titleLines.length === 2 ? 255 : 225;
  const titleSvg = titleLines
    .map(
      (line, i) =>
        `<text x="80" y="${titleStartY + i * 72}" font-family="Georgia, 'Times New Roman', serif" font-style="italic" font-size="58" font-weight="600" fill="#18181b">${escapeXml(line)}</text>`
    )
    .join("");

  const descStartY = titleStartY + titleLines.length * 72 + 24;
  const descSvg = descLines
    .map(
      (line, i) =>
        `<text x="80" y="${descStartY + i * 38}" font-family="system-ui, -apple-system, 'Segoe UI', sans-serif" font-size="26" fill="#52525b">${escapeXml(line)}</text>`
    )
    .join("");

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
    <rect width="1200" height="630" fill="#ffffff"/>
    <rect x="0" y="618" width="1200" height="12" fill="#0e63ff"/>

    <!-- Top Brand Bar -->
    <rect x="80" y="64" width="44" height="44" rx="8" fill="#0e63ff"/>
    <text x="102" y="95" text-anchor="middle" font-family="system-ui, -apple-system, sans-serif" font-weight="700" font-size="24" fill="#ffffff">A.</text>
    <text x="142" y="94" font-family="system-ui, -apple-system, sans-serif" font-size="22" font-weight="500" fill="#3f3f46">Asif Sayyed</text>

    <!-- Category Pill -->
    <rect x="970" y="66" width="150" height="40" rx="20" fill="#cfe0ff"/>
    <text x="1045" y="92" text-anchor="middle" font-family="system-ui, -apple-system, sans-serif" font-size="18" font-weight="500" fill="#0e63ff">${escapeXml(category)}</text>

    <!-- Dynamic Title & Description -->
    ${titleSvg}
    ${descSvg}

    <!-- Bottom Domain -->
    <line x1="80" y1="542" x2="1120" y2="542" stroke="#f3f4f6" stroke-width="2"/>
    <text x="80" y="580" font-family="system-ui, -apple-system, sans-serif" font-size="20" fill="#6b7280">sayyedasif.com</text>
    <text x="1120" y="580" text-anchor="end" font-family="system-ui, -apple-system, sans-serif" font-size="20" fill="#6b7280">Data Science · Engineering · Writing</text>
  </svg>`;

  const resvg = new Resvg(svg, { fitTo: { mode: "width", value: 1200 } });
  const pngBuffer = resvg.render().asPng();
  fs.writeFileSync(outPath, pngBuffer);
  generatedCache.add(slug);

  return publicPath;
}

function clearCache() {
  generatedCache.clear();
}

module.exports = { generateOgImage, clearCache };
