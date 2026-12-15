(() => {
  const root = document.getElementById('ed-print'),
    get = (q) => root.querySelector(q);
  const print = get('.art .print'),
    img = get('.art img'),
    canvas = get('.art canvas'),
    lens = get('.lens');
  const ctx = canvas.getContext('2d'),
    size = canvas.width;
  const original = document.createElement('canvas'),
    press = document.createElement('canvas');
  let developed = false,
    ready = false;
  const renderPhoto = (x, y) => {
    if (!ready) return;
    ctx.clearRect(0, 0, size, size);
    ctx.drawImage(developed ? original : press, 0, 0);
    lens.style.display = 'none';
    if (!developed && x != null) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(x * size, y * size, size * 0.175, 0, Math.PI * 2);
      ctx.clip();
      ctx.drawImage(original, 0, 0);
      ctx.restore();
      lens.style.cssText = 'display:block;left:' + x * 100 + '%;top:' + y * 100 + '%';
    }
  };
  function ink() {
    if (!img.naturalWidth) return;
    original.width = original.height = press.width = press.height = size;
    const source = original.getContext('2d', { willReadFrequently: true }),
      out = press.getContext('2d');
    const k = size / 420;
    source.drawImage(img, 298, 329, 420, 420, 0, 0, size, size);
    const outline = new Path2D(
      'M332 754 L336 708 Q332 669 340 658 L355 634 Q360 625 376 616 Q372 591 380 581 L389 567 Q436 567 467 556 L469 534 L463 537 L456 513 Q442 510 436 479 L430 464 L429 441 L435 420 Q447 390 473 396 Q495 355 537 387 Q575 387 576 433 L583 452 L579 462 L583 471 L580 480 Q586 499 576 521 L561 547 L553 567 L570 581 Q584 576 594 592 Q635 594 654 631 L653 653 Q666 701 672 751 Z',
    );
    out.save();
    out.scale(k, k);
    out.translate(-298, -329);
    out.clip(outline);
    out.resetTransform();
    const data = source.getImageData(0, 0, size, size),
      pixels = data.data;
    let seed = 95731;
    function noise() {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647 - 0.5;
    }
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        const i = 4 * (x + size * y);
        const l = pixels[i] * 0.33 + pixels[i + 1] * 0.55 + pixels[i + 2] * 0.12;
        let value;
        const screen = (Math.sin((x + y) * 0.55) + Math.sin((x - y) * 0.55)) * 22;
        value = 15 + Math.max(0, Math.min(230, (l - 38) * 1.38 + screen + noise() * 52));
        value += noise() * 23;
        pixels[i] = value;
        pixels[i + 1] = value;
        pixels[i + 2] = value * 0.97;
      }
    source.putImageData(data, 0, 0);
    out.drawImage(original, 0, 0);
    out.restore();
    source.drawImage(img, 298, 329, 420, 420, 0, 0, size, size);
    ready = true;
    renderPhoto();
    canvas.classList.add('ready');
  }
  if (img.complete) ink();
  else img.addEventListener('load', ink, { once: true });
  print.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    const rect = print.getBoundingClientRect();
    renderPhoto((e.clientX - rect.left) / rect.width, (e.clientY - rect.top) / rect.height);
  });
  print.addEventListener('pointerleave', () => renderPhoto());
  print.onclick = () => {
    developed = !developed;
    print.setAttribute('aria-pressed', String(developed));
    print.setAttribute(
      'aria-label',
      developed ? 'Show the portrait print' : 'Reveal the original portrait',
    );
    renderPhoto();
  };
  const heading = get('h1'),
    copy = get('.copy p'),
    about = copy.textContent;
  function showProfile() {
    const profile = location.hash === '#edmund';
    get('.spread').classList.toggle('inside', !profile);
    get('.back').hidden = profile;
    get('.start').hidden = !profile;
    heading.firstChild.textContent = profile ? 'Edmund' : 'Off';
    get('.second').textContent = profile ? 'Hong' : 'screen';
    copy.textContent = profile
      ? 'I build apps, take photos and get a little too curious about lap times.'
      : about;
    get('.counter').textContent = profile ? 'EH — 01' : 'EH — 06';
    if (profile) window.scrollTo(0, 0);
  }
  showProfile();
  window.addEventListener('hashchange', showProfile);
})();
