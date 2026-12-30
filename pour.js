// Liquid coffee pour: amber liquid, foam, bubbles and slosh that follow your scroll
(() => {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  const SEE_THROUGH = 0.5;   // 0 = invisible, 1 = solid. Lower = text shows more

  function layer(blend) {
    const c = document.createElement("canvas");       // a canvas is a drawing board
    c.className = "pour";
    c.setAttribute("aria-hidden", "true");
    c.style.cssText = "position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:999;mix-blend-mode:" + blend;
    document.body.append(c);
    c.style.transition = "opacity .8s";
    c.style.opacity = SEE_THROUGH;
    return c.getContext("2d");
  }
  const liquid = layer("normal");     // rich, solid coffee
  let done = false;                  // true after the page has filled
  const foam = layer("normal");       // foam and bubbles on top

  let W, H, target = 0, level = 0, slosh = 0, running = false;
  function resize() {
    W = liquid.canvas.width = foam.canvas.width = innerWidth;
    H = liquid.canvas.height = foam.canvas.height = innerHeight;
  }
  resize();
  addEventListener("resize", resize);

  const bubbles = Array.from({ length: 45 }, () => ({
    x: Math.random(), y: Math.random(), r: 1.5 + Math.random() * 3.5, v: 0.001 + Math.random() * 0.003
  }));

  // height of the wavy surface at position x
  const surface = (x, t) =>
    H + 40 - level * (H + 100)         // ends above the top, so the screen is full
    + Math.sin(x * 0.008 + t * 2) * (6 + slosh)
    + Math.sin(x * 0.019 - t * 3) * (3 + slosh * 0.5);

  function wavePath(g, t, offset) {
    g.beginPath();
    for (let x = 0; x <= W + 8; x += 8) g.lineTo(x, surface(x, t) + offset);
  }

  function draw(ms) {
    const t = ms / 1000;
    level += (target - level) * 0.08;                  // glide towards the scroll position
    slosh *= 0.94;                                     // waves calm down
    liquid.clearRect(0, 0, W, H);
    foam.clearRect(0, 0, W, H);

    if (level > 0.005) {
      const top = H + 40 - level * (H + 100);
      const shade = liquid.createLinearGradient(0, top, 0, H);
      shade.addColorStop(0, "#d9822b");
      shade.addColorStop(0.4, "#8a3f17");
      shade.addColorStop(1, "#2e1207");
      liquid.fillStyle = shade;
      wavePath(liquid, t, 0);
      liquid.lineTo(W, H); liquid.lineTo(0, H); liquid.fill();

      // two foam lines
      foam.lineCap = "round";
      [[14, "rgba(255,240,214,.9)", 0], [5, "rgba(255,255,255,.6)", 14]].forEach(([width, color, offset]) => {
        foam.lineWidth = width; foam.strokeStyle = color;
        wavePath(foam, t, offset); foam.stroke();
      });

      foam.fillStyle = "rgba(255,236,200,.65)";
      for (const b of bubbles) {
        b.y -= b.v; if (b.y < 0) b.y = 1;              // rise, then start again
        const x = b.x * W + Math.sin(t * 2 + b.r) * 6;
        const y = top + b.y * (H - top);
        if (y > surface(x, t) + 20) { foam.beginPath(); foam.arc(x, y, b.r, 0, 7); foam.fill(); }
      }
    }

    // once the screen is full, fade the coffee away
    if (!done && level > 0.97) { done = true; setTimeout(() => show(0), 400); }

    running = !done && (level > 0.005 || target > 0);
    if (running) requestAnimationFrame(draw);          // draw the next frame
  }

  function show(opacity) {
    liquid.canvas.style.opacity = foam.canvas.style.opacity = opacity;
  }

  document.addEventListener("scroll", (event) => {
    const el = event.target === document ? document.documentElement : event.target;
    const max = el.scrollHeight - el.clientHeight;
    if (max <= 0) return;
    const progress = Math.min(1, Math.max(0, el.scrollTop / max));
    if (done) {
      if (progress > 0.05) return;                     // stay hidden until back at the top
      done = false; level = 0; target = 0; show(SEE_THROUGH);
    }
    const next = Math.min(1, progress / 0.7);          // full at 70% of the way down
    slosh = Math.min(28, slosh + Math.abs(next - target) * 250);   // faster scroll, bigger waves
    target = next;
    if (!running) { running = true; requestAnimationFrame(draw); }
  }, true);
})();
