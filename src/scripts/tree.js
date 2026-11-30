// Puts today's tree at the end of the list page. ?day=1..25 previews another day.
const holder = document.querySelector('.tree'), caption = holder.querySelector('figcaption');
let canvas = holder.querySelector('canvas'), screen, asked = 0;

// Today's tree in December, the finished one through January, the little fir the rest of the year.
const now = new Date(), month = now.getMonth();
const wanted = new URLSearchParams(location.search).get('day');
const day = Math.min(25, Math.max(1, (wanted || (month === 11 ? now.getDate() : month === 0 ? 25 : 1)) | 0));

// How many pixels wide the picture needs to be to stay crisp, pinch zoom included.
const needed = () => Math.ceil(holder.clientWidth * devicePixelRatio * Math.max(1, window.visualViewport?.scale || 1));

function draw() {
  const worker = new Worker(new URL('./tree.worker.js', import.meta.url), { type: 'module' });
  worker.onmessage = async ({ data }) => {
    worker.terminate();
    const label = `A Christmas tree on December ${data.day}: ${data.caption}`;
    if (data.bitmap) {
      canvas.width = data.bitmap.width;
      canvas.height = data.bitmap.height;
      (screen ||= canvas.getContext('bitmaprenderer')).transferFromImageBitmap(data.bitmap);
      canvas.setAttribute('aria-label', label);
    } else {
      const picture = new Image(data.width, data.height);
      picture.alt = label;
      picture.src = URL.createObjectURL(new Blob([data.svg], { type: 'image/svg+xml' }));
      await picture.decode().catch(() => {});
      canvas.replaceWith(picture);
      canvas = picture;
    }
    caption.textContent = `December ${data.day} \u00b7 ${data.caption}`;
    holder.classList.add('ready');
  };
  asked = needed();
  worker.postMessage({ day, pixels: asked });
}

// Paint it afresh, sharper, if the reader zooms in or widens the window.
let waiting;
function sharpen() {
  clearTimeout(waiting);
  waiting = setTimeout(() => { if (asked && screen && needed() > asked * 1.2) draw(); }, 500);
}
addEventListener('resize', sharpen);
window.visualViewport?.addEventListener('resize', sharpen);

// Only drawn once the reader is on the way down to it.
new IntersectionObserver((entries, watch) => {
  if (!entries.some(entry => entry.isIntersecting)) return;
  watch.disconnect();
  draw();
}, { rootMargin: '120% 0px' }).observe(holder);
