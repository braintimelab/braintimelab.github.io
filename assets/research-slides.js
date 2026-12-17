function preserveResearchLanguageView(root, slides) {
  const picker = document.querySelector('.language-picker');
  const frame = root.closest('.hero-art');
  if (!picker || !frame) return -1;

  const transfer = new URLSearchParams(location.hash.slice(1));
  const requestedIndex = slides.findIndex(slide => slide.id === transfer.get('research-slide'));
  if (requestedIndex >= 0) {
    const transferHash = location.hash;
    const normalizeHash = () => requestAnimationFrame(() => {
      if (location.hash !== transferHash) return;
      const active = slides.find(slide => !slide.inert);
      const clean = new URL(location.href);
      clean.hash = active && active.id !== 'mouse-sketch' ? active.id : '';
      history.replaceState(history.state, '', clean);
    });
    // Keep a non-target fragment through initial load so the browser won't jump to the slide.
    if (document.readyState === 'complete') normalizeHash();
    else window.addEventListener('load', normalizeHash, {once: true});

    const scroll = Number(transfer.get('scroll'));
    const offset = transfer.has('frame-top') ? Number(transfer.get('frame-top')) : NaN;
    if (Number.isFinite(scroll) && scroll > 0) {
      const frameTop = frame.getBoundingClientRect().top + window.scrollY;
      window.scrollTo({top: Number.isFinite(offset) ? Math.max(0, frameTop - offset) : scroll, behavior: 'instant'});
    }
  }

  picker.addEventListener('click', event => {
    const link = event.target.closest('a[hreflang]');
    if (!link || event.defaultPrevented || event.button !== 0 || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (link.hasAttribute('aria-current')) {
      event.preventDefault();
      return;
    }

    const fragment = location.hash.slice(1);
    if (fragment && !fragment.startsWith('research-slide=') && !root.contains(document.getElementById(fragment))) return;

    const active = slides.find(slide => !slide.inert);
    if (!active) return;
    const target = new URL(link.href);
    const scroll = Math.round(window.scrollY);
    const state = new URLSearchParams({'research-slide': active.id, scroll: String(scroll)});
    const bounds = frame.getBoundingClientRect();
    if (scroll > 0 && bounds.bottom > 0 && bounds.top < window.innerHeight) {
      state.set('frame-top', String(Math.round(bounds.top)));
    }
    target.hash = state.toString();
    event.preventDefault();
    window.location.assign(target.href);
  });

  return requestedIndex;
}

function initializeResearchSlides(root) {
  const track = root.querySelector('[data-slide-track]');
  const toggle = root.querySelector('[data-slide-toggle]');
  const status = root.querySelector('[data-slide-status]');
  if (!track || !toggle || !status) return;

  const slides = [...track.children].filter(slide => slide.hasAttribute('data-slide'));
  if (slides.length < 2) return;

  function makeWrapSlide(slide) {
    const copy = slide.cloneNode(true);
    copy.removeAttribute('id');
    copy.removeAttribute('data-slide');
    copy.setAttribute('aria-hidden', 'true');
    copy.inert = true;
    for (const element of copy.querySelectorAll('[id]')) element.removeAttribute('id');
    for (const link of copy.querySelectorAll('[data-slide-link]')) link.removeAttribute('data-slide-link');
    return copy;
  }

  const leadingWrap = makeWrapSlide(slides.at(-1));
  const trailingWrap = makeWrapSlide(slides[0]);
  const snapSlides = [leadingWrap, ...slides, trailingWrap];
  track.prepend(leadingWrap);
  track.append(trailingWrap);

  const playIcon = toggle.querySelector('[data-slide-play-icon]');
  const pauseIcon = toggle.querySelector('[data-slide-pause-icon]');
  const noteDisclosure = root.parentElement?.querySelector('[data-slide-notes]');
  const noteSummary = noteDisclosure?.querySelector('summary');
  const slideNotes = noteDisclosure?.querySelectorAll('[data-slide-note]') ?? [];
  const {
    playLabel = 'Play slideshow',
    pauseLabel = 'Pause slideshow',
    slideAnnouncement = 'Slide {current} of {total}: {label}',
  } = root.dataset;
  const {
    sketchNoteLabel = 'A note on the sketch',
    figureNoteLabel = 'Figure explanation',
  } = noteDisclosure?.dataset ?? {};
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const scrollBehavior = () => reducedMotion.matches ? 'instant' : 'smooth';
  const nativeControls = 'input, select, textarea, video, audio, [contenteditable], [role="slider"]';
  const rotationDelay = 12000;
  let activeIndex = -1;
  let playing = false;
  let inView = false;
  let hovering = false;
  let announceScroll = false;
  let scriptedScroll = false;
  let scrollTimer;
  let rotationTimer;
  let mouseDrag;
  let suppressClick = false;

  if (!track.hasAttribute('tabindex')) track.tabIndex = 0;

  function hydrateSlide(slide) {
    for (const template of slide.querySelectorAll('template[data-slide-media]')) {
      template.parentElement.replaceChildren(template.content);
    }
  }

  function activateSlide(index, announce) {
    if (index === activeIndex) return;
    const oldSlide = slides[activeIndex];
    const currentSlide = slides[index];
    hydrateSlide(currentSlide);
    currentSlide.inert = false;
    if (oldSlide?.contains(document.activeElement)) track.focus({preventScroll: true});
    for (const slide of slides) slide.inert = slide !== currentSlide;

    activeIndex = index;
    for (const note of slideNotes) {
      const hidden = note.dataset.slideNote !== currentSlide.id;
      if (hidden && note.contains(document.activeElement)) noteSummary?.focus({preventScroll: true});
      note.hidden = hidden;
    }
    const isSketch = currentSlide.id === 'mouse-sketch';
    noteSummary?.setAttribute('aria-label', isSketch ? sketchNoteLabel : figureNoteLabel);
    if (announce) {
      const values = {
        current: index + 1,
        total: slides.length,
        label: currentSlide.getAttribute('aria-label') ?? '',
      };
      status.textContent = slideAnnouncement.replace(/\{(current|total|label)\}/g, (_, token) => values[token]);
    }
  }

  function scrollToSlide(slide, behavior) {
    scriptedScroll = true;
    track.scrollTo({left: slide.offsetLeft, behavior});
    scheduleScrollSync();
  }

  function goToSlide(index, {behavior = scrollBehavior(), announce = true} = {}) {
    if (index < 0 || index >= slides.length) return;
    announceScroll = announce;
    activateSlide(index, announce);
    scrollToSlide(slides[index], behavior);
  }

  function indexForId(id) {
    return slides.findIndex(slide => slide.id === id);
  }

  function nearestSlideIndex() {
    let closest = activeIndex + 1;
    let distance = Math.abs(snapSlides[closest].offsetLeft - track.scrollLeft);
    snapSlides.forEach((slide, index) => {
      const offset = Math.abs(slide.offsetLeft - track.scrollLeft);
      if (offset >= distance) return;
      closest = index;
      distance = offset;
    });
    return closest - 1;
  }

  function isWrapIndex(index) {
    return index === -1 || index === slides.length;
  }

  function realIndexForWrap(index) {
    return index === -1 ? slides.length - 1 : 0;
  }

  function syncWithScroll() {
    scriptedScroll = false;
    const index = nearestSlideIndex();
    if (isWrapIndex(index)) {
      goToSlide(realIndexForWrap(index), {behavior: 'instant', announce: announceScroll});
    } else {
      activateSlide(index, announceScroll);
    }
  }

  function scheduleScrollSync() {
    clearTimeout(scrollTimer);
    if (!scriptedScroll) {
      const distance = track.scrollLeft - slides[activeIndex].offsetLeft;
      if (distance && Math.abs(distance) >= track.clientWidth * 0.2) {
        hydrateSlide(snapSlides[activeIndex + 1 + Math.sign(distance)]);
      }
    }
    if (!mouseDrag?.active) scrollTimer = setTimeout(syncWithScroll, 140);
  }

  function goToManualSlide(index) {
    if (!isWrapIndex(index)) {
      goToSlide(index);
    } else if (reducedMotion.matches) {
      goToSlide(realIndexForWrap(index), {behavior: 'instant'});
    } else {
      const wrapSlide = snapSlides[index + 1];
      announceScroll = true;
      hydrateSlide(wrapSlide);
      scrollToSlide(wrapSlide, 'smooth');
    }
  }

  function scheduleRotation() {
    clearTimeout(rotationTimer);
    if (!playing || !inView || hovering || document.hidden || noteDisclosure?.open) return;
    rotationTimer = setTimeout(() => {
      if (noteDisclosure?.open) return;
      if (activeIndex === slides.length - 1) {
        goToSlide(0, {behavior: 'instant', announce: false});
      } else {
        goToSlide(activeIndex + 1, {announce: false});
      }
      scheduleRotation();
    }, rotationDelay);
  }

  function setPlaying(enabled) {
    playing = enabled;
    root.toggleAttribute('data-slides-playing', enabled);
    toggle.setAttribute('aria-label', enabled ? pauseLabel : playLabel);
    playIcon?.toggleAttribute('hidden', enabled);
    pauseIcon?.toggleAttribute('hidden', !enabled);
    scheduleRotation();
  }

  function pauseForInteraction() {
    announceScroll = true;
    if (playing) setPlaying(false);
  }

  track.addEventListener('scroll', scheduleScrollSync, {passive: true});
  track.addEventListener('wheel', event => {
    if (!event.ctrlKey && (Math.abs(event.deltaX) > Math.abs(event.deltaY) || event.shiftKey)) {
      scriptedScroll = false;
      pauseForInteraction();
    }
  }, {passive: true});

  root.addEventListener('pointerenter', event => {
    if (event.pointerType !== 'mouse') return;
    hovering = true;
    scheduleRotation();
  });
  root.addEventListener('pointerleave', event => {
    if (event.pointerType !== 'mouse' || !hovering) return;
    hovering = false;
    scheduleRotation();
  });
  root.addEventListener('pointerdown', event => {
    if (event.pointerType === 'mouse' || toggle.contains(event.target)) return;
    scriptedScroll = false;
    pauseForInteraction();
  }, {passive: true});
  root.addEventListener('focusin', event => {
    if (event.target.matches(':focus-visible')) pauseForInteraction();
  });
  noteDisclosure?.addEventListener('toggle', () => {
    if (noteDisclosure.open) pauseForInteraction();
  });

  toggle.addEventListener('click', () => {
    if (!playing) {
      hovering = false;
      if (noteDisclosure) noteDisclosure.open = false;
    }
    setPlaying(!playing);
  });
  document.addEventListener('visibilitychange', scheduleRotation);
  reducedMotion.addEventListener('change', () => {
    if (reducedMotion.matches) setPlaying(false);
  });

  root.addEventListener('keydown', event => {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (event.target.closest(nativeControls)) return;
    const targets = {
      ArrowLeft: activeIndex - 1,
      ArrowRight: activeIndex + 1,
      Home: 0,
      End: slides.length - 1,
    };
    if (!Object.hasOwn(targets, event.key)) return;
    event.preventDefault();
    pauseForInteraction();
    goToManualSlide(targets[event.key]);
  });

  for (const link of document.querySelectorAll('[data-slide-link]')) {
    const index = indexForId(link.hash.slice(1));
    if (index < 0) continue;
    link.addEventListener('click', event => {
      if (event.defaultPrevented || event.button !== 0 || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      event.preventDefault();
      pauseForInteraction();
      if (location.hash !== link.hash) history.pushState(null, '', link.hash);
      goToSlide(index);
      track.focus({preventScroll: true});
    });
  }

  window.addEventListener('hashchange', () => {
    const slideId = location.hash.slice(1);
    const index = slideId ? indexForId(slideId) : 0;
    if (index < 0) return;
    pauseForInteraction();
    goToSlide(index, {behavior: 'instant'});
  });

  track.addEventListener('pointerdown', event => {
    suppressClick = false;
    if (!event.isPrimary || event.pointerType !== 'mouse' || event.button !== 0) return;
    if (event.target.closest(`${nativeControls}, button`)) return;
    mouseDrag = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      startLeft: track.scrollLeft,
      index: activeIndex,
      active: false,
    };
  });
  track.addEventListener('dragstart', event => {
    if (mouseDrag) event.preventDefault();
  });
  track.addEventListener('click', event => {
    if (!suppressClick || !event.detail) return;
    suppressClick = false;
    event.preventDefault();
    event.stopImmediatePropagation();
  }, true);
  track.addEventListener('click', event => {
    if (event.button !== 0 || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const figure = event.target.closest('.research-plate-image');
    if (!figure || !slides[activeIndex].contains(figure)) return;
    pauseForInteraction();
    goToManualSlide(activeIndex + 1);
  });

  window.addEventListener('pointermove', event => {
    if (mouseDrag?.pointerId !== event.pointerId) return;
    if (!(event.buttons & 1)) {
      finishMouseDrag(event);
      return;
    }
    const deltaX = event.clientX - mouseDrag.startX;
    if (!mouseDrag.active) {
      if (Math.abs(deltaX) < 8 || Math.abs(deltaX) <= Math.abs(event.clientY - mouseDrag.startY)) return;
      mouseDrag.active = true;
      scriptedScroll = false;
      pauseForInteraction();
      track.setAttribute('data-dragging', '');
      track.setPointerCapture(event.pointerId);
      const selection = window.getSelection();
      if (selection?.anchorNode && track.contains(selection.anchorNode)) selection.removeAllRanges();
    }
    event.preventDefault();
    track.scrollTo({left: mouseDrag.startLeft - deltaX, behavior: 'instant'});
  });

  function finishMouseDrag(event) {
    if (!mouseDrag || (event.type !== 'blur' && mouseDrag.pointerId !== event.pointerId)) return;
    const drag = mouseDrag;
    mouseDrag = null;
    if (!drag.active) return;
    const distance = track.scrollLeft - drag.startLeft;
    let index = nearestSlideIndex();
    if (index === drag.index && Math.abs(distance) >= Math.min(64, track.clientWidth * 0.18)) {
      index += Math.sign(distance);
    }
    suppressClick = event.type === 'pointerup';
    track.removeAttribute('data-dragging');
    if (track.hasPointerCapture(drag.pointerId)) track.releasePointerCapture(drag.pointerId);
    goToManualSlide(index);
  }

  window.addEventListener('pointerup', finishMouseDrag);
  window.addEventListener('pointercancel', finishMouseDrag);
  window.addEventListener('blur', finishMouseDrag);
  track.addEventListener('lostpointercapture', finishMouseDrag);

  let trackWidth = track.clientWidth;
  const resizeObserver = new ResizeObserver(() => {
    if (track.clientWidth === trackWidth) return;
    trackWidth = track.clientWidth;
    if (!mouseDrag?.active) goToSlide(activeIndex, {behavior: 'instant', announce: false});
  });
  resizeObserver.observe(track);

  const viewObserver = new IntersectionObserver(([entry]) => {
    inView = entry.intersectionRatio >= 0.5;
    scheduleRotation();
  }, {threshold: 0.5});
  viewObserver.observe(root);

  const languageIndex = preserveResearchLanguageView(root, slides);
  const initialIndex = languageIndex >= 0 ? languageIndex : indexForId(location.hash.slice(1));
  goToSlide(Math.max(0, initialIndex), {behavior: 'instant', announce: false});
  setPlaying(!reducedMotion.matches && initialIndex <= 0 && !noteDisclosure?.open);
  root.setAttribute('data-slides-ready', '');
  toggle.hidden = false;
}

// Native lazy loading can fetch both figures while the reader is still at the sketch.
function observeResearchFigures() {
  const pictures = document.querySelectorAll('template[data-deferred-picture]');

  function showPicture(template) {
    template.parentElement.replaceChildren(template.content);
  }

  if (!('IntersectionObserver' in window)) {
    pictures.forEach(showPicture);
    return;
  }

  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      observer.unobserve(entry.target);
      const template = entry.target.querySelector('template[data-deferred-picture]');
      if (template) showPicture(template);
    }
  }, {rootMargin: '80px 0px'});

  for (const picture of pictures) observer.observe(picture.parentElement);
  window.addEventListener('beforeprint', () => {
    observer.disconnect();
    document.querySelectorAll('template[data-deferred-picture]').forEach(showPicture);
  }, {once: true});
}

observeResearchFigures();
const researchSlides = document.querySelector('[data-research-slides]');
if (researchSlides) initializeResearchSlides(researchSlides);
