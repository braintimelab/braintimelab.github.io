// With no dialog support the four fragment links reveal the same articles inline.
const methods = document.querySelector('.methods');
const dialog = document.createElement('dialog');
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

  function showFigure(expanded) {
    const body = current.querySelector('.guide-body');
    const figure = current.querySelector('.full-figure');
    if (expanded) {
      readingPosition = dialog.scrollTop;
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
    dialog.setAttribute('aria-labelledby', current.querySelector('h3').id);
    dialog.append(current);
    // A previously hidden lazy image can otherwise wait for a scroll in WebKit.
    current.querySelectorAll('.figure-open img, .worked-example img').forEach(image => { image.loading = 'eager'; });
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
