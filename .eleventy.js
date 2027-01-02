const syntaxHighlight = require("@11ty/eleventy-plugin-syntaxhighlight");
const markdownIt = require("markdown-it");
const texmath = require("markdown-it-texmath");
const katex = require("katex");
const fs = require("fs");
const path = require("path");
const { generateOgImage, clearCache } = require("./scripts/generate_og");

module.exports = function(eleventyConfig) {
  // Pass through files and folders
  eleventyConfig.addPassthroughCopy("assets");
  eleventyConfig.addPassthroughCopy("CNAME");
  eleventyConfig.addPassthroughCopy("robots.txt");
  eleventyConfig.addPassthroughCopy({
    "node_modules/katex/dist/katex.min.css": "assets/vendor/katex/katex.min.css",
    "node_modules/katex/dist/fonts": "assets/vendor/katex/fonts",
  });

  // Resolve relative/notes_assets image paths in migrated journals and blogs
  function resolveAssetSrc(rawSrc, fileSlug) {
    if (!rawSrc) return rawSrc;
    const src = rawSrc.replace(/\\/g, "/");

    if (
      src.startsWith("http://") ||
      src.startsWith("https://") ||
      src.startsWith("//") ||
      src.startsWith("data:")
    ) {
      return src;
    }

    if (src.includes("assets/")) {
      const assetSubpath = src.slice(src.indexOf("assets/"));
      return `/${assetSubpath}`.replace(/\/+/g, "/");
    }

    const cleanName = src.replace(/^\.\//, "");
    if (fileSlug) {
      const perPostCandidate = path.join(__dirname, "assets", "notes_assets", fileSlug, cleanName);
      if (fs.existsSync(perPostCandidate)) {
        return `/assets/notes_assets/${fileSlug}/${cleanName}`.replace(/\/+/g, "/");
      }
    }

    const directCandidate = path.join(__dirname, "assets", cleanName);
    if (fs.existsSync(directCandidate)) {
      return `/assets/${cleanName}`.replace(/\/+/g, "/");
    }

    const notesAssetsDir = path.join(__dirname, "assets", "notes_assets");
    if (fs.existsSync(notesAssetsDir)) {
      try {
        for (const subdir of fs.readdirSync(notesAssetsDir)) {
          if (fs.existsSync(path.join(notesAssetsDir, subdir, cleanName))) {
            return `/assets/notes_assets/${subdir}/${cleanName}`.replace(/\/+/g, "/");
          }
        }
      } catch (e) {
        // ignore
      }
    }

    return src;
  }

  const markdownLib = markdownIt({
    html: true,
    breaks: false,
    linkify: true
  }).use(texmath, {
    engine: katex,
    delimiters: "dollars",
    katexOptions: {
      throwOnError: false
    }
  });

  const defaultImageRender =
    markdownLib.renderer.rules.image ||
    function(tokens, idx, options, env, self) {
      return self.renderToken(tokens, idx, options);
    };

  markdownLib.renderer.rules.image = function(tokens, idx, options, env, self) {
    const token = tokens[idx];
    const srcIndex = token.attrIndex("src");
    if (srcIndex >= 0) {
      const rawSrc = token.attrs[srcIndex][1] || "";
      const fileSlug = env?.page?.fileSlug;
      token.attrs[srcIndex][1] = resolveAssetSrc(rawSrc, fileSlug);
    }
    return defaultImageRender(tokens, idx, options, env, self);
  };

  const defaultLinkRender =
    markdownLib.renderer.rules.link_open ||
    function(tokens, idx, options, env, self) {
      return self.renderToken(tokens, idx, options);
    };

  markdownLib.renderer.rules.link_open = function(tokens, idx, options, env, self) {
    const token = tokens[idx];
    const hrefIndex = token.attrIndex("href");
    if (hrefIndex >= 0) {
      const href = token.attrs[hrefIndex][1] || "";
      if (/^(https?:)?\/\//i.test(href)) {
        token.attrSet("target", "_blank");
        token.attrSet("rel", "noopener noreferrer");
      }
    }
    return defaultLinkRender(tokens, idx, options, env, self);
  };

  const defaultTableOpen =
    markdownLib.renderer.rules.table_open ||
    function(tokens, idx, options, env, self) {
      return self.renderToken(tokens, idx, options);
    };

  markdownLib.renderer.rules.table_open = function(tokens, idx, options, env, self) {
    return '<div class="ed-table-wrap">' + defaultTableOpen(tokens, idx, options, env, self);
  };

  const defaultTableClose =
    markdownLib.renderer.rules.table_close ||
    function(tokens, idx, options, env, self) {
      return self.renderToken(tokens, idx, options);
    };

  markdownLib.renderer.rules.table_close = function(tokens, idx, options, env, self) {
    return defaultTableClose(tokens, idx, options, env, self) + '</div>';
  };

  eleventyConfig.setLibrary("md", markdownLib);
  eleventyConfig.addPlugin(syntaxHighlight);
  eleventyConfig.addLayoutAlias("post", "journal.njk");

  // Tufte-style sidenote paired shortcode (works in Liquid & Nunjucks)
  const pageSidenotes = new Map();
  eleventyConfig.on("eleventy.before", () => {
    pageSidenotes.clear();
    clearCache();
  });

  eleventyConfig.addFilter("ogImage", function(pageUrl, title, description, tags, layout) {
    return generateOgImage({ pageUrl, title, description, tags, layout });
  });

  eleventyConfig.addPairedShortcode("sidenote", function(content, id) {
    const pageKey = this.page?.inputPath || this.page?.url || "default";
    if (!pageSidenotes.has(pageKey)) {
      pageSidenotes.set(pageKey, { counter: 0, notes: new Map() });
    }
    const state = pageSidenotes.get(pageKey);
    const cleanContent = content.trim();

    if (state.notes.has(id)) {
      const existing = state.notes.get(id);
      if (existing.content === cleanContent) {
        const safeTitle = existing.content
          .replace(/"/g, "&quot;")
          .replace(/<[^>]*>/g, "")
          .trim();
        return `<a href="#sidenote-${id}" class="sidenote-number sidenote-ref" data-number="${existing.number}" title="${safeTitle}"></a>`;
      }
      id = `${id}-${state.counter + 1}`;
    }

    state.counter += 1;
    const num = state.counter;
    state.notes.set(id, { number: num, content: cleanContent });

    return `<label for="${id}" class="margin-toggle sidenote-number" data-number="${num}"></label><input type="checkbox" id="${id}" class="margin-toggle"><span class="sidenote" id="sidenote-${id}" data-number="${num}">${cleanContent}</span>`;
  });

  // Journals collection sorted newest-first
  eleventyConfig.addCollection("journals", function(collectionApi) {
    return collectionApi.getFilteredByGlob("journals/*.md").sort(function(a, b) {
      return b.date - a.date;
    });
  });

  // Self-published Reports collection sorted newest-first
  eleventyConfig.addCollection("reports", function(collectionApi) {
    return collectionApi.getFilteredByGlob(["reports/*.md", "reports/**/*.md"]).sort(function(a, b) {
      const da = a.data?.date ? new Date(a.data.date) : a.date;
      const db = b.data?.date ? new Date(b.data.date) : b.date;
      return db - da;
    });
  });

  // Standalone Reports (excluding series nested under subdirectories like theseus-index/)
  eleventyConfig.addCollection("standaloneReports", function(collectionApi) {
    return collectionApi.getFilteredByGlob("reports/*.md").sort(function(a, b) {
      const da = a.data?.date ? new Date(a.data.date) : a.date;
      const db = b.data?.date ? new Date(b.data.date) : b.date;
      return db - da;
    });
  });

  // The Theseus Index editions sorted newest-first
  eleventyConfig.addCollection("theseusIndex", function(collectionApi) {
    return collectionApi.getFilteredByGlob("reports/theseus-index/*.md").sort(function(a, b) {
      const da = a.data?.date ? new Date(a.data.date) : a.date;
      const db = b.data?.date ? new Date(b.data.date) : b.date;
      return db - da;
    });
  });

  // Unified Writings collection (blogs + journals) sorted newest-first
  eleventyConfig.addCollection("writings", function(collectionApi) {
    return collectionApi.getFilteredByGlob(["blogs/*.md", "journals/*.md"]).sort(function(a, b) {
      const da = a.data?.date ? new Date(a.data.date) : a.date;
      const db = b.data?.date ? new Date(b.data.date) : b.date;
      return db - da;
    });
  });

  // Unique sorted list of topic tags across blogs & journals
  eleventyConfig.addCollection("writingTagList", function(collectionApi) {
    const tagSet = new Set();
    for (const item of collectionApi.getFilteredByGlob(["blogs/*.md", "journals/*.md"])) {
      for (const tag of item.data?.tags || []) {
        if (tag !== "blogs" && tag !== "journals") {
          tagSet.add(tag);
        }
      }
    }
    return [...tagSet].sort((a, b) => a.localeCompare(b));
  });

  // Unique sorted list of topic tags across reports
  eleventyConfig.addCollection("reportTagList", function(collectionApi) {
    const tagSet = new Set();
    for (const item of collectionApi.getFilteredByGlob(["reports/*.md", "reports/**/*.md"])) {
      for (const tag of item.data?.tags || []) {
        if (tag !== "reports" && tag !== "theseus-index") {
          tagSet.add(tag);
        }
      }
    }
    return [...tagSet].sort((a, b) => a.localeCompare(b));
  });

  eleventyConfig.addFilter("filterByTag", function(items, targetTag) {
    return (items || []).filter((item) => (item.data?.tags || []).includes(targetTag));
  });

  // Sort projects by _data/last_updated.json timestamp descending, falling back to frontmatter date
  eleventyConfig.addFilter("sortByLastUpdated", function(projects, lastUpdated) {
    const map = lastUpdated || {};
    const getTs = (item) => {
      const gh = item.data?.github;
      const raw = (gh && map[gh]) || item.data?.date || item.date;
      const ts = raw ? new Date(raw).getTime() : 0;
      return isNaN(ts) ? 0 : ts;
    };
    return [...(projects || [])].sort((a, b) => getTs(b) - getTs(a));
  });

  // Return up to `limit` related writings (ranked by shared topic tags, newest first)
  eleventyConfig.addFilter("relatedWritings", function(writings, currentUrl, currentTags, limit = 3) {
    const ignored = new Set(["blogs", "journals", "reports", "theseus-index"]);
    const tagSet = new Set((currentTags || []).filter((t) => !ignored.has(t)));
    return (writings || [])
      .filter((item) => item.url && item.url !== currentUrl && !item.data?.draft)
      .map((item) => {
        const shared = (item.data?.tags || []).filter((t) => tagSet.has(t)).length;
        const ts = (item.data?.date ? new Date(item.data.date) : item.date)?.getTime() || 0;
        return { item, shared, ts };
      })
      .sort((a, b) => b.shared - a.shared || b.ts - a.ts)
      .slice(0, limit)
      .map((entry) => entry.item);
  });

  // Date filters for sitemap, RSS feed, and editorial DD/MM lists
  eleventyConfig.addFilter("isoDate", function(date) {
    if (!date) return "";
    const d = date instanceof Date ? date : new Date(date);
    return isNaN(d.getTime()) ? "" : d.toISOString().split("T")[0];
  });

  eleventyConfig.addFilter("shortDate", function(date) {
    if (!date) return "";
    const d = date instanceof Date ? date : new Date(date);
    if (isNaN(d.getTime())) return "";
    const day = String(d.getDate()).padStart(2, "0");
    const month = String(d.getMonth() + 1).padStart(2, "0");
    return `${day}/${month}`;
  });

  eleventyConfig.addFilter("yearOf", function(date) {
    if (!date) return "";
    const d = date instanceof Date ? date : new Date(date);
    return isNaN(d.getTime()) ? "" : String(d.getFullYear());
  });

  eleventyConfig.addFilter("rfc822Date", function(date) {
    if (!date) return new Date().toUTCString();
    const d = date instanceof Date ? date : new Date(date);
    return isNaN(d.getTime()) ? new Date().toUTCString() : d.toUTCString();
  });

  eleventyConfig.addFilter("projectDate", function(dateStr) {
    if (!dateStr) return "Recently";
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return "Recently";
    return d.toLocaleDateString("en-US", { month: "short", year: "numeric" });
  });

  // Deterministic unique pastel color style per distinct tag
  const TAG_PALETTE = {
    "seo": "background-color:#cfe0ff;color:#1e3a8a;",
    "data-science": "background-color:#dcfce7;color:#14532d;",
    "learning": "background-color:#f3e8ff;color:#581c87;",
    "ideation": "background-color:#fef3c7;color:#78350f;",
    "project": "background-color:#ffe4e6;color:#881337;",
    "help": "background-color:#cffafe;color:#164e63;",
    "productivity": "background-color:#ecfccb;color:#365314;",
    "reproduce-papers": "background-color:#e0e7ff;color:#312e81;",
    "theseus": "background-color:#ffedd5;color:#7c2d12;",
    "tech": "background-color:#e2e8f0;color:#1e293b;",
    "workflow": "background-color:#ccfbf1;color:#134e4a;",
    "webdev": "background-color:#fce7f3;color:#831843;",
    "statistics": "background-color:#fef9c3;color:#713f12;"
  };

  eleventyConfig.addFilter("tagStyle", function(tag) {
    const key = String(tag || "").trim().toLowerCase();
    if (TAG_PALETTE[key]) return TAG_PALETTE[key];
    let hash = 0;
    for (let i = 0; i < key.length; i++) {
      hash = (hash * 31 + key.charCodeAt(i)) % 360;
    }
    return `background-color:hsl(${hash}, 75%, 92%);color:hsl(${hash}, 55%, 24%);`;
  });

  return {
    dir: {
      input: ".",
      output: "_site",
      includes: "_includes"
    },
    htmlTemplateEngine: "njk"
  };
};
