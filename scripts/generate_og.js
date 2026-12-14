const { Resvg } = require("@resvg/resvg-js");
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");

const FONTS_DIR = path.join(__dirname, "..", "assets", "fonts");
const CACHE_DIR = path.join(__dirname, "..", ".cache", "og");
const GENERATED_DIR = path.join(__dirname, "..", "_site", "assets", "images", "og", "generated");
const GH_DATA_PATH = path.join(__dirname, "..", "_data", "github_contributions.json");

const FONT_FILES = [
  path.join(FONTS_DIR, "Gambetta-500i.ttf"),
  path.join(FONTS_DIR, "GeneralSans-400.ttf"),
  path.join(FONTS_DIR, "GeneralSans-500.ttf")
].filter((f) => fs.existsSync(f));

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

function resolveEyebrow(pageUrl, tags, layout) {
  if (layout === "journal.njk" || (Array.isArray(tags) && tags.includes("journals"))) return "Journal";
  if (layout === "blog.njk" || (Array.isArray(tags) && tags.includes("blogs"))) return "Writings";
  if (pageUrl && pageUrl.includes("/bookshelf")) return "Bookshelf";
  if (pageUrl && pageUrl.includes("/bookmarks")) return "Bookmarks";
  if (pageUrl && pageUrl.includes("/projects")) return "Projects";
  if (pageUrl && pageUrl.includes("/events")) return "Teaching";
  if (pageUrl && pageUrl.includes("/certifications")) return "Credentials";
  return "";
}

function buildMiniContributionGrid() {
  let days = [];
  try {
    const raw = JSON.parse(fs.readFileSync(GH_DATA_PATH, "utf8"));
    days = (raw.contributions || []).slice(-112); // last 16 weeks
  } catch (e) {
    return "";
  }
  if (!days.length) return "";

  const colors = ["#f3f4f6", "#cfe0ff", "#9fc0ff", "#3e82ff", "#0e63ff"];
  const size = 9;
  const gap = 3;
  const startX = 910;
  const startY = 84;
  let rects = "";

  days.forEach((d, idx) => {
    const col = Math.floor(idx / 7);
    const row = idx % 7;
    const x = startX + col * (size + gap);
    const y = startY + row * (size + gap);
    const fill = colors[Math.min(d.level || 0, 4)];
    rects += `<rect x="${x}" y="${y}" width="${size}" height="${size}" rx="2" fill="${fill}"/>`;
  });
  return rects;
}

function buildSvg({ pageUrl, title, description, tags, layout }) {
  const footerRow = `
    <circle cx="102" cy="530" r="5" fill="#0e63ff"/>
    <text x="118" y="537" font-family="General Sans" font-weight="500" font-size="21" fill="#3f3f46">Asif Sayyed</text>
    <line x1="255" y1="530" x2="935" y2="530" stroke="#e5e7eb" stroke-width="1.5"/>
    <text x="1104" y="537" text-anchor="end" font-family="General Sans" font-weight="400" font-size="21" fill="#6b7280">sayyedasif.com</text>
  `;

  if (!pageUrl || pageUrl === "/") {
    const miniGrid = buildMiniContributionGrid();
    return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
      <rect width="1200" height="630" fill="#ffffff"/>
      <rect x="0" y="0" width="1200" height="6" fill="#0e63ff"/>
      <text x="96" y="132" font-family="Gambetta" font-style="italic" font-weight="500" font-size="28" fill="#0e63ff">Portfolio</text>
      ${miniGrid}
      <text x="96" y="278" font-family="General Sans" font-weight="400" font-size="60" fill="#3f3f46">
        <tspan font-family="Gambetta" font-style="italic" font-weight="500" fill="#0e63ff">Data scientist</tspan>
        <tspan> turned </tspan>
        <tspan font-family="Gambetta" font-style="italic" font-weight="500">builder.</tspan>
      </text>
      <path d="M96,294 Q116,285 136,294 T176,294 T216,294 T256,294 T296,294 T336,294 T376,294 T416,294 T448,294" fill="none" stroke="#0e63ff" stroke-width="3.2" stroke-linecap="round"/>
      <text x="96" y="370" font-family="General Sans" font-weight="400" font-size="60" fill="#3f3f46">
        <tspan>I turn </tspan>
        <tspan font-family="Gambetta" font-style="italic" font-weight="500">raw chaos</tspan>
        <tspan> into </tspan>
        <tspan font-family="Gambetta" font-style="italic" font-weight="500" fill="#0e63ff">systems.</tspan>
      </text>
      ${footerRow}
    </svg>`;
  }

  const eyebrow = resolveEyebrow(pageUrl, tags, layout);
  const displayTitle = title || "Asif Sayyed";
  const showEyebrow = eyebrow && eyebrow.toLowerCase() !== displayTitle.toLowerCase();
  const titleLines = wrapLines(displayTitle, 31, 3);
  const descLines = description ? wrapLines(description, 76, 2) : [];

  const titleStartY = titleLines.length === 1 ? 280 : titleLines.length === 2 ? 250 : 220;
  const titleSvg = titleLines
    .map(
      (line, i) =>
        `<text x="96" y="${titleStartY + i * 74}" font-family="Gambetta" font-style="italic" font-weight="500" font-size="58" fill="#3f3f46">${escapeXml(line)}</text>`
    )
    .join("");

  const descStartY = titleStartY + titleLines.length * 74 + 24;
  const descSvg = descLines
    .map(
      (line, i) =>
        `<text x="96" y="${descStartY + i * 36}" font-family="General Sans" font-weight="400" font-size="24" fill="#6b7280">${escapeXml(line)}</text>`
    )
    .join("");

  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
    <rect width="1200" height="630" fill="#ffffff"/>
    <rect x="0" y="0" width="1200" height="6" fill="#0e63ff"/>
    ${showEyebrow ? `<text x="96" y="132" font-family="Gambetta" font-style="italic" font-weight="500" font-size="28" fill="#0e63ff">${escapeXml(eyebrow)}</text>` : ""}
    ${titleSvg}
    ${descSvg}
    ${footerRow}
  </svg>`;
}

function generateOgImage({ pageUrl, title, description, tags, layout }) {
  const slug = slugFromUrl(pageUrl);
  const publicPath = `/assets/images/og/generated/${slug}.png`;

  if (generatedCache.has(slug)) {
    return publicPath;
  }

  fs.mkdirSync(CACHE_DIR, { recursive: true });
  fs.mkdirSync(GENERATED_DIR, { recursive: true });

  const svg = buildSvg({ pageUrl, title, description, tags, layout });
  const hash = crypto.createHash("sha1").update(svg).digest("hex").slice(0, 12);
  const cachePath = path.join(CACHE_DIR, `${slug}.${hash}.png`);
  const outPath = path.join(GENERATED_DIR, `${slug}.png`);

  if (fs.existsSync(cachePath)) {
    fs.copyFileSync(cachePath, outPath);
    generatedCache.add(slug);
    return publicPath;
  }

  const resvg = new Resvg(svg, {
    fitTo: { mode: "width", value: 1200 },
    font: {
      fontFiles: FONT_FILES,
      loadSystemFonts: false,
      defaultFontFamily: "General Sans"
    }
  });

  const pngBuffer = resvg.render().asPng();
  fs.writeFileSync(cachePath, pngBuffer);
  fs.writeFileSync(outPath, pngBuffer);
  generatedCache.add(slug);

  return publicPath;
}

function clearCache() {
  generatedCache.clear();
}

module.exports = { generateOgImage, clearCache };
