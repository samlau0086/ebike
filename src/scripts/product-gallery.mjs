export function initProductGallery(root) {
  const data = JSON.parse(root.querySelector('[data-product-gallery]').textContent);
  const image = root.querySelector('[data-main-image]');
  const thumbnails = root.querySelector('[data-thumbnails]');
  const previous = root.querySelector('[data-gallery-prev]');
  const next = root.querySelector('[data-gallery-next]');
  let gallery = data.gallery;
  let index = 0;
  function show(value) {
    if (!image || !gallery.length) return;
    index = (value + gallery.length) % gallery.length;
    image.src = gallery[index].src;
    image.alt = gallery[index].alt;
    thumbnails.querySelectorAll('button').forEach((button, i) => button.setAttribute('aria-pressed', String(i === index)));
  }
  function renderThumbnails() {
    thumbnails.replaceChildren();
    gallery.forEach((item, i) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.imageIndex = String(i);
      button.setAttribute('aria-label', `View image ${i + 1}`);
      const thumbnail = document.createElement('img');
      thumbnail.src = item.src; thumbnail.alt = item.alt;
      thumbnail.width = 96; thumbnail.height = 72; thumbnail.loading = 'lazy';
      button.append(thumbnail); thumbnails.append(button);
    });
    previous.hidden = next.hidden = gallery.length < 2;
    show(0);
  }
  thumbnails.addEventListener('click', event => {
    const button = event.target.closest('[data-image-index]');
    if (button) show(Number(button.dataset.imageIndex));
  });
  previous.addEventListener('click', () => show(index - 1));
  next.addEventListener('click', () => show(index + 1));
  root.querySelector('.product-gallery').addEventListener('keydown', event => {
    if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
    event.preventDefault(); show(index + (event.key === 'ArrowRight' ? 1 : -1));
  });
  root.querySelectorAll('[data-color-index]').forEach(button => button.addEventListener('click', () => {
    const selected = data.colors[Number(button.dataset.colorIndex)];
    root.querySelectorAll('[data-color-index]').forEach(item => item.setAttribute('aria-pressed', String(item === button)));
    root.querySelector('[data-selected-color]').textContent = selected.name;
    const title = root.querySelector('[data-specification-title]');
    if (title) title.textContent = selected.specificationTitle || 'Available specifications';
    gallery = selected.images.length ? selected.images : data.gallery;
    renderThumbnails();
  }));
}
