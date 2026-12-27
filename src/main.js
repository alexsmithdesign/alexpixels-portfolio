import './style.css';
import { artworks } from './gallery-data.js';
import { shopCategories } from './shop-data.js';

/* ===============================
   SCROLL FADE-IN SECTIONS
================================ */
const fadeObserver = new IntersectionObserver((entries) => {
  entries.forEach(entry => {
    if (entry.isIntersecting) {
      entry.target.classList.add('visible');
      fadeObserver.unobserve(entry.target);
    }
  });
}, { threshold: 0.1, rootMargin: '0px 0px -15% 0px' });

const fadeSections = Array.from(document.querySelectorAll('.fade-in-section'));
fadeSections.forEach(el => fadeObserver.observe(el));

// Sections already on screen at load fade in one after another.
requestAnimationFrame(() => {
  let delay = 0;
  fadeSections.forEach(el => {
    const rect = el.getBoundingClientRect();
    if (rect.top < window.innerHeight && rect.bottom > 0 && !el.classList.contains('visible')) {
      setTimeout(() => {
        el.classList.add('visible');
        fadeObserver.unobserve(el);
      }, delay);
      delay += 250;
    }
  });
});

// Small WebP copy made by scripts/make-thumbs.py; falls back to the full picture if it's missing.
const thumbOf = src => src.replace(/^\/assets\/([^/]+)\.(png|jpe?g|gif)$/i, '/assets/thumbs/$1.webp');
function setThumb(img, src) {
  const t = thumbOf(src);
  if (t !== src) img.addEventListener('error', () => { if (img.src.endsWith('.webp')) img.src = src; }, { once: true });
  img.src = t;
}

/* ===============================
   ART GALLERY — STACKED 3D RINGS
   Three rings stacked on top of each other, each spinning the opposite way from
   its neighbour. Pictures fill the rows in order (first set in the top row, and
   so on). Only each ring's front half shows; pictures fade as they turn away.
   A row with too few pictures to go all the way round repeats them.
   On phones (≤768px) the rows run flat instead: plain sliding strips, no 3D,
   which is much lighter for phone graphics chips.
   Drag a row to spin it (with momentum); the wheel / trackpad speeds every row
   along its own direction; hovering a row pauses it; keyboard focus spins the
   focused picture to the front.
================================ */
const artStage = document.getElementById('art-stage');
const artTrack = document.getElementById('art-track');
let artDragMoved = false;

// Build one card per artwork (src/gallery-data.js).
function buildArtItem(art) {
  const item = document.createElement('figure');
  item.className = 'art-item';
  const card = document.createElement('button');
  card.type = 'button';
  card.className = 'art-card';
  card.dataset.slug = art.slug;
  card.setAttribute('aria-label', `Open ${art.title}`);
  const img = document.createElement('img');
  setThumb(img, art.image);
  img.alt = art.alt || '';
  img.decoding = 'async';
  img.draggable = false;
  const caption = document.createElement('figcaption');
  caption.className = 'art-title';
  caption.innerHTML = '<span class="gallery-title-text"></span><span class="gallery-title-rect"></span>';
  caption.firstChild.textContent = art.title;
  card.append(img, caption);
  item.append(card);
  return item;
}

if (artTrack) {
  artworks.forEach(art => artTrack.append(buildArtItem(art)));
  // One listener for every card, the repeated copies included.
  artTrack.addEventListener('click', e => {
    const card = e.target.closest('.art-card');
    if (!card || artDragMoved) return;   // a drag, not a click
    openArtwork(card.dataset.slug);
  });
}

if (artStage && artTrack) {
  const ROWS = 3;
  const AUTO_SPEED = 28;      // px per second along each row
  const GAP = 40;             // space between pictures in a row
  const ROW_GAP = 0.14;       // fraction of each row's height left empty between rows
  const PAD_Y = 36;           // space above the top row and below the bottom row (inside the stage, so shadows show)
  const MIN_ASPECT = 0.6, MAX_ASPECT = 1.8;   // card width limits, as multiples of its height
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const flatQuery = window.matchMedia('(max-width: 768px)');
  let flat = flatQuery.matches;
  const originals = Array.from(artTrack.querySelectorAll('.art-item'));
  const perRow = Math.ceil(originals.length / ROWS);

  const rows = Array.from({ length: ROWS }, (_, r) => ({
    dir: r % 2 === 0 ? -1 : 1,                    // top row runs left, middle right, bottom left
    originals: originals.slice(r * perRow, (r + 1) * perRow),
    copies: [],                                   // clones that repeat the row round the ring
    slots: [],                                    // [{ el, s }] s = arc position of the slot's centre
    C: 1, R: 1, y: 0,
    offset: 0, vel: 0, spin: 0, target: null,
  }));
  rows.forEach((row, r) => row.originals.forEach(el => { el.dataset.row = r; }));

  const wrap = (v, m) => ((v % m) + m) % m;
  let cardH = 240, pitch = 280, padY = PAD_Y;

  function cardWidth(item) {
    const img = item.querySelector('img');
    const aspect = img.naturalWidth ? img.naturalWidth / img.naturalHeight : 1;
    return Math.round(cardH * Math.min(MAX_ASPECT, Math.max(MIN_ASPECT, aspect)));
  }

  function setCopies(row, k) {
    while (row.copies.length > k - 1) row.copies.pop().forEach(el => el.remove());
    while (row.copies.length < k - 1) {
      row.copies.push(row.originals.map(orig => {
        const clone = orig.cloneNode(true);
        clone.setAttribute('aria-hidden', 'true');           // screen readers / Tab see each piece once
        clone.querySelector('.art-card').tabIndex = -1;
        artTrack.append(clone);
        return clone;
      }));
    }
  }

  function layout() {
    const stageW = artStage.clientWidth, stageH = artStage.clientHeight;
    flat = flatQuery.matches;
    artStage.classList.toggle('is-flat', flat);
    padY = window.innerWidth <= 1024 ? 20 : PAD_Y;
    pitch = (stageH - padY * 2) / ROWS;
    cardH = Math.round(pitch * (1 - ROW_GAP));
    artStage.style.setProperty('--card-h', `${cardH}px`);
    // Big enough that pictures reach the stage's edges before they turn away.
    const minR = Math.max(stageW * 0.95, 700);
    rows.forEach((row, r) => {
      const widths = row.originals.map(cardWidth);
      const setLen = widths.reduce((sum, w) => sum + w + GAP, 0) || 1;
      // Flat strip: just long enough that no picture is on screen twice.
      const k = Math.max(1, Math.ceil((flat ? stageW + 2 * Math.max(...widths, 0) : 2 * Math.PI * minR) / setLen));
      setCopies(row, k);
      const frac = row.offset / row.C;                         // keep the spin's place across relayouts
      row.C = setLen * k;
      row.R = row.C / (2 * Math.PI);
      row.offset = frac * row.C;
      row.y = (r - (ROWS - 1) / 2) * pitch;
      row.slots = [];
      let s = 0;
      [row.originals, ...row.copies].forEach(set => set.forEach((el, i) => {
        el.querySelector('.art-card').style.width = `${widths[i]}px`;
        if (flat) { el.style.opacity = ''; el.style.transform = ''; el.style.removeProperty('--shade'); el.classList.remove('is-ghost'); }
        row.slots.push({ el, s: s + widths[i] / 2, w: widths[i] });
        s += widths[i] + GAP;
      }));
    });
  }

  function renderFlat() {
    const half = artStage.clientWidth / 2;
    for (const row of rows) {
      for (const { el, s, w } of row.slots) {
        const x = wrap(s + row.offset + row.C / 2, row.C) - row.C / 2;
        const shown = Math.abs(x) < half + w / 2;
        el.style.visibility = shown ? '' : 'hidden';
        if (shown) el.style.transform = `translate3d(${x.toFixed(1)}px, ${row.y.toFixed(1)}px, 0)`;
      }
    }
  }

  function render() {
    if (flat) return renderFlat();
    for (const row of rows) {
      for (const { el, s } of row.slots) {
        const a = (wrap(s + row.offset + row.C / 2, row.C) - row.C / 2) / row.R;   // 0 = front, ±π = back
        const c = Math.cos(a);
        const opacity = Math.min(1, Math.max(0, (c - 0.15) / 0.35));
        el.style.transform = `translate3d(${(Math.sin(a) * row.R).toFixed(1)}px, ${row.y.toFixed(1)}px, ${((c - 1) * row.R).toFixed(1)}px) rotateY(${a.toFixed(4)}rad)`;
        el.style.opacity = opacity.toFixed(3);
        el.style.setProperty('--shade', ((1 - c) * 0.9).toFixed(3));
        el.classList.toggle('is-ghost', opacity < 0.15);
        el.style.visibility = opacity === 0 ? 'hidden' : '';
      }
    }
  }

  let hoverRow = -1, dragRow = -1, running = false, lastT = 0;

  function frame(t) {
    if (!running) return;
    const dt = lastT ? Math.min((t - lastT) / 1000, 0.05) : 0;
    lastT = t;
    rows.forEach((row, r) => {
      if (r === dragRow) return;
      if (row.target !== null) {
        row.offset += (row.target - row.offset) * Math.min(1, dt * 5);
        if (Math.abs(row.target - row.offset) < 0.5) { row.offset = row.target; row.target = null; }
        return;
      }
      const goal = (r === hoverRow || reduceMotion.matches) ? 0 : AUTO_SPEED;
      row.spin += (goal - row.spin) * Math.min(1, dt * 2.5);
      row.vel *= Math.exp(-dt * 2.4);
      if (Math.abs(row.vel) < 1) row.vel = 0;
      row.offset += (row.dir * row.spin + row.vel) * dt;
    });
    render();
    requestAnimationFrame(frame);
  }
  function start() { if (running) return; running = true; lastT = 0; requestAnimationFrame(frame); }
  function stop() { running = false; }
  new IntersectionObserver(([entry]) => { entry.isIntersecting ? start() : stop(); }).observe(artStage);

  const rowOf = el => Number(el?.closest?.('.art-item')?.dataset.row ?? -1);
  const rowAtY = clientY => {
    const r = artStage.getBoundingClientRect();
    return Math.min(ROWS - 1, Math.max(0, Math.floor((clientY - r.top - padY) / pitch)));
  };

  // Hover pauses that row.
  artTrack.addEventListener('pointerover', e => { if (e.pointerType === 'mouse' && e.target.closest('.art-card')) hoverRow = rowOf(e.target); });
  artTrack.addEventListener('pointerout', e => { if (e.pointerType === 'mouse' && !e.relatedTarget?.closest?.('.art-card')) hoverRow = -1; });

  // Keyboard focus: spin the focused picture to the front of its row.
  artTrack.addEventListener('focusin', e => {
    if (!e.target.matches(':focus-visible')) return;
    const r = rowOf(e.target), row = rows[r];
    const slot = row?.slots.find(sl => sl.el.contains(e.target));
    if (!slot) return;
    const off = wrap(slot.s + row.offset + row.C / 2, row.C) - row.C / 2;
    row.target = row.offset - off;
    row.vel = 0;
    hoverRow = r;
  });
  artTrack.addEventListener('focusout', () => { hoverRow = -1; });

  // Wheel / trackpad: every row speeds along its own direction (scroll back reverses them).
  artStage.addEventListener('wheel', e => {
    e.preventDefault();
    const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    const px = e.deltaMode === 1 ? d * 32 : d;
    rows.forEach(row => {
      row.target = null;
      row.vel = Math.max(-2400, Math.min(2400, row.vel + row.dir * px * 4));
    });
    if (!running) { rows.forEach(row => { row.offset += row.dir * px; }); render(); }
  }, { passive: false });

  // Drag / swipe: the row under the pointer follows it, then glides on.
  let startX = 0, lastX = 0, lastMoveT = 0, pressRow = -1;
  artStage.addEventListener('pointerdown', e => {
    if (e.button !== 0) return;
    pressRow = rowAtY(e.clientY);
    artDragMoved = false;
    startX = lastX = e.clientX; lastMoveT = performance.now();
  });
  window.addEventListener('pointermove', e => {
    if (pressRow < 0) return;
    if (!artDragMoved && Math.abs(e.clientX - startX) > 5) {
      artDragMoved = true; dragRow = pressRow;
      rows[dragRow].target = null;
      artStage.classList.add('dragging');
    }
    if (!artDragMoved) return;
    const row = rows[dragRow], now = performance.now(), dx = e.clientX - lastX;
    row.offset += dx;
    row.vel = dx / Math.max(0.016, (now - lastMoveT) / 1000) * 0.8;
    lastX = e.clientX; lastMoveT = now;
    if (!running) render();
  });
  const endDrag = () => {
    if (pressRow < 0) return;
    if (dragRow >= 0 && performance.now() - lastMoveT > 120) rows[dragRow].vel = 0;   // held still: no fling
    pressRow = dragRow = -1;
    artStage.classList.remove('dragging');
    setTimeout(() => { artDragMoved = false; }, 0);   // let the click handler see it first
  };
  window.addEventListener('pointerup', endDrag);
  window.addEventListener('pointercancel', endDrag);

  // Card widths come from each picture's shape, so re-lay out as pictures load.
  let relayoutQueued = false;
  const relayout = () => {
    if (relayoutQueued) return;
    relayoutQueued = true;
    requestAnimationFrame(() => { relayoutQueued = false; layout(); render(); });
  };
  originals.forEach(item => {
    const img = item.querySelector('img');
    if (!img.complete) img.addEventListener('load', relayout, { once: true });
  });

  layout();
  render();
  window.addEventListener('resize', relayout);
}

/* ===============================
   LIGHTBOX (zoom an image)
   A <dialog> so it can open on top of an artwork page (both live in the top layer).
================================ */
const lightbox = document.getElementById('gallery-lightbox');
const lightboxImg = document.getElementById('gallery-lightbox-img');
const lightboxPrev = document.getElementById('lightbox-prev');
const lightboxNext = document.getElementById('lightbox-next');

let lightboxImages = [];
let lightboxIndex = 0;

function updateLightboxArrows() {
  lightboxPrev.hidden = lightboxIndex <= 0;
  lightboxNext.hidden = lightboxIndex >= lightboxImages.length - 1;
}

// images: [{ src, alt }]; starts at `index`.
function openLightbox(images, index = 0) {
  lightboxImages = images;
  lightboxIndex = index;
  showLightboxImage();
  if (!lightbox.open) lightbox.showModal();
  requestAnimationFrame(() => lightbox.classList.add('visible'));
}

function showLightboxImage() {
  const { src, alt } = lightboxImages[lightboxIndex];
  lightbox.classList.remove('zoomed');
  lightboxImg.src = src;
  lightboxImg.alt = alt || '';
  updateLightboxArrows();
}

function closeLightbox() {
  if (!lightbox.open) return;
  lightbox.classList.remove('visible', 'zoomed');
  setTimeout(() => {
    lightbox.close();
    lightboxImg.src = '';
  }, 300);   // matches the CSS fade
}

function lightboxNav(dir) {
  const next = lightboxIndex + dir;
  if (next < 0 || next >= lightboxImages.length) return;
  lightboxIndex = next;
  showLightboxImage();
}

lightboxPrev.addEventListener('click', (e) => { e.stopPropagation(); lightboxNav(-1); });
lightboxNext.addEventListener('click', (e) => { e.stopPropagation(); lightboxNav(1); });

lightboxImg.addEventListener('click', (e) => {
  e.stopPropagation();
  lightbox.classList.toggle('zoomed');
});

lightbox.addEventListener('click', (e) => {
  if (e.target === lightbox) closeLightbox();
});

document.getElementById('lightbox-close').addEventListener('click', (e) => {
  e.stopPropagation();
  closeLightbox();
});

// Escape: fade out instead of the dialog's instant close.
lightbox.addEventListener('cancel', e => { e.preventDefault(); closeLightbox(); });

document.addEventListener('keydown', e => {
  if (!lightbox.open) return;
  if (e.key === 'ArrowLeft') lightboxNav(-1);
  if (e.key === 'ArrowRight') lightboxNav(1);
});

/* ===============================
   SIDE PANEL NAV
================================ */
const sidePanel = document.getElementById('side-panel');
const sideToggle = document.getElementById('side-toggle');
const sideScrim = document.getElementById('side-scrim');
const drawerQuery = window.matchMedia('(max-width: 1024px)');

function setDrawer(open) {
  if (!sidePanel) return;
  if (!open) closeShopFlyout();
  sidePanel.classList.toggle('open', open);
  sideScrim.classList.toggle('visible', open);
  sideToggle.setAttribute('aria-expanded', String(open));
  sideToggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
  document.documentElement.classList.toggle('nav-open', open);
  if (open) sidePanel.querySelector('.side-more')?.focus({ preventScroll: true });
}

if (sidePanel && sideToggle && sideScrim) {
  sideToggle.addEventListener('click', () => setDrawer(!sidePanel.classList.contains('open')));
  sideScrim.addEventListener('click', () => setDrawer(false));
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && sidePanel.classList.contains('open')) {
      setDrawer(false);
      sideToggle.focus();
    }
  });
  // Any link in the drawer closes it (the link's own action still runs).
  sidePanel.querySelectorAll('a').forEach(a => {
    a.addEventListener('click', () => { if (drawerQuery.matches) setDrawer(false); });
  });
  // Leaving drawer mode (e.g. rotating a tablet) resets it.
  drawerQuery.addEventListener('change', () => setDrawer(false));
}

/* ===============================
   SHOP FLYOUT
   The side panel's shop categories each open a list of their items
   (src/shop-data.js) in a panel that slides out from under the nav border;
   "VIEW ALL ASSETS" (data-shop-cat="all") opens every category, in sections.
   Clicking the open category again, the close button, clicking elsewhere or
   Escape closes it. In the phone drawer it covers the drawer like a sub-page.
================================ */
const shopFlyout = document.getElementById('shop-flyout');
const shopCatButtons = Array.from(document.querySelectorAll('[data-shop-cat]'));
let openShopCat = null;

const countLabel = n => `${n} ${n === 1 ? 'ITEM' : 'ITEMS'}`;

function shopItemCard(item) {
  const li = document.createElement('li');
  const a = document.createElement('a');
  a.className = 'shop-flyout-item';
  a.href = item.url;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  a.setAttribute('aria-label', `${item.name}${item.free ? ' (free)' : ''} on itch.io (opens in a new tab)`);
  const thumb = document.createElement('span');
  thumb.className = 'shop-flyout-thumb';
  const img = document.createElement('img');
  setThumb(img, item.image);
  img.alt = '';
  img.loading = 'lazy';
  thumb.append(img);
  const meta = document.createElement('span');
  meta.className = 'shop-flyout-meta';
  const name = document.createElement('span');
  name.className = 'shop-flyout-name';
  name.textContent = item.name;
  const cta = document.createElement('span');
  cta.className = 'shop-flyout-cta';
  cta.textContent = item.free ? 'GET FREE >' : 'GET NOW >';
  meta.append(name, cta);
  a.append(thumb, meta);
  li.append(a);
  return li;
}

function shopItemList(items) {
  const ul = document.createElement('ul');
  ul.className = 'shop-flyout-list';
  ul.append(...items.map(shopItemCard));
  return ul;
}

// id: a category id, or 'all' for every category in its own section.
function renderShopFlyout(id) {
  const all = id === 'all';
  const cats = all ? shopCategories : shopCategories.filter(c => c.id === id);
  const total = cats.reduce((n, c) => n + c.items.length, 0);
  shopFlyout.querySelector('.shop-flyout-title').textContent = all ? 'ALL ASSETS' : cats[0].title;
  shopFlyout.querySelector('.shop-flyout-count').textContent = countLabel(total);
  const body = shopFlyout.querySelector('.shop-flyout-body');
  if (all) {
    body.replaceChildren(...cats.map(cat => {
      const section = document.createElement('section');
      section.className = 'shop-flyout-section';
      const h = document.createElement('h4');
      h.className = 'shop-flyout-subtitle';
      h.textContent = cat.title;
      const count = document.createElement('span');
      count.className = 'shop-flyout-subcount';
      count.textContent = countLabel(cat.items.length);
      h.append(count);
      section.append(h, shopItemList(cat.items));
      return section;
    }));
  } else {
    body.replaceChildren(shopItemList(cats[0].items));
  }
  shopFlyout.querySelector('.shop-flyout-inner').scrollTop = 0;
}

function openShopFlyout(id, focusIt) {
  if (!shopFlyout || (id !== 'all' && !shopCategories.some(c => c.id === id))) return;
  const swapping = openShopCat !== null;
  renderShopFlyout(id);
  openShopCat = id;
  shopFlyout.classList.add('open');
  shopCatButtons.forEach(b => b.setAttribute('aria-expanded', String(b.dataset.shopCat === id)));
  if (swapping && !reduceMotionMQ.matches) {
    shopFlyout.querySelector('.shop-flyout-inner').animate(
      [{ opacity: 0, transform: 'translateX(-10px)' }, { opacity: 1, transform: 'none' }],
      { duration: 260, easing: 'ease-out' });
  }
  if (focusIt) shopFlyout.querySelector('.shop-flyout-title').focus({ preventScroll: true });
}

function closeShopFlyout(returnFocus) {
  if (!openShopCat || !shopFlyout) return;
  const btn = shopCatButtons.find(b => b.dataset.shopCat === openShopCat);
  openShopCat = null;
  shopFlyout.classList.remove('open');
  shopCatButtons.forEach(b => b.setAttribute('aria-expanded', 'false'));
  if (returnFocus) btn?.focus({ preventScroll: true });
}

const reduceMotionMQ = window.matchMedia('(prefers-reduced-motion: reduce)');

if (shopFlyout) {
  shopCatButtons.forEach(btn => {
    btn.addEventListener('click', e => {
      if (openShopCat === btn.dataset.shopCat) closeShopFlyout();
      else openShopFlyout(btn.dataset.shopCat, e.detail === 0);   // detail 0: keyboard, so move focus into the list
    });
  });
  shopFlyout.querySelector('.shop-flyout-close').addEventListener('click', () => closeShopFlyout(true));
  // Clicking anywhere else closes it.
  document.addEventListener('pointerdown', e => {
    if (!openShopCat) return;
    if (shopFlyout.contains(e.target) || e.target.closest('[data-shop-cat]')) return;
    closeShopFlyout();
  });
  // Escape closes it first (before the phone drawer's own Escape).
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape' || !openShopCat || document.querySelector('dialog[open]')) return;
    e.stopImmediatePropagation();
    closeShopFlyout(true);
  }, true);
  // Opening the About modal closes it.
  document.querySelectorAll('[data-open-modal]').forEach(el => el.addEventListener('click', () => closeShopFlyout()));
}

/* ===============================
   SITE MODALS (About, artwork pages)
   Links/buttons with data-open-modal="about" open #<name>-modal.
================================ */
const reduceMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
const hud = document.getElementById('hud');
const MODAL_CLOSE_MS = 480;   // matches the HUD/backdrop reverse animation in CSS

function openModal(modal) {
  if (!modal || modal.open) return;
  // Only one modal at a time.
  document.querySelectorAll('dialog.site-modal[open]').forEach(m => closeModal(m, true));
  modal.classList.remove('closing', 'hud-in');
  // The HUD has to live inside the dialog to render above its backdrop (top layer).
  if (hud) modal.prepend(hud);
  modal.showModal();
  modal.querySelector('.site-modal-panel').scrollTop = 0;
  document.documentElement.classList.add('modal-open');
  // Two frames: let the parked (off-corner) state paint before animating in.
  requestAnimationFrame(() => requestAnimationFrame(() => modal.classList.add('hud-in')));
}

function closeModal(modal, instant = false) {
  if (!modal || !modal.open || modal.dataset.closing) return;
  const finish = () => {
    modal.close();
    modal.classList.remove('closing', 'hud-in');
    delete modal.dataset.closing;
    if (!document.querySelector('dialog.site-modal[open]')) {
      document.documentElement.classList.remove('modal-open');
    }
  };
  if (instant) { finish(); return; }
  modal.dataset.closing = '1';
  modal.classList.add('closing');
  modal.classList.remove('hud-in');   // HUD frames slide back out to their corners
  setTimeout(finish, reduceMotionQuery.matches ? 200 : MODAL_CLOSE_MS);
}

document.querySelectorAll('[data-open-modal]').forEach(el => {
  el.addEventListener('click', e => {
    e.preventDefault();
    openModal(document.getElementById(`${el.dataset.openModal}-modal`));
  });
});

document.querySelectorAll('dialog.site-modal').forEach(modal => {
  modal.querySelectorAll('[data-close-modal]').forEach(btn => {
    btn.addEventListener('click', () => closeModal(modal));
  });
  // Escape: animate out instead of closing instantly.
  modal.addEventListener('cancel', e => { e.preventDefault(); closeModal(modal); });
  // Click on the dimmed backdrop (outside the panel) closes it.
  modal.addEventListener('click', e => { if (e.target === modal) closeModal(modal); });
});

/* ===============================
   ARTWORK PAGES
   One shared dialog (#art-modal) rendered from src/gallery-data.js.
   Each piece has its own URL (#art/<slug>): shareable, and Back closes it.
================================ */
const artModal = document.getElementById('art-modal');
const artPage = document.getElementById('art-page');
const ART_HASH = '#art/';
let currentArt = -1;
let artHashPushed = false;   // true when we added the #art/ history entry (so Back can undo it)

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

// An image that opens the lightbox (with every image on this page) when clicked.
function zoomableFigure(src, alt, caption, className) {
  const fig = el('figure', className);
  const btn = el('button', 'art-zoom');
  btn.type = 'button';
  btn.setAttribute('aria-label', `Enlarge image${alt ? ': ' + alt : ''}`);
  const img = el('img');
  img.src = src;
  img.alt = alt || '';
  btn.append(img);
  fig.append(btn);
  if (caption) fig.append(el('figcaption', 'art-caption', caption));
  return fig;
}

function renderArtwork(index) {
  const art = artworks[index];
  currentArt = index;
  artPage.replaceChildren();

  const head = el('header', 'art-page-head');
  head.append(el('p', 'art-page-kicker', `ART GALLERY · ${String(index + 1).padStart(2, '0')} / ${String(artworks.length).padStart(2, '0')}`));
  const title = el('h2', 'art-page-title', art.title);
  title.id = 'art-page-title';
  head.append(title);
  if (art.tags?.length) {
    const tags = el('ul', 'art-page-tags');
    art.tags.forEach(t => tags.append(el('li', null, t)));
    head.append(tags);
  }
  artPage.append(head);

  artPage.append(zoomableFigure(art.image, art.alt, null, 'art-page-hero'));

  if (art.description?.length) {
    const body = el('div', 'art-page-body');
    art.description.forEach(p => body.append(el('p', null, p)));
    artPage.append(body);
  }

  if (art.sections?.length) {
    const sections = el('div', 'art-page-sections');
    art.sections.forEach(sec => {
      if (sec.type === 'heading') sections.append(el('h3', 'art-section-heading', sec.text));
      else if (sec.type === 'text') sections.append(el('p', 'art-section-text', sec.text));
      else if (sec.type === 'image') sections.append(zoomableFigure(sec.src, sec.alt, sec.caption, 'art-section-image'));
      else if (sec.type === 'images') {
        const grid = el('div', 'art-section-grid');
        sec.items.forEach(it => grid.append(zoomableFigure(it.src, it.alt, it.caption, 'art-section-image')));
        sections.append(grid);
      }
    });
    artPage.append(sections);
  }

  // Previous / next (wraps around).
  const nav = el('nav', 'art-page-nav');
  nav.setAttribute('aria-label', 'More artwork');
  [[-1, 'PREV'], [1, 'NEXT']].forEach(([dir, label]) => {
    const target = artworks[(index + dir + artworks.length) % artworks.length];
    const btn = el('button', `art-page-step art-page-step--${dir < 0 ? 'prev' : 'next'}`);
    btn.type = 'button';
    btn.append(el('span', 'art-page-step-label', dir < 0 ? `< ${label}` : `${label} >`), el('span', 'art-page-step-title', target.title));
    btn.addEventListener('click', () => stepArtwork(dir));
    nav.append(btn);
  });
  artPage.append(nav);

  // Every zoomable image on the page, in order, for lightbox prev/next.
  const zooms = Array.from(artPage.querySelectorAll('.art-zoom img'));
  const images = zooms.map(img => ({ src: img.getAttribute('src'), alt: img.alt }));
  zooms.forEach((img, i) => img.parentElement.addEventListener('click', () => openLightbox(images, i)));

  artModal.querySelector('.site-modal-panel').scrollTop = 0;
}

function openArtwork(slug, { updateUrl = true } = {}) {
  const index = artworks.findIndex(a => a.slug === slug);
  if (index === -1) return;
  renderArtwork(index);
  if (!artModal.open) openModal(artModal);
  if (updateUrl && location.hash !== ART_HASH + slug) {
    history.pushState({ art: slug }, '', ART_HASH + slug);
    artHashPushed = true;
  }
}

function stepArtwork(dir) {
  const index = (currentArt + dir + artworks.length) % artworks.length;
  renderArtwork(index);
  // Stepping replaces the URL rather than stacking history entries, so one Back still closes the page.
  history.replaceState({ art: artworks[index].slug }, '', ART_HASH + artworks[index].slug);
}

function slugFromHash() {
  return location.hash.startsWith(ART_HASH) ? decodeURIComponent(location.hash.slice(ART_HASH.length)) : null;
}

if (artModal && artPage) {
  // Closing the page by any route (×, Escape, backdrop, opening About) clears its URL.
  artModal.addEventListener('close', () => {
    if (!slugFromHash()) return;
    if (artHashPushed) { artHashPushed = false; history.back(); }
    else history.replaceState(null, '', location.pathname + location.search);
  });

  // Back/forward buttons.
  window.addEventListener('popstate', () => {
    const slug = slugFromHash();
    if (slug) openArtwork(slug, { updateUrl: false });
    else { artHashPushed = false; if (artModal.open) closeModal(artModal); }
  });

  // Arrow keys step between pieces (the lightbox handles them itself when it's open).
  document.addEventListener('keydown', e => {
    if (!artModal.open || lightbox.open || artModal.dataset.closing) return;
    if (e.key === 'ArrowLeft') stepArtwork(-1);
    if (e.key === 'ArrowRight') stepArtwork(1);
  });

  // Arriving on a shared link opens that piece.
  const initial = slugFromHash();
  if (initial) openArtwork(initial, { updateUrl: false });
}

/* ===============================
   SMOOTH SCROLL
================================ */
document.querySelectorAll('a[href^="#"]:not([data-open-modal])').forEach(anchor => {
  anchor.addEventListener('click', e => {
    e.preventDefault();
    const target = document.querySelector(anchor.getAttribute('href'));
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  });
});

/* ===============================
   EMAIL COPY TO CLIPBOARD
================================ */
document.querySelectorAll('.email-icon-btn').forEach(btn => {
  let timeout1, timeout2;
  btn.addEventListener('click', () => {
    const tooltip = btn.querySelector('.email-tooltip');
    clearTimeout(timeout1);
    clearTimeout(timeout2);
    navigator.clipboard?.writeText('design.alexsmith@gmail.com').catch(() => {});   // (blocked clipboard: the tooltip still shows the address)
    tooltip.classList.remove('fade-out');
    tooltip.classList.add('visible');
    timeout1 = setTimeout(() => {
      tooltip.classList.add('fade-out');
      timeout2 = setTimeout(() => {
        tooltip.classList.remove('visible', 'fade-out');
      }, 500);
    }, 2500);
  });
});

/* ===============================
   SPRITE COMPANION
================================ */
const spriteCompanion = document.getElementById('sprite-companion');
const spriteCharacter = document.getElementById('sprite-character');
const spriteBubble = document.getElementById('sprite-bubble');
const spriteBubbleText = document.getElementById('sprite-bubble-text');

const FRAME_SIZE = 128;
const isMobile = () => window.innerWidth <= 768;

function setSpriteFrame(col, row) {
  const size = isMobile() ? 96 : FRAME_SIZE;
  const scale = size / FRAME_SIZE;
  spriteCharacter.style.backgroundPosition =
    `${-col * FRAME_SIZE * scale}px ${-row * FRAME_SIZE * scale}px`;
}

const sectionConfig = [
  { el: document.getElementById('gallery'), id: 'gallery', message: "Welcome to the portfolio of Alex Smith! Please check out their work!" },
];

let entryComplete = false;
let currentSectionId = null;
let walkTimer = null;
let bubbleDismissed = false;

spriteCompanion.addEventListener('click', () => {
  if (spriteBubble.classList.contains('visible')) {
    hideBubble();
    bubbleDismissed = true;
    setTimeout(() => { bubbleDismissed = false; }, 2000);
  }
});

function showBubble(text) {
  if (bubbleDismissed) return;
  spriteBubbleText.textContent = text;
  spriteBubble.classList.add('visible');
}

function hideBubble() {
  spriteBubble.classList.remove('visible');
}

const visibilityMap = new Map();

function updateActiveBubble() {
  let active = null;
  for (const section of sectionConfig) {
    if (section.el && visibilityMap.get(section.el)) {
      active = section;
    }
  }

  if (active && currentSectionId !== active.id) {
    currentSectionId = active.id;
    hideBubble();
    setTimeout(() => showBubble(active.message), 400);
  } else if (!active && currentSectionId) {
    currentSectionId = null;
    hideBubble();
  }
}

const sectionObserver = new IntersectionObserver((entries) => {
  entries.forEach(entry => {
    visibilityMap.set(entry.target, entry.isIntersecting);
  });
  if (entryComplete) updateActiveBubble();
}, { threshold: 0.3 });

sectionConfig.forEach(s => {
  if (s.el) {
    visibilityMap.set(s.el, false);
    sectionObserver.observe(s.el);
  }
});

let lastScrollY = window.scrollY;
let scrollAccum = 0;
let scrollPingPongIdx = 0;
let scrollIdleTimer = null;
let lastFrameTime = 0;
const SCROLL_PER_FRAME = 40;
const MIN_FRAME_INTERVAL = 140;
const PING_PONG = [1, 0, 1, 2];

window.addEventListener('scroll', () => {
  if (!entryComplete) return;

  const currentY = window.scrollY;
  const delta = Math.abs(currentY - lastScrollY);
  const direction = currentY > lastScrollY ? 'down' : 'up';
  lastScrollY = currentY;

  scrollAccum += delta;
  const now = performance.now();
  if (scrollAccum >= SCROLL_PER_FRAME && now - lastFrameTime >= MIN_FRAME_INTERVAL) {
    scrollAccum = 0;
    lastFrameTime = now;
    scrollPingPongIdx = (scrollPingPongIdx + 1) % PING_PONG.length;
    const row = direction === 'down' ? 0 : 3;
    setSpriteFrame(PING_PONG[scrollPingPongIdx], row);
  }

  clearTimeout(scrollIdleTimer);
  scrollIdleTimer = setTimeout(() => {
    setSpriteFrame(1, 0);
    scrollAccum = 0;
    scrollPingPongIdx = 0;
  }, 150);
});

function startEntry() {
  let entryIdx = 0;
  setSpriteFrame(PING_PONG[0], 1);

  walkTimer = setInterval(() => {
    entryIdx = (entryIdx + 1) % PING_PONG.length;
    setSpriteFrame(PING_PONG[entryIdx], 1);
  }, 160);

  requestAnimationFrame(() => {
    spriteCompanion.classList.add('entered');
  });

  spriteCompanion.addEventListener('transitionend', function onEntry(e) {
    if (e.propertyName !== 'transform') return;
    spriteCompanion.removeEventListener('transitionend', onEntry);
    clearInterval(walkTimer);
    setSpriteFrame(1, 0);

    setTimeout(() => {
      entryComplete = true;
      lastScrollY = window.scrollY;
      updateActiveBubble();
    }, 300);
  });
}

setTimeout(startEntry, 800);

/* ===============================
   3D SPACE ID CARD
================================ */
const spaceidCard = document.getElementById('spaceid-card');
const spaceidGlare = document.getElementById('spaceid-glare');

if (spaceidCard) {
  const MAX_TILT = 15;

  function applyTilt(xPct, yPct) {
    const rotateY = (xPct - 0.5) * MAX_TILT * 2;
    const rotateX = (0.5 - yPct) * MAX_TILT * 2;
    spaceidCard.style.transform = `rotateX(${rotateX}deg) rotateY(${rotateY}deg)`;
    spaceidGlare.style.background = `radial-gradient(circle at ${xPct * 100}% ${yPct * 100}%, rgba(255,255,255,0.3) 0%, rgba(255,255,255,0.1) 30%, transparent 60%)`;
  }

  function resetTilt() {
    spaceidCard.style.transition = 'transform 0.6s cubic-bezier(0.16, 1, 0.3, 1)';
    spaceidCard.style.transform = 'rotateX(0deg) rotateY(0deg)';
    spaceidGlare.style.opacity = '0';
    spaceidCard.classList.remove('active');
  }

  spaceidCard.addEventListener('mouseenter', () => {
    spaceidCard.style.transition = 'transform 0.15s ease-out';
    spaceidGlare.style.opacity = '1';
  });

  spaceidCard.addEventListener('mousemove', (e) => {
    const rect = spaceidCard.getBoundingClientRect();
    const xPct = (e.clientX - rect.left) / rect.width;
    const yPct = (e.clientY - rect.top) / rect.height;
    applyTilt(xPct, yPct);
  });

  spaceidCard.addEventListener('mouseleave', resetTilt);

  spaceidCard.addEventListener('touchstart', (e) => {
    spaceidCard.style.transition = 'transform 0.15s ease-out';
    spaceidGlare.style.opacity = '1';
    spaceidCard.classList.add('active');
  }, { passive: true });

  spaceidCard.addEventListener('touchmove', (e) => {
    const touch = e.touches[0];
    const rect = spaceidCard.getBoundingClientRect();
    const xPct = Math.max(0, Math.min(1, (touch.clientX - rect.left) / rect.width));
    const yPct = Math.max(0, Math.min(1, (touch.clientY - rect.top) / rect.height));
    applyTilt(xPct, yPct);
  }, { passive: true });

  spaceidCard.addEventListener('touchend', resetTilt);
}

/* ===============================
   PALETTE TOGGLE (cold / warm — stored internally as cyan / beige)
   Theme lives on <html data-theme>; the inline script in <head> restores it before paint.
================================ */
const themeToggle = document.getElementById('theme-toggle');

if (themeToggle) {
  const root = document.documentElement;

  function syncToggle() {
    themeToggle.setAttribute('aria-checked', String(root.dataset.theme === 'beige'));
  }

  themeToggle.addEventListener('click', () => {
    const beige = root.dataset.theme !== 'beige';
    if (beige) root.dataset.theme = 'beige';
    else delete root.dataset.theme;
    try { localStorage.setItem('theme', beige ? 'beige' : 'cyan'); } catch {}
    syncToggle();
  });

  syncToggle();
}
