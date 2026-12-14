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
  const foldersSection = document.getElementById('bm-folders-section');
  const bookmarksHero = document.getElementById('bm-bookmarks-hero');
  const folders = document.querySelectorAll('[data-folder]');
  if (folders.length && foldersStack) {
    const closeAllFolders = () => {
      folders.forEach((f) => f.classList.remove('is-open'));
      foldersStack.classList.remove('has-open');
      if (bookmarksHero) bookmarksHero.classList.remove('ed-hidden');
      if (foldersSection) foldersSection.style.paddingTop = '';
    };

    folders.forEach((folder) => {
      folder.addEventListener('click', (e) => {
        if (e.target.closest('a') || e.target.closest('[data-folder-close]')) return;
        if (folder.classList.contains('is-open')) return;
        folders.forEach((f) => f.classList.remove('is-open'));
        folder.classList.add('is-open');
        foldersStack.classList.add('has-open');
        if (bookmarksHero) bookmarksHero.classList.add('ed-hidden');
        if (foldersSection) foldersSection.style.paddingTop = '8rem';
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
            <div class="react-activity-calendar__count">${displayTotal} contributions in the last year</div>
            <div class="react-activity-calendar__legend-colors">
              <span style="margin-right:4px">Less</span>${legendBoxes}<span style="margin-left:4px">More</span>
            </div>
          </footer>
        </article>`;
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
});
