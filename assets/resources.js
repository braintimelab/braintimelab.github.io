// Keep the full-resolution image out of the initial download.
// With JS off, the paired images link directly to the published figure.
const link = document.querySelector('.scn-open');
const view = document.querySelector('.scn-view');
if (link && view?.showModal) {
  const image = view.querySelector('img');
  const panel = image.parentElement;
  const ready = () => panel.removeAttribute('aria-busy');
  image.addEventListener('load', ready);
  image.addEventListener('error', () => {
    ready();
    image.removeAttribute('src');
  });
  link.setAttribute('aria-haspopup', 'dialog');
  link.addEventListener('click', event => {
    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (!image.hasAttribute('src')) {
      panel.setAttribute('aria-busy', 'true');
      image.src = link.href;
    }
    view.showModal();
  });
  view.querySelector('button').addEventListener('click', () => view.close());
  view.addEventListener('click', event => {
    if (event.target !== view) return;
    const box = view.getBoundingClientRect();
    if (event.clientX < box.left || event.clientX > box.right ||
        event.clientY < box.top || event.clientY > box.bottom) view.close();
  });
}
