(() => {
  const $ = id => document.getElementById(id);
  const calm = matchMedia('(prefers-reduced-motion: reduce)');

  // The stop you are at, on the line.
  const stops = new Map([...document.querySelectorAll('.route a')].map(link => [link.hash.slice(1), link]));
  const inView = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      for (const [id, link] of stops) {
        if (id === entry.target.id) {
          link.setAttribute('aria-current', 'true');
          const route = link.closest('.route');
          route.scrollTo({left: link.parentNode.offsetLeft - route.offsetLeft - route.clientWidth / 2 + link.offsetWidth / 2, behavior: calm.matches ? 'auto' : 'smooth'});
        } else link.removeAttribute('aria-current');
      }
    }
  }, {rootMargin: '-45% 0px -54%'});
  for (const id of stops.keys()) inView.observe($(id));

  // Clips play while they are on screen, until someone pauses one. With reduced motion they wait to be asked.
  const clips = [...document.querySelectorAll('.film video, .wide video')];
  const play = new IntersectionObserver(entries => {
    for (const {target, isIntersecting} of entries) {
      if (!isIntersecting) target.pause();
      else if (!target.held) target.play().catch(() => {});
    }
  }, {threshold: .2});
  for (const clip of clips) {
    const button = clip.parentNode.querySelector('.pause');
    clip.held = calm.matches;
    const show = () => {
      button.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + (clip.paused ? 'M7 4l13 8-13 8z' : 'M6 4h4v16H6zM14 4h4v16h-4z') + '"/></svg>';
      button.setAttribute('aria-label', (clip.paused ? 'Play' : 'Pause') + ' ' + button.dataset.name);
    };
    clip.onplay = clip.onpause = show;
    button.hidden = false;
    button.onclick = () => { clip.held = !clip.paused; clip.held ? clip.pause() : clip.play().catch(() => {}); };
    show();
    play.observe(clip);
  }

  // The black hole, frame by frame as you scroll.
  const scrub = $('scrub');
  const canvas = scrub.querySelector('canvas');
  const beats = [...scrub.querySelectorAll('li')];
  const count = +scrub.dataset.frames;
  const folder = innerWidth > 820 ? 'media/hole/' : 'media/hole-small/';
  const frames = [];
  const draw = canvas.getContext('2d');
  let wanted = 0, drawn = -1, loading = false;
  const ready = image => image && image.complete && image.naturalWidth;
  function paint() {
    // Until a frame has come, the nearest one before it that has.
    let n = wanted;
    while (n > 0 && !ready(frames[n])) n--;
    if (!ready(frames[n]) || n === drawn) return;
    drawn = n;
    if (canvas.width !== frames[n].naturalWidth) { canvas.width = frames[n].naturalWidth; canvas.height = frames[n].naturalHeight; }
    draw.drawImage(frames[n], 0, 0);
  }
  async function load() {
    if (loading) return;
    loading = true;
    // Every eighth first, so the whole event can be scrolled through early, then the ones between.
    const order = [...Array(count).keys()].sort((a, b) => (a % 8 !== 0) - (b % 8 !== 0) || a - b);
    const next = async () => {
      for (let n; (n = order.shift()) !== undefined;) {
        const image = frames[n] = new Image();
        image.src = folder + String(n + 1).padStart(3, '0') + '.webp';
        await image.decode().catch(() => {});
        drawn = -1;
        paint();
      }
    };
    await Promise.all(Array.from({length: 6}, next));
  }
  function follow() {
    const box = scrub.getBoundingClientRect();
    const room = box.height - scrub.firstElementChild.clientHeight;
    const done = Math.min(1, Math.max(0, (parseFloat(getComputedStyle(scrub.firstElementChild).top) - box.top) / room));
    wanted = Math.round(done * (count - 1));
    scrub.style.setProperty('--done', done);
    let now = 0;
    beats.forEach((beat, n) => { if (wanted >= +beat.dataset.from) now = n; });
    beats.forEach((beat, n) => beat.classList.toggle('on', n === now));
    paint();
  }
  const near = new IntersectionObserver(entries => { if (entries.some(entry => entry.isIntersecting)) load(); }, {rootMargin: '150% 0px'});
  function motion() {
    const live = !calm.matches;
    scrub.classList.toggle('live', live);
    live ? near.observe(scrub) : near.disconnect();
    if (live) follow();
    else for (const clip of clips) { clip.held = true; clip.pause(); }
  }
  let asked = false;
  const later = () => {
    if (asked || calm.matches) return;
    asked = true;
    requestAnimationFrame(() => { asked = false; follow(); });
  };
  addEventListener('scroll', later, {passive: true});
  addEventListener('resize', later);
  calm.addEventListener('change', motion);
  motion();

  // Two years of one place.
  const years = $('years'), slide = years.querySelector('input');
  function cut(value) {
    slide.value = Math.max(0, Math.min(100, value));
    years.style.setProperty('--cut', slide.value + '%');
    years.querySelector('.left').hidden = slide.value < 14;
    years.querySelector('.right').hidden = slide.value > 86;
  }
  // Drag anywhere on the picture. The slider under it is for the keyboard.
  const surface = document.createElement('div');
  surface.className = 'drag';
  slide.after(surface);
  slide.oninput = () => cut(slide.value);
  const drag = event => {
    if (!surface.hasPointerCapture(event.pointerId)) return;
    const box = years.getBoundingClientRect();
    cut((event.clientX - box.left) * 100 / box.width);
  };
  surface.onpointerdown = event => {
    if (event.button !== 0) return;
    surface.setPointerCapture(event.pointerId);
    drag(event);
  };
  surface.onpointermove = drag;
  const places = $('places');
  places.hidden = false;
  places.onclick = event => {
    const button = event.target.closest('button');
    if (!button) return;
    for (const each of places.children) each.setAttribute('aria-pressed', each === button);
    for (const [name, year] of [['over', '2026'], ['back', '2126']]) {
      const image = years.querySelector('.' + name), id = 'media/' + button.dataset.place + '-' + year;
      image.srcset = id + '-1280.webp 1280w, ' + id + '-2560.webp 2560w';
      image.src = id + '-1280.webp';
      image.alt = button.dataset[name];
    }
  };

  // Any picture on its own, with the rest a key away.
  const viewer = $('viewer'), shown = viewer.querySelector('img'), words = viewer.querySelector('p');
  const photos = [...document.querySelectorAll('.photo')];
  let at = 0;
  function show(n) {
    at = (n + photos.length) % photos.length;
    const small = photos[at].querySelector('img');
    shown.src = photos[at].getAttribute('href');
    shown.alt = small.alt;
    words.textContent = photos[at].closest('figure, li').querySelector('figcaption')?.textContent.trim() || small.alt;
  }
  photos.forEach((photo, n) => photo.onclick = event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    show(n);
    viewer.showModal();
  });
  $('before').onclick = () => show(at - 1);
  $('after').onclick = () => show(at + 1);
  $('close').onclick = () => viewer.close();
  viewer.onclick = event => { if (event.target === shown) viewer.close(); };
  viewer.onkeydown = event => {
    if (event.key === 'ArrowLeft') show(at - 1);
    if (event.key === 'ArrowRight') show(at + 1);
  };
})();
