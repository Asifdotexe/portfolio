'use strict';

document.addEventListener('DOMContentLoaded', () => {
  const yearEl = document.getElementById('current-year');
  if (yearEl) {
    yearEl.textContent = new Date().getFullYear();
  }

  // Floating top-left Menu toggle (balajmarius.com)
  const floatingHeader = document.querySelector('[data-floating-header]');
  const menuToggle = document.querySelector('[data-menu-toggle]');
  if (floatingHeader && menuToggle) {
    const setMenuOpen = (open) => {
      floatingHeader.classList.toggle('is-open', open);
      menuToggle.setAttribute('aria-expanded', String(open));
      menuToggle.textContent = open ? 'Close' : 'Menu';
    };

    menuToggle.addEventListener('click', (e) => {
      e.stopPropagation();
      setMenuOpen(!floatingHeader.classList.contains('is-open'));
    });

    document.addEventListener('click', (e) => {
      if (!floatingHeader.contains(e.target)) {
        setMenuOpen(false);
      }
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        setMenuOpen(false);
      }
    });
  }

  // Copy email button in footer
  const copyBtn = document.querySelector('[data-copy-email]');
  if (copyBtn) {
    copyBtn.addEventListener('click', async () => {
      const email = copyBtn.dataset.copyEmail || 'hello@sayyedasif.com';
      try {
        await navigator.clipboard.writeText(email);
        const label = copyBtn.querySelector('[data-copy-label]');
        if (label) {
          const prev = label.textContent;
          label.textContent = 'Copied';
          setTimeout(() => { label.textContent = prev; }, 1600);
        }
      } catch (e) {
        // clipboard fallback ignored
      }
    });
  }

  // Editorial category filter (Projects & Events)
  const filterButtons = document.querySelectorAll('[data-filter-btn]');
  const filterItems = document.querySelectorAll('[data-filter-item]');
  if (filterButtons.length && filterItems.length) {
    filterButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        const selected = (btn.dataset.filter || btn.textContent).trim().toLowerCase();
        filterButtons.forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');

        filterItems.forEach((item) => {
          const category = (item.dataset.category || '').trim().toLowerCase();
          if (selected === 'all' || category === selected) {
            item.classList.remove('ed-hidden');
          } else {
            item.classList.add('ed-hidden');
          }
        });
      });
    });
  }

  // Bookmarks folder click-to-open masonry view (balajmarius.com/bookmarks)
  const foldersStack = document.getElementById('bm-folders-stack');
  const folders = document.querySelectorAll('[data-folder]');
  if (folders.length && foldersStack) {
    const closeAllFolders = () => {
      folders.forEach((f) => f.classList.remove('is-open'));
      foldersStack.classList.remove('has-open');
    };

    folders.forEach((folder) => {
      folder.addEventListener('click', (e) => {
        if (e.target.closest('a') || e.target.closest('[data-folder-close]')) return;
        if (folder.classList.contains('is-open')) return;
        folders.forEach((f) => f.classList.remove('is-open'));
        folder.classList.add('is-open');
        foldersStack.classList.add('has-open');
      });
    });

    document.querySelectorAll('[data-folder-close]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        closeAllFolders();
      });
    });
  }

  // Interactive Bookshelf (Shelf / Stack toggle + spine/bar selector)
  const shelfBtns = document.querySelectorAll('[data-shelf-view]');
  const shelfView = document.getElementById('bm-view-shelf');
  const stackView = document.getElementById('bm-view-stack');
  if (shelfBtns.length && shelfView && stackView) {
    shelfBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const mode = btn.dataset.shelfView;
        shelfBtns.forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        shelfView.classList.toggle('ed-hidden', mode !== 'shelf');
        stackView.classList.toggle('ed-hidden', mode !== 'stack');
      });
    });
  }

  const bookBars = document.querySelectorAll('[data-book-spine]');
  const detailTitle = document.getElementById('book-detail-title');
  const detailMeta = document.getElementById('book-detail-meta');
  const detailNotes = document.getElementById('book-detail-notes');
  if (bookBars.length && detailTitle && detailMeta && detailNotes) {
    bookBars.forEach((bar) => {
      bar.addEventListener('click', () => {
        bookBars.forEach((b) => b.classList.remove('active'));
        bar.classList.add('active');
        detailTitle.textContent = bar.dataset.title || '';
        detailMeta.textContent = `${bar.dataset.author || ''} · ${bar.dataset.category || ''} · ${bar.dataset.year || ''}`;
        detailNotes.textContent = bar.dataset.notes || '';
      });
    });
  }

  // GitHub Contribution Calendar (react-activity-calendar structure from balajmarius.com)
  const ghContainer = document.getElementById('bm-gh-calendar');
  if (ghContainer) {
    const renderCalendar = (days, totalOverride) => {
      if (!days || !days.length) return;
      const colors = ['#f3f4f6', '#cfe0ff', '#9fc0ff', '#3e82ff', '#0e63ff'];
      const cell = 12;
      const gap = 4;
      const topPad = 16;
      const startPad = new Date(days[0].date + 'T00:00:00').getDay();
      const totalSlots = startPad + days.length;
      const cols = Math.ceil(totalSlots / 7);
      const width = cols * (cell + gap) - gap;
      const height = topPad + 7 * (cell + gap) - gap;
      const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

      let labels = '';
      let lastMonth = -1;
      let rects = '';
      let totalCount = 0;

      days.forEach((d, i) => {
        const slot = startPad + i;
        const col = Math.floor(slot / 7);
        const row = slot % 7;
        const x = col * (cell + gap);
        const y = topPad + row * (cell + gap);
        totalCount += Number(d.count || 0);

        if (row === 0 && d.date) {
          const m = new Date(d.date + 'T00:00:00').getMonth();
          if (!isNaN(m) && m !== lastMonth) {
            lastMonth = m;
            // Skip overlapping label if first partial month is < 2 weeks wide
            if (!(col === 0 && new Date(d.date + 'T00:00:00').getDate() > 20)) {
              labels += `<text x="${x}" y="10" font-size="11" fill="#6b7280">${months[m]}</text>`;
            }
          }
        }

        const fill = colors[Math.min(d.level || 0, 4)];
        const delay = Math.min(col * 8, 420);
        rects += `<rect class="bm-gh-cell" style="animation-delay:${delay}ms" x="${x}" y="${y}" width="${cell}" height="${cell}" rx="2" ry="2" fill="${fill}"><title>${d.date}: ${d.count} contributions</title></rect>`;
      });

      const displayTotal = typeof totalOverride === 'number' ? totalOverride : totalCount;
      const legendBoxes = colors
        .map((c) => `<svg width="12" height="12"><rect width="12" height="12" rx="2" ry="2" fill="${c}"></rect></svg>`)
        .join('');

      ghContainer.innerHTML = `
        <article class="react-activity-calendar">
          <div class="react-activity-calendar__scroll-container">
            <svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" class="react-activity-calendar__calendar" role="img" aria-label="GitHub contribution graph">${labels}${rects}</svg>
          </div>
          <footer class="react-activity-calendar__footer">
            <div class="react-activity-calendar__count" data-gh-count="${displayTotal}">${displayTotal.toLocaleString()} contributions in the last year</div>
            <div class="react-activity-calendar__legend-colors">
              <span style="margin-right:4px">Less</span>${legendBoxes}<span style="margin-left:4px">More</span>
            </div>
          </footer>
        </article>`;

      const countEl = ghContainer.querySelector('[data-gh-count]');
      if (countEl && typeof window.__observeGhCount === 'function') {
        window.__observeGhCount(countEl, displayTotal);
      }
    };

    const seedEl = document.getElementById('bm-gh-seed');
    if (seedEl) {
      try {
        const seed = JSON.parse(seedEl.textContent);
        if (seed && Array.isArray(seed.contributions)) {
          renderCalendar(seed.contributions, seed.total?.lastYear);
        }
      } catch (e) {}
    }

    fetch('https://github-contributions-api.jogruber.de/v4/Asifdotexe?y=last')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data && Array.isArray(data.contributions)) {
          renderCalendar(data.contributions, data.total?.lastYear);
        }
      })
      .catch(() => {});
  }

  // Scroll-driven rounded bottom corners on <main> revealing the cobalt-blue footer
  const mainEl = document.querySelector('.bm-main');
  const footerEl = document.querySelector('.bm-footer');
  if (mainEl && footerEl) {
    const updateFooterCurve = () => {
      const rect = footerEl.getBoundingClientRect();
      const vh = window.innerHeight;
      const progress = Math.max(0, Math.min(1, (vh - rect.top) / Math.min(rect.height, vh * 0.6)));
      const radius = Math.round(progress * 28);
      mainEl.style.borderBottomLeftRadius = `${radius}px`;
      mainEl.style.borderBottomRightRadius = `${radius}px`;
    };
    window.addEventListener('scroll', updateFooterCurve, { passive: true });
    updateFooterCurve();
  }

  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // React Bits: BlurText (subpage H1 word-by-word soft-focus reveal)
  const initBlurText = () => {
    if (prefersReducedMotion) return;
    const h1 = document.querySelector('.bm-hero-h1');
    if (!h1 || h1.hasAttribute('data-split-hero') || h1.querySelector('.bm-enter') || h1.querySelector('.bm-tf-word')) return;

    const walker = document.createTreeWalker(h1, NodeFilter.SHOW_TEXT, null);
    const textNodes = [];
    let node;
    while ((node = walker.nextNode())) {
      if (node.nodeValue && node.nodeValue.trim().length > 0) {
        textNodes.push(node);
      }
    }

    let wordIndex = 0;
    textNodes.forEach((textNode) => {
      const parts = textNode.nodeValue.split(/(\s+)/);
      const frag = document.createDocumentFragment();
      parts.forEach((part) => {
        if (!part) return;
        if (/^\s+$/.test(part)) {
          frag.appendChild(document.createTextNode(part));
        } else {
          const span = document.createElement('span');
          span.className = 'bm-blur-word';
          span.style.animationDelay = `${wordIndex * 45}ms`;
          span.textContent = part;
          frag.appendChild(span);
          wordIndex += 1;
        }
      });
      textNode.parentNode.replaceChild(frag, textNode);
    });
  };

  // React Bits: AnimatedContent (scroll-triggered section reveal)
  const initScrollReveal = () => {
    const targets = document.querySelectorAll('[data-reveal]');
    if (!targets.length) return;

    if (prefersReducedMotion || !('IntersectionObserver' in window)) {
      targets.forEach((el) => { el.dataset.reveal = 'visible'; });
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.dataset.reveal = 'visible';
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12 }
    );

    targets.forEach((el) => {
      const rect = el.getBoundingClientRect();
      if (rect.top < window.innerHeight * 0.92) {
        el.dataset.reveal = 'visible';
      } else {
        el.dataset.reveal = 'pending';
        observer.observe(el);
      }
    });
  };

  // React Bits: CountUp (ease-out counter on scroll into view)
  const initCountUp = () => {
    const animateNumber = (el, target, suffix) => {
      if (prefersReducedMotion || !target) {
        el.textContent = `${target.toLocaleString()}${suffix}`;
        return;
      }
      const duration = 900;
      const start = performance.now();
      const step = (now) => {
        const progress = Math.min(1, (now - start) / duration);
        const eased = 1 - Math.pow(1 - progress, 3);
        const current = Math.round(target * eased);
        el.textContent = `${current.toLocaleString()}${suffix}`;
        if (progress < 1) {
          requestAnimationFrame(step);
        }
      };
      requestAnimationFrame(step);
    };

    const countEls = document.querySelectorAll('[data-countup]');
    if (countEls.length) {
      if (prefersReducedMotion || !('IntersectionObserver' in window)) {
        countEls.forEach((el) => {
          const target = Number(el.dataset.countup) || 0;
          const suffix = el.dataset.countSuffix || '';
          el.textContent = `${target.toLocaleString()}${suffix}`;
        });
      } else {
        const countObserver = new IntersectionObserver(
          (entries) => {
            entries.forEach((entry) => {
              if (entry.isIntersecting) {
                const el = entry.target;
                const target = Number(el.dataset.countup) || 0;
                const suffix = el.dataset.countSuffix || '';
                animateNumber(el, target, suffix);
                countObserver.unobserve(el);
              }
            });
          },
          { threshold: 0.25 }
        );
        countEls.forEach((el) => countObserver.observe(el));
      }
    }

    let ghAnimated = false;
    window.__observeGhCount = (el, total) => {
      if (prefersReducedMotion || ghAnimated || !('IntersectionObserver' in window)) return;
      const ghObserver = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting && !ghAnimated) {
              ghAnimated = true;
              animateNumber(el, Number(total) || 0, ' contributions in the last year');
              ghObserver.unobserve(el);
            }
          });
        },
        { threshold: 0.25 }
      );
      ghObserver.observe(el);
    };

    const existingGhCount = document.querySelector('[data-gh-count]');
    if (existingGhCount) {
      window.__observeGhCount(existingGhCount, Number(existingGhCount.dataset.ghCount) || 0);
    }
  };

  // React Bits: ClickSpark (cobalt-blue micro-burst on interactive controls)
  const initClickSpark = () => {
    if (prefersReducedMotion) return;
    const selector = '[data-copy-email], [data-shelf-view], [data-filter-btn], [data-menu-toggle]';
    document.addEventListener('click', (e) => {
      const control = e.target.closest(selector);
      if (!control) return;

      let x = e.clientX;
      let y = e.clientY;
      if (x === 0 && y === 0) {
        const rect = control.getBoundingClientRect();
        x = rect.left + rect.width / 2;
        y = rect.top + rect.height / 2;
      }

      const burst = document.createElement('div');
      burst.className = 'bm-spark-burst';
      burst.style.left = `${x}px`;
      burst.style.top = `${y}px`;

      for (let i = 0; i < 6; i += 1) {
        const dash = document.createElement('span');
        dash.className = 'bm-spark-dash';
        dash.style.setProperty('--spark-angle', `${i * 60}deg`);
        burst.appendChild(dash);
      }

      document.body.appendChild(burst);
      setTimeout(() => burst.remove(), 360);
    });
  };

  // React Bits: SplitText (masked word rise for home hero)
  const initSplitHero = () => {
    if (prefersReducedMotion) return;
    const h1 = document.querySelector('.bm-hero-h1[data-split-hero]');
    if (!h1) return;

    const walker = document.createTreeWalker(h1, NodeFilter.SHOW_TEXT, null);
    const textNodes = [];
    let node;
    while ((node = walker.nextNode())) {
      if (node.nodeValue && node.nodeValue.trim().length > 0) {
        textNodes.push(node);
      }
    }

    let wordIndex = 0;
    textNodes.forEach((textNode) => {
      const parts = textNode.nodeValue.split(/(\s+)/);
      const frag = document.createDocumentFragment();
      parts.forEach((part) => {
        if (!part) return;
        if (/^\s+$/.test(part)) {
          frag.appendChild(document.createTextNode(part));
        } else {
          const clip = document.createElement('span');
          clip.className = 'bm-split-clip';
          const word = document.createElement('span');
          word.className = 'bm-split-word';
          word.style.setProperty('--split-delay', `${wordIndex * 45}ms`);
          word.textContent = part;
          clip.appendChild(word);
          frag.appendChild(clip);
          wordIndex += 1;
        }
      });
      textNode.parentNode.replaceChild(frag, textNode);
    });
  };

  // React Bits: TrueFocus (404 cycling corner brackets)
  const initTrueFocus = () => {
    const wrap = document.querySelector('[data-tf-cycle]');
    if (!wrap) return;
    const words = Array.from(wrap.querySelectorAll('[data-tf-word]'));
    const tl = wrap.querySelector('[data-corner="tl"]');
    const tr = wrap.querySelector('[data-corner="tr"]');
    const bl = wrap.querySelector('[data-corner="bl"]');
    const br = wrap.querySelector('[data-corner="br"]');
    if (!words.length || !tl || !tr || !bl || !br) return;

    const gap = 10;
    const corner = 14;
    let active = 0;

    const positionFrame = () => {
      const w = words[active];
      if (!w) return;
      const x = w.offsetLeft;
      const y = w.offsetTop;
      const width = w.offsetWidth;
      const height = w.offsetHeight;

      tl.style.transform = `translate(${x - gap}px, ${y - gap}px)`;
      tr.style.transform = `translate(${x + width + gap - corner}px, ${y - gap}px)`;
      bl.style.transform = `translate(${x - gap}px, ${y + height + gap - corner}px)`;
      br.style.transform = `translate(${x + width + gap - corner}px, ${y + height + gap - corner}px)`;
    };

    const setActive = (idx) => {
      active = idx % words.length;
      words.forEach((el, i) => el.classList.toggle('is-active', i === active));
      positionFrame();
    };

    words.forEach((el, i) => el.addEventListener('mouseenter', () => setActive(i)));
    window.addEventListener('resize', positionFrame);
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(positionFrame);
    }
    positionFrame();

    if (!prefersReducedMotion) {
      setInterval(() => setActive(active + 1), 1500);
    }
  };

  const initWorkPreview = () => {
    const workList = document.querySelector('[data-work-list]');
    const rail = document.querySelector('[data-work-rail]');
    const preview = document.querySelector('[data-work-preview]');
    if (!workList || !rail || !preview) return;

    const imgEl = preview.querySelector('[data-work-preview-img]');
    const descEl = preview.querySelector('[data-work-preview-desc]');
    const items = Array.from(workList.querySelectorAll('[data-work-index]'));
    const pointerQuery = window.matchMedia('(hover: hover) and (pointer: fine) and (min-width: 1180px)');
    let preloaded = false;

    const preloadImages = () => {
      if (preloaded) return;
      preloaded = true;
      items.forEach((item) => {
        if (item.dataset.workImage) {
          const img = new Image();
          img.src = item.dataset.workImage;
        }
      });
    };

    const getPreviewLeft = () => {
      const listRect = workList.getBoundingClientRect();
      let maxRight = 0;
      items.forEach((item) => {
        const head = item.querySelector('.bm-work-head');
        if (!head) return;
        Array.from(head.children).forEach((child) => {
          const r = child.getBoundingClientRect().right - listRect.left;
          if (r > maxRight) maxRight = r;
        });
      });
      return Math.ceil(maxRight + 48);
    };

    const showPreview = (item) => {
      if (!pointerQuery.matches) return;
      preloadImages();
      items.forEach((el) => el.classList.toggle('is-active', el === item));
      rail.style.left = `${getPreviewLeft()}px`;
      if (imgEl && item.dataset.workImage) {
        if (imgEl.getAttribute('src') !== item.dataset.workImage) {
          imgEl.src = item.dataset.workImage;
        }
        imgEl.alt = item.dataset.workTitle || '';
      }
      if (descEl) {
        descEl.textContent = item.dataset.workDesc || '';
      }
      preview.classList.add('is-visible');
    };

    const hidePreview = () => {
      items.forEach((el) => el.classList.remove('is-active'));
      preview.classList.remove('is-visible');
    };

    items.forEach((item) => {
      const trigger = item.querySelector('.bm-exp-company');
      if (!trigger) return;
      trigger.addEventListener('mouseenter', () => showPreview(item));
      trigger.addEventListener('mouseleave', hidePreview);
      trigger.addEventListener('focusin', () => showPreview(item));
      trigger.addEventListener('focusout', hidePreview);
    });

    pointerQuery.addEventListener('change', (e) => {
      if (!e.matches) hidePreview();
    });
  };

  initSplitHero();
  initTrueFocus();
  initBlurText();
  initScrollReveal();
  initCountUp();
  initClickSpark();
  initWorkPreview();
});
