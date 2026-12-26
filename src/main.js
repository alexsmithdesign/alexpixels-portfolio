import './style.css';

/* ===============================
   TYPEWRITER EFFECT
================================ */
function prepareTypewriter(el) {
  const text = el.textContent;
  el.textContent = '';
  el.setAttribute('data-tw-ready', '');
  for (const char of text) {
    const span = document.createElement('span');
    span.className = 'tw-char';
    span.textContent = char === ' ' ? ' ' : char;
    el.appendChild(span);
  }
}

function runTypewriter(el, charDelay = 30) {
  return new Promise(resolve => {
    const chars = el.querySelectorAll('.tw-char');
    if (!chars.length) { resolve(); return; }
    let i = 0;
    let lastTime = 0;
    function step(timestamp) {
      if (!lastTime) lastTime = timestamp;
      while (i < chars.length && timestamp - lastTime >= charDelay) {
        chars[i].classList.add('tw-visible');
        i++;
        lastTime += charDelay;
      }
      if (i < chars.length) {
        requestAnimationFrame(step);
      } else {
        resolve();
      }
    }
    requestAnimationFrame(step);
  });
}

/* ===============================
   PREPARE TYPEWRITER TARGETS
================================ */
document.querySelectorAll('.fade-in-section').forEach(section => {
  section.querySelectorAll('.section-title').forEach(el => prepareTypewriter(el));
});

/* ===============================
   SCROLL FADE-IN SECTIONS
================================ */
const fadeObserver = new IntersectionObserver((entries) => {
  entries.forEach(entry => {
    if (entry.isIntersecting) {
      entry.target.classList.add('visible');

      const cards = entry.target.querySelectorAll('.case-study-card');
      cards.forEach((card, i) => {
        setTimeout(() => card.classList.add('visible'), i * 150);
      });

      const sectionTitle = entry.target.querySelector('.section-title');
      if (sectionTitle) {
        setTimeout(() => runTypewriter(sectionTitle, 30), 200);
      }

      fadeObserver.unobserve(entry.target);
    }
  });
}, { threshold: 0.1, rootMargin: '0px 0px -15% 0px' });

const fadeSections = Array.from(document.querySelectorAll('.fade-in-section'));
fadeSections.forEach(el => fadeObserver.observe(el));

requestAnimationFrame(() => {
  let delay = 0;
  fadeSections.forEach(el => {
    const rect = el.getBoundingClientRect();
    if (rect.top < window.innerHeight && rect.bottom > 0 && !el.classList.contains('visible')) {
      setTimeout(() => {
        el.classList.add('visible');
        const sectionTitle = el.querySelector('.section-title');
        if (sectionTitle) setTimeout(() => runTypewriter(sectionTitle, 30), 200);
        fadeObserver.unobserve(el);
      }, delay);
      delay += 250;
    }
  });
});

/* ===============================
   ART GALLERY — FLOATING 3D DRIFT
   Images float at different depths and drift sideways forever.
   Work happens in screen space: each item has a screen-x that wraps
   around a loop wider than the stage, then gets converted to a 3D
   position, so nearer items move faster (parallax) and wrapping
   always happens off-screen.
================================ */
const artStage = document.getElementById('art-stage');
const artTrack = document.getElementById('art-track');
let artDragMoved = false;

if (artStage && artTrack) {
  const PERSPECTIVE = 1000;
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const artItems = Array.from(artTrack.querySelectorAll('.art-item'));

  // Depth layers: z (px toward the viewer), shade over the card, and vertical bands.
  const LAYERS = [
    { z: -700, shade: 0.55, bands: [-0.62, 0.05, 0.62, -0.25, 0.35] },
    { z: -300, shade: 0.28, bands: [0.4, -0.45, 0.1, -0.1, 0.5] },
    { z: 120,  shade: 0,    bands: [-0.2, 0.3, -0.35, 0.15] },
  ];

  // Small seeded random so the layout is the same on every visit.
  let seed = 7;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  // Deal items into layers round-robin (far, mid, near, far, ...).
  const layerCounts = [0, 0, 0];
  const placed = artItems.map((el, i) => {
    const layerIdx = i % LAYERS.length;
    const slot = layerCounts[layerIdx]++;
    return { el, layerIdx, slot, jitterX: rand() - 0.5, jitterY: rand() - 0.5, jitterZ: (rand() - 0.5) * 120 };
  });

  let stageW = 0, stageH = 0, pad = 0, loopW = 0, mobile = false;

  function layout() {
    stageW = artStage.clientWidth;
    stageH = artStage.clientHeight;
    mobile = window.innerWidth <= 768;
    pad = mobile ? 260 : 420;            // > half the largest on-screen card width
    loopW = stageW + pad * 2;

    placed.forEach(p => {
      const layer = LAYERS[p.layerIdx];
      const z = (mobile ? layer.z * 0.6 : layer.z) + p.jitterZ;
      p.scale = PERSPECTIVE / (PERSPECTIVE - z);
      p.z = z;
      const count = layerCounts[p.layerIdx];
      // Evenly spaced along the loop, nudged so spacing feels organic.
      p.baseX = ((p.slot + 0.5 + p.jitterX * 0.6) / count) * loopW + p.layerIdx * (loopW / 7);
      const band = layer.bands[p.slot % layer.bands.length] + p.jitterY * 0.12;
      p.y = (band * stageH * 0.42) / p.scale;
      p.el.style.setProperty('--shade', layer.shade);
      p.el.style.zIndex = String(p.layerIdx * 10 + p.slot);
    });
  }

  let offset = 0;
  let speed = 0;                 // current px/sec (eases toward target)
  const BASE_SPEED = 28;         // screen px/sec at depth scale 1
  let hovering = false;
  let dragging = false;
  let running = false;
  let lastT = 0;

  const mod = (n, m) => ((n % m) + m) % m;

  function render() {
    const cx = stageW / 2;
    for (const p of placed) {
      const screenX = mod(p.baseX - offset * p.scale, loopW) - pad;
      const x = (screenX - cx) / p.scale;
      p.el.style.transform = `translate3d(${x}px, ${p.y}px, ${p.z}px)`;
    }
  }

  function frame(t) {
    if (!running) return;
    const dt = lastT ? Math.min((t - lastT) / 1000, 0.05) : 0;
    lastT = t;
    const target = (hovering || dragging || reduceMotion.matches) ? 0 : BASE_SPEED;
    speed += (target - speed) * Math.min(1, dt * 3);
    offset += speed * dt;
    render();
    requestAnimationFrame(frame);
  }

  function start() {
    if (running) return;
    running = true;
    lastT = 0;
    requestAnimationFrame(frame);
  }
  function stop() { running = false; }

  // Only animate while the gallery is on screen.
  new IntersectionObserver(([entry]) => {
    entry.isIntersecting ? start() : stop();
  }).observe(artStage);

  // Hover / focus slows the drift to a stop.
  artTrack.addEventListener('pointerover', e => { if (e.pointerType === 'mouse' && e.target.closest('.art-card')) hovering = true; });
  artTrack.addEventListener('pointerout', e => { if (e.pointerType === 'mouse' && !e.relatedTarget?.closest?.('.art-card')) hovering = false; });
  artTrack.addEventListener('focusin', e => { if (e.target.matches(':focus-visible')) hovering = true; });
  artTrack.addEventListener('focusout', () => { hovering = false; });

  // Drag to scrub.
  let dragStartX = 0, dragStartOffset = 0;
  artStage.addEventListener('pointerdown', e => {
    if (e.button !== 0) return;
    dragging = true;
    artDragMoved = false;
    dragStartX = e.clientX;
    dragStartOffset = offset;
  });
  window.addEventListener('pointermove', e => {
    if (!dragging) return;
    const dx = e.clientX - dragStartX;
    if (Math.abs(dx) > 5 && !artDragMoved) {
      artDragMoved = true;
      artStage.classList.add('dragging');
    }
    if (artDragMoved) {
      offset = dragStartOffset - dx;
      if (!running) render();
    }
  });
  const endDrag = () => {
    if (!dragging) return;
    dragging = false;
    artStage.classList.remove('dragging');
    // Let the click handler see artDragMoved, then reset it.
    setTimeout(() => { artDragMoved = false; }, 0);
  };
  window.addEventListener('pointerup', endDrag);
  window.addEventListener('pointercancel', endDrag);

  // Horizontal wheel / trackpad swipe nudges the row; vertical scroll still scrolls the page.
  artStage.addEventListener('wheel', e => {
    if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
      e.preventDefault();
      offset += e.deltaX;
      if (!running) render();
    }
  }, { passive: false });

  layout();
  render();
  window.addEventListener('resize', () => { layout(); render(); });
}

/* ===============================
   GALLERY LIGHTBOX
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

function openLightbox(src) {
  const allImgs = Array.from(document.querySelectorAll('.art-card img'));
  lightboxImages = allImgs.map(img => img.src);
  lightboxIndex = lightboxImages.indexOf(src);
  if (lightboxIndex === -1) lightboxIndex = 0;
  lightboxImg.src = src;
  updateLightboxArrows();
  requestAnimationFrame(() => lightbox.classList.add('visible'));
}

function closeLightbox() {
  lightbox.classList.remove('visible', 'zoomed');
  lightbox.addEventListener('transitionend', () => {
    lightboxImg.src = '';
  }, { once: true });
}

function lightboxNav(dir) {
  const next = lightboxIndex + dir;
  if (next < 0 || next >= lightboxImages.length) return;
  lightboxIndex = next;
  lightbox.classList.remove('zoomed');
  lightboxImg.src = lightboxImages[lightboxIndex];
  updateLightboxArrows();
}

document.querySelectorAll('.art-card').forEach(card => {
  const img = card.querySelector('img');
  card.addEventListener('click', () => {
    if (artDragMoved) return;
    openLightbox(img.src);
  });
});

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

document.addEventListener('keydown', e => {
  if (!lightbox.classList.contains('visible')) return;
  if (e.key === 'Escape') closeLightbox();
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
   SITE MODALS (Shop, About)
   Links/buttons with data-open-modal="shop|about" open #<name>-modal.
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
  // Elements measured while hidden (shop scrollbars) need a re-measure.
  window.dispatchEvent(new Event('resize'));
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
   SHOP CUSTOM SCROLLBARS
================================ */
document.querySelectorAll('.shop-category').forEach(category => {
  const scrollContainer = category.querySelector('.shop-items-scroll');
  const scrollbar = category.querySelector('.shop-scrollbar');
  if (!scrollContainer || !scrollbar) return;

  const track = scrollbar.querySelector('.shop-scrollbar__track');
  const thumb = scrollbar.querySelector('.shop-scrollbar__thumb');

  function getScrollRatio() {
    const max = scrollContainer.scrollWidth - scrollContainer.clientWidth;
    return max > 0 ? scrollContainer.scrollLeft / max : 0;
  }

  function updateThumb() {
    const max = scrollContainer.scrollWidth - scrollContainer.clientWidth;
    if (max <= 0) {
      scrollbar.classList.add('hidden');
      return;
    }
    scrollbar.classList.remove('hidden');
    const pct = getScrollRatio() * 100;
    thumb.style.left = pct + '%';
  }

  scrollContainer.addEventListener('scroll', () => {
    if (!isDragging) updateThumb();
  });

  let isDragging = false;
  let dragStartX = 0;
  let dragStartScroll = 0;

  thumb.addEventListener('mousedown', e => {
    e.preventDefault();
    isDragging = true;
    dragStartX = e.clientX;
    dragStartScroll = scrollContainer.scrollLeft;
    thumb.style.transition = 'none';
    document.body.style.userSelect = 'none';
  });

  document.addEventListener('mousemove', e => {
    if (!isDragging) return;
    const trackWidth = track.getBoundingClientRect().width;
    const maxScroll = scrollContainer.scrollWidth - scrollContainer.clientWidth;
    const dx = e.clientX - dragStartX;
    const scrollDelta = (dx / trackWidth) * maxScroll;
    scrollContainer.scrollLeft = dragStartScroll + scrollDelta;
    const pct = (scrollContainer.scrollLeft / maxScroll) * 100;
    thumb.style.left = pct + '%';
  });

  document.addEventListener('mouseup', () => {
    if (!isDragging) return;
    isDragging = false;
    thumb.style.transition = '';
    document.body.style.userSelect = '';
  });

  thumb.addEventListener('touchstart', e => {
    isDragging = true;
    dragStartX = e.touches[0].clientX;
    dragStartScroll = scrollContainer.scrollLeft;
    thumb.style.transition = 'none';
  }, { passive: true });

  document.addEventListener('touchmove', e => {
    if (!isDragging) return;
    const trackWidth = track.getBoundingClientRect().width;
    const maxScroll = scrollContainer.scrollWidth - scrollContainer.clientWidth;
    const dx = e.touches[0].clientX - dragStartX;
    const scrollDelta = (dx / trackWidth) * maxScroll;
    scrollContainer.scrollLeft = dragStartScroll + scrollDelta;
    const pct = (scrollContainer.scrollLeft / maxScroll) * 100;
    thumb.style.left = pct + '%';
  }, { passive: true });

  document.addEventListener('touchend', () => {
    if (!isDragging) return;
    isDragging = false;
    thumb.style.transition = '';
  });

  track.addEventListener('click', e => {
    if (e.target === thumb) return;
    const rect = track.getBoundingClientRect();
    const clickPct = (e.clientX - rect.left) / rect.width;
    const maxScroll = scrollContainer.scrollWidth - scrollContainer.clientWidth;
    scrollContainer.scrollLeft = clickPct * maxScroll;
    updateThumb();
  });

  updateThumb();
  window.addEventListener('resize', updateThumb);
});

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
    navigator.clipboard.writeText('design.alexsmith@gmail.com');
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
   PALETTE TOGGLE (cyan / beige)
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
