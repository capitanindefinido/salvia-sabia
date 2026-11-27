(function () {
  const root = document.querySelector("[data-foil]");
  if (!root) return;

  const tilt = root.querySelector(".foil-tilt");
  const img = root.querySelector("img");
  const source = root.querySelector("source");
  const help = document.getElementById("foil-help");
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
  const DURATION = 5200;

  const state = {
    sx: 0,
    sy: 0,
    hover: 0,
    mxf: 0.5,
    ready: false,
    inView: false,
    touch: null,
    demo: null,
  };

  const listeners = [];

  function on(target, type, fn, opts) {
    target.addEventListener(type, fn, opts);
    listeners.push([target, type, fn, opts]);
  }

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function reduced() {
    return reduce.matches;
  }

  function apply() {
    if (reduced()) {
      tilt.style.setProperty("--rx", "0deg");
      tilt.style.setProperty("--ry", "0deg");
      tilt.style.setProperty("--tz", "0px");
      tilt.style.setProperty("--scale", "1");
      tilt.style.setProperty("--hover", "0");
      tilt.style.setProperty("--mxf", "0.5");
      return;
    }
    const hover = state.hover;
    tilt.style.setProperty("--rx", (-9 * state.sy) + "deg");
    tilt.style.setProperty("--ry", (13 * state.sx) + "deg");
    tilt.style.setProperty("--tz", (hover ? 46 : 0) + "px");
    tilt.style.setProperty("--scale", hover ? "1.05" : "1");
    tilt.style.setProperty("--hover", String(hover));
    tilt.style.setProperty("--mxf", String(state.mxf));
  }

  function rest() {
    state.sx = 0;
    state.sy = 0;
    state.hover = 0;
    state.mxf = 0.5;
    apply();
  }

  function haltClock() {
    const demo = state.demo;
    if (!demo || demo.paused || !demo.raf) return;
    demo.elapsed += performance.now() - demo.t0;
    cancelAnimationFrame(demo.raf);
    demo.raf = 0;
  }

  function endDemo() {
    if (state.demo && state.demo.raf) cancelAnimationFrame(state.demo.raf);
    state.demo = null;
    rest();
  }

  function interruptDemo() {
    if (!state.demo) return;
    endDemo();
  }

  function frameAt(t) {
    const sweep = (1 - Math.cos(t * Math.PI * 2)) / 2;
    state.mxf = sweep;
    state.sx = Math.sin(t * Math.PI * 2) * 0.55;
    state.sy = Math.sin(t * Math.PI * 2) * -0.2;
    state.hover = t >= 1 ? 0 : 1;
    if (t >= 1) {
      state.sx = 0;
      state.sy = 0;
      state.mxf = 0.5;
    }
    apply();
  }

  function tick(now) {
    const demo = state.demo;
    if (!demo || demo.paused) return;
    if (document.hidden || !state.inView) {
      haltClock();
      return;
    }
    const elapsed = demo.elapsed + (now - demo.t0);
    const t = Math.min(1, elapsed / DURATION);
    frameAt(t);
    if (t >= 1) {
      endDemo();
      return;
    }
    demo.raf = requestAnimationFrame(tick);
  }

  function resumeClock() {
    const demo = state.demo;
    if (!demo || demo.paused || demo.raf) return;
    if (document.hidden || !state.inView || reduced()) return;
    if (demo.elapsed >= DURATION) {
      endDemo();
      return;
    }
    demo.t0 = performance.now();
    demo.raf = requestAnimationFrame(tick);
  }

  function startDemo() {
    if (reduced() || !state.ready) return;
    if (state.demo && state.demo.raf) cancelAnimationFrame(state.demo.raf);
    state.touch = null;
    state.demo = { t0: performance.now(), elapsed: 0, paused: false, raf: 0 };
    state.demo.raf = requestAnimationFrame(tick);
  }

  function pointerInsideCard(event) {
    const rect = tilt.getBoundingClientRect();
    return (
      event.clientX >= rect.left &&
      event.clientX <= rect.right &&
      event.clientY >= rect.top &&
      event.clientY <= rect.bottom
    );
  }

  function followMouse(event) {
    if (reduced() || !pointerInsideCard(event)) return;
    interruptDemo();
    const rect = tilt.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    state.sx = clamp((event.clientX - cx) / (window.innerWidth / 2), -1, 1);
    state.sy = clamp((event.clientY - cy) / (window.innerHeight / 2), -1, 1);
    state.mxf = clamp((event.clientX - rect.left) / rect.width, 0, 1);
    state.hover = 1;
    apply();
  }

  function onPointerMove(event) {
    if (reduced()) return;
    if (state.touch && event.pointerId === state.touch.id) {
      const rect = tilt.getBoundingClientRect();
      state.sx = clamp((event.clientX - state.touch.x) / (rect.width * 0.55), -1, 1);
      state.sy = clamp((event.clientY - state.touch.y) / (rect.height * 0.55), -1, 1);
      state.mxf = clamp((event.clientX - rect.left) / rect.width, 0, 1);
      state.hover = 1;
      apply();
      return;
    }
    if (event.pointerType === "mouse") followMouse(event);
  }

  function onPointerDown(event) {
    if (event.pointerType !== "touch" || reduced()) return;
    interruptDemo();
    tilt.setPointerCapture(event.pointerId);
    state.touch = { id: event.pointerId, x: event.clientX, y: event.clientY };
  }

  function endTouch(event) {
    if (!state.touch || event.pointerId !== state.touch.id) return;
    if (tilt.hasPointerCapture(event.pointerId)) tilt.releasePointerCapture(event.pointerId);
    state.touch = null;
    rest();
  }

  function onPointerLeave(event) {
    if (event.pointerType === "touch") return;
    if (state.demo) return;
    rest();
  }

  function onKeyDown(event) {
    if (reduced()) return;
    const key = event.key;
    if (key === "Enter" || key === " ") {
      event.preventDefault();
      startDemo();
      return;
    }
    if (key === "Home" || key === "Escape") {
      event.preventDefault();
      if (state.demo) endDemo();
      else rest();
      return;
    }
    let next = null;
    if (key === "ArrowLeft") next = ["sx", state.sx - 0.25];
    else if (key === "ArrowRight") next = ["sx", state.sx + 0.25];
    else if (key === "ArrowUp") next = ["sy", state.sy - 0.25];
    else if (key === "ArrowDown") next = ["sy", state.sy + 0.25];
    if (!next) return;
    event.preventDefault();
    interruptDemo();
    state[next[0]] = clamp(next[1], -1, 1);
    state.hover = state.sx === 0 && state.sy === 0 ? 0 : 1;
    state.mxf = (state.sx + 1) / 2;
    apply();
  }

  function onBlur() {
    if (state.demo || state.touch) return;
    rest();
  }

  async function mountMedia() {
    if (state.ready || state.mounting) return;
    state.mounting = true;
    if (source && source.dataset.srcset) source.srcset = source.dataset.srcset;
    img.src = img.dataset.src;
    try {
      await img.decode();
    } catch (error) {
      /* la carta sigue usable con el wordmark si el decode falla */
    }
    state.ready = true;
    root.dataset.ready = "true";
  }

  function syncMotionPreference() {
    if (reduced()) {
      if (state.demo) endDemo();
      rest();
      if (help && !help.dataset.reduced) {
        help.dataset.reduced = "true";
        help.textContent += " Con movimiento reducido, la carta permanece en reposo.";
      }
      return;
    }
  }

  function destroy() {
    haltClock();
    if (state.demo && state.demo.raf) cancelAnimationFrame(state.demo.raf);
    observer.disconnect();
    for (const [target, type, fn, opts] of listeners) {
      target.removeEventListener(type, fn, opts);
    }
  }

  apply();
  syncMotionPreference();

  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        state.inView = entry.isIntersecting;
        if (entry.isIntersecting) {
          mountMedia();
          resumeClock();
        } else {
          haltClock();
        }
      }
    },
    { rootMargin: "200px" }
  );
  observer.observe(root);

  on(tilt, "pointerdown", onPointerDown);
  on(tilt, "pointermove", onPointerMove);
  on(tilt, "pointerup", endTouch);
  on(tilt, "pointercancel", endTouch);
  on(tilt, "pointerleave", onPointerLeave);
  on(tilt, "keydown", onKeyDown);
  on(tilt, "blur", onBlur);
  on(document, "visibilitychange", () => {
    if (document.hidden) haltClock();
    else resumeClock();
  });
  on(reduce, "change", syncMotionPreference);
  on(window, "pagehide", destroy);
})();
