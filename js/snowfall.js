// Light snow falling over the illustrated Valley of Tinkatoo
(function () {
  const holder = document.getElementById('tinkatoo-art');
  if (!holder || document.documentElement.dataset.hero !== 'art') return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const canvas = document.createElement('canvas');
  holder.appendChild(canvas);
  const ctx = canvas.getContext('2d');
  let flakes = [];
  let width = 0;
  let height = 0;
  function resize() {
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    width = holder.clientWidth;
    height = holder.clientHeight;
    canvas.width = width * ratio;
    canvas.height = height * ratio;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    const count = Math.round((width * height) / 6000);
    flakes = Array.from({ length: count }, function () {
      return { x: Math.random() * width, y: Math.random() * height, r: 0.6 + Math.random() * 2.2, s: 12 + Math.random() * 30, d: Math.random() * 6 };
    });
  }
  window.addEventListener('resize', resize);
  resize();

  let visible = true;
  new IntersectionObserver(function (entries) {
    visible = entries[0].isIntersecting;
  }).observe(holder);

  let last = performance.now();
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!visible || document.hidden) return;
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    flakes.forEach(function (f) {
      // Bigger flakes are nearer, so they fall faster
      f.y += f.s * (f.r / 2) * dt;
      f.x += Math.sin(now / 1000 + f.d) * 8 * dt;
      if (f.y > height + 4) {
        f.y = -4;
        f.x = Math.random() * width;
      }
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      ctx.fill();
    });
  }
  requestAnimationFrame(frame);
})();
