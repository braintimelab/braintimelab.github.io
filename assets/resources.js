const methods = document.querySelector('.methods');
const dialog = document.createElement('dialog');

// Keep native fragment links, including the language switcher's deep links.
// A guide inside the dialog still belongs to its parent section.
const sectionLinks = [...document.querySelectorAll('.library .section-nav a')];
const sections = sectionLinks.map(link => document.getElementById(link.hash.slice(1)));
function markSection(section) {
  const selected = sectionLinks[sections.indexOf(section)] || sectionLinks[0];
  if (selected.hasAttribute('aria-current')) return;
  for (const link of sectionLinks) {
    if (link === selected) link.setAttribute('aria-current', 'location');
    else link.removeAttribute('aria-current');
  }
}
function linkedSection() {
  return document.getElementById(location.hash.slice(1))?.closest('.resource-section');
}
function followSection() {
  if (dialog.open) return;
  const root = document.documentElement;
  const top = parseFloat(getComputedStyle(root).scrollPaddingTop) + 1;
  // Near the footer multiple short sections can share the last scroll position.
  const linked = linkedSection();
  const atEnd = scrollY + root.clientHeight >= root.scrollHeight - 1;
  const section = atEnd && scrollY > 0
    ? (linked && linked.getBoundingClientRect().top >= top - 2 ? linked : sections.at(-1))
    : sections.findLast(item => item.getBoundingClientRect().top <= top);
  // Returning to the index (including browser history restoring scrollY=0)
  // should show the last chosen link until a section comes into view.
  markSection(section || linked);
}
window.addEventListener('hashchange', () => markSection(linkedSection()));
window.addEventListener('scroll', followSection, {passive:true});
window.addEventListener('resize', followSection);
markSection(linkedSection());

// With no dialog support the four fragment links reveal the same articles inline.
if (methods && dialog.showModal) {
  const links = [...methods.querySelectorAll('.guide-list a')];
  const guides = links.map(link => document.getElementById(link.hash.slice(1)));
  dialog.className = 'guide-view';
  methods.append(dialog);
  methods.classList.add('has-dialog');
  let current;
  let readingPosition = 0;

  const ordinaryClick = event => !event.defaultPrevented && event.button === 0 &&
    !event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey;

  // Each outline already defines a region in the source image. Use those same
  // proportions for the enlarged view, including when the phone rotates.
  function zoomPanel(figure, number) {
    const art = figure.querySelector('.plate-art');
    const link = art.querySelector('a');
    const img = link.querySelector('img');
    const frames = art.querySelectorAll('.marks span');
    // Restore the uncropped image before measuring the relative rectangles.
    link.removeAttribute('style');
    img.removeAttribute('style');
    art.classList.remove('magnified');
    if (number && img.naturalWidth) {
      const box = img.getBoundingClientRect();
      const rect = frames[number-1].getBoundingClientRect();
      const w = rect.width / box.width, h = rect.height / box.height;
      const x = (rect.left-box.left) / box.width, y = (rect.top-box.top) / box.height;
      art.classList.add('magnified');
      link.style.aspectRatio = (img.naturalWidth*w) + ' / ' + (img.naturalHeight*h);
      link.style.maxWidth = Math.min(img.naturalWidth*w, Math.min(470, innerHeight*0.44)*rect.width/rect.height) + 'px';
      img.style.width = (100/w) + '%';
      img.style.transform = 'translate(' + (-x*100) + '%, ' + (-y*100) + '%)';
    } else number = 0;
    figure.querySelectorAll('.panel-zoom button').forEach((btn,i) =>
      btn.setAttribute('aria-pressed', String(i === number)));
    figure.querySelectorAll('.figure-notes li').forEach((note,i) =>
      note.classList.toggle('selected', i === number-1));
  }

  for (const guide of guides) {
    const figure = guide.querySelector('.full-figure');
    const controls = figure.querySelector('.panel-zoom');
    const reset = controls.querySelector('button');
    const image = figure.querySelector('img');
    reset.addEventListener('click', () => zoomPanel(figure, 0));
    figure.querySelectorAll('.figure-notes li').forEach((note, i) => {
      note.dataset.number = String(i+1);
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = i+1;
      button.setAttribute('aria-label', (i+1)+' · '+note.querySelector('strong').textContent);
      button.setAttribute('aria-pressed','false');
      button.addEventListener('click', () => zoomPanel(figure, i+1));
      controls.append(button);
    });
    image.addEventListener('load', () => {controls.hidden = false;});
    image.addEventListener('error', () => {controls.hidden = true;});
  }

  function showFigure(expanded) {
    const body = current.querySelector('.guide-body');
    const figure = current.querySelector('.full-figure');
    if (expanded) {
      readingPosition = dialog.scrollTop;
      figure.classList.remove('plain');
      figure.querySelector('.annotation-toggle').setAttribute('aria-pressed', 'true');
      zoomPanel(figure, 0);
      const image = figure.querySelector('img');
      if (!image.hasAttribute('src')) image.src = image.parentElement.href;
    }
    body.hidden = expanded;
    figure.hidden = !expanded;
    current.querySelector(expanded ? '.guide-back' : '.figure-open').focus({preventScroll:true});
    dialog.scrollTop = expanded ? 0 : readingPosition;
  }

  function syncGuide() {
    const index = links.findIndex(link => link.hash === location.hash);
    const next = guides[index];
    if (current === next) return;
    if (current) {
      const trigger = links[guides.indexOf(current)];
      dialog.close();
      // Fragment navigation can move focus again after the native close.
      if (!next) requestAnimationFrame(() => {
        if (!dialog.open && document.activeElement === document.body) trigger.focus({preventScroll:true});
      });
      current.querySelector('.guide-body').hidden = false;
      current.querySelector('.full-figure').hidden = true;
      methods.append(current);
    }
    current = next;
    if (!current) return;
    markSection(methods);
    dialog.setAttribute('aria-labelledby', current.querySelector('h3').id);
    dialog.append(current);
    // A previously hidden lazy image can otherwise wait for a scroll in WebKit.
    current.querySelectorAll('.setup img, .figure-open img, .worked-example img').forEach(image => { image.loading = 'eager'; });
    dialog.showModal();
    dialog.scrollTop = 0;
  }

  function dismiss() {
    // Only go back if opening a guide created this history entry.
    if (history.state?.resourceGuide === current.id) {
      history.back();
    } else {
      const link = links[guides.indexOf(current)];
      history.replaceState(history.state, '', '#culture');
      syncGuide();
      link.focus({preventScroll:true});
      methods.scrollIntoView({block:'start', behavior:'instant'});
    }
  }

  links.forEach((link, index) => {
    link.setAttribute('aria-haspopup', 'dialog');
    link.addEventListener('click', event => {
      if (!ordinaryClick(event)) return;
      event.preventDefault();
      history.pushState({resourceGuide:guides[index].id}, '', link.hash);
      syncGuide();
    });
  });
  dialog.addEventListener('click', event => {
    if (!current || !ordinaryClick(event)) return;
    const toggle = event.target.closest('.annotation-toggle');
    if (toggle) {
      const plain = current.querySelector('.full-figure').classList.toggle('plain');
      zoomPanel(current.querySelector('.full-figure'), 0);
      toggle.setAttribute('aria-pressed', String(!plain));
    } else if (event.target.closest('.figure-open')) {
      event.preventDefault();
      showFigure(true);
    } else if (event.target.closest('.guide-back')) {
      showFigure(false);
    } else if (event.target.closest('.guide-close')) {
      dismiss();
    } else if (event.target === dialog) {
      const box = dialog.getBoundingClientRect();
      if (event.clientX < box.left || event.clientX > box.right ||
          event.clientY < box.top || event.clientY > box.bottom) dismiss();
    }
  });
  dialog.addEventListener('cancel', event => {
    event.preventDefault();
    if (!current.querySelector('.full-figure').hidden) showFigure(false);
    else dismiss();
  });
  // The original image link remains usable if an image request was interrupted.
  for (const guide of guides) {
    const image = guide.querySelector('.full-figure img');
    image.addEventListener('error', () => image.removeAttribute('src'));
  }
  window.addEventListener('popstate', syncGuide);
  window.addEventListener('hashchange', syncGuide);
  syncGuide();
}
