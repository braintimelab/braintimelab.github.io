function initializeResearchSlides(root) {
  const track = root.querySelector('[data-slide-track]');
  const toggle = root.querySelector('[data-slide-toggle]');
  const status = root.querySelector('[data-slide-status]');
  if (!track || !toggle || !status) return;

  const slides = [...track.children].filter(slide => slide.hasAttribute('data-slide'));
  if (slides.length < 2) return;

  const playIcon = toggle.querySelector('[data-slide-play-icon]');
  const pauseIcon = toggle.querySelector('[data-slide-pause-icon]');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const scrollBehavior = () => reducedMotion.matches ? 'instant' : 'smooth';
  const nativeControls = 'input, select, textarea, video, audio, [contenteditable], [role="slider"]';
  const rotationDelay = 12000;
  let activeIndex = -1;
  let playing = false;
  let inView = false;
  let hovering = false;
  let announceScroll = false;
  let scrollTimer;
  let rotationTimer;
  let mouseDrag;
  let suppressClick = false;

  if (!track.hasAttribute('tabindex')) track.tabIndex = 0;

  function activateSlide(index, announce) {
    if (index === activeIndex) return;
    const oldSlide = slides[activeIndex];
    const currentSlide = slides[index];
    currentSlide.inert = false;
    if (oldSlide?.contains(document.activeElement)) track.focus({preventScroll: true});
    for (const video of oldSlide?.querySelectorAll('video') ?? []) video.pause();
    for (const slide of slides) slide.inert = slide !== currentSlide;

    activeIndex = index;
    if (announce) {
      status.textContent = `Slide ${index + 1} of ${slides.length}: ${currentSlide.getAttribute('aria-label')}`;
    }
  }

  function goToSlide(index, {behavior = scrollBehavior(), announce = true} = {}) {
    if (index < 0 || index >= slides.length) return;
    clearTimeout(scrollTimer);
    announceScroll = announce;
    activateSlide(index, announce);
    track.scrollTo({left: slides[index].offsetLeft, behavior});
  }

  function indexForId(id) {
    return slides.findIndex(slide => slide.id === id);
  }

  function nearestSlideIndex() {
    let closest = activeIndex;
    let distance = Math.abs(slides[closest].offsetLeft - track.scrollLeft);
    slides.forEach((slide, index) => {
      const offset = Math.abs(slide.offsetLeft - track.scrollLeft);
      if (offset >= distance) return;
      closest = index;
      distance = offset;
    });
    return closest;
  }

  function scheduleRotation() {
    clearTimeout(rotationTimer);
    if (!playing || !inView || hovering || document.hidden) return;
    rotationTimer = setTimeout(() => {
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
    toggle.setAttribute('aria-label', enabled ? 'Pause slideshow' : 'Play slideshow');
    playIcon?.toggleAttribute('hidden', enabled);
    pauseIcon?.toggleAttribute('hidden', !enabled);
    scheduleRotation();
  }

  function pauseForInteraction() {
    announceScroll = true;
    if (playing) setPlaying(false);
  }

  track.addEventListener('scroll', () => {
    clearTimeout(scrollTimer);
    if (mouseDrag?.active) return;
    scrollTimer = setTimeout(() => activateSlide(nearestSlideIndex(), announceScroll), 140);
  }, {passive: true});
  track.addEventListener('wheel', event => {
    if (!event.ctrlKey && (Math.abs(event.deltaX) > Math.abs(event.deltaY) || event.shiftKey)) {
      pauseForInteraction();
    }
  }, {passive: true});
  track.addEventListener('play', pauseForInteraction, true);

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
    if (event.pointerType !== 'mouse' && !toggle.contains(event.target)) pauseForInteraction();
  }, {passive: true});
  root.addEventListener('focusin', event => {
    if (event.target.matches(':focus-visible')) pauseForInteraction();
  });

  toggle.addEventListener('click', () => {
    if (!playing) hovering = false;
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
    goToSlide(targets[event.key]);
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
      index = Math.max(0, Math.min(slides.length - 1, index + Math.sign(distance)));
    }
    suppressClick = event.type === 'pointerup';
    track.removeAttribute('data-dragging');
    if (track.hasPointerCapture(drag.pointerId)) track.releasePointerCapture(drag.pointerId);
    goToSlide(index);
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

  const initialIndex = indexForId(location.hash.slice(1));
  goToSlide(Math.max(0, initialIndex), {behavior: 'instant', announce: false});
  setPlaying(!reducedMotion.matches && initialIndex <= 0);
  root.setAttribute('data-slides-ready', '');
  toggle.hidden = false;
}

const researchSlides = document.querySelector('[data-research-slides]');
if (researchSlides) initializeResearchSlides(researchSlides);
