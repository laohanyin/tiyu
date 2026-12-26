const motion = (() => {
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  const one = (s) => document.querySelector(s);
  const all = (s) => document.querySelectorAll(s);
  const ease = "cubic-bezier(.2,.75,.25,1)";
  let allowed = true,
    currentPage = "",
    lastPos = 0;
  const enabled = () => allowed && !reduce.matches;
  const running = new Set();
  function play(el, frames, duration = 300, delay = 0, easing = ease) {
    if (!el || !enabled()) return;
    const anim = el.animate(frames, {
      duration,
      delay,
      easing,
      fill: "backwards",
    });
    running.add(anim);
    anim.onfinish = anim.oncancel = () => running.delete(anim);
    return anim;
  }
  function enter(el, delay = 0, x = 0, y = 9, duration = 320) {
    play(
      el,
      [
        { opacity: 0, translate: `${x}px ${y}px` },
        { opacity: 1, translate: "0 0" },
      ],
      duration,
      delay,
    );
  }
  function pulse(el, amount = 1.12) {
    play(
      el,
      [
        { scale: ".93" },
        { scale: String(amount), offset: 0.45 },
        { scale: "1" },
      ],
      330,
    );
  }

  const localClips=new Map()
  function useLocalClip(file) {
    const scene=document.body.dataset.theme
    const previous=localClips.get(scene)
    const wall=one("#wall")
    stopWall(wall)
    wall.replaceChildren()
    wall.classList.remove("arriving")
    if(previous)URL.revokeObjectURL(previous)
    if(file)localClips.set(scene,URL.createObjectURL(file))
    else localClips.delete(scene)
    ambient()
  }
  function makeVideo(wall, scene, loop) {
    const video = document.createElement("video");
    video.dataset.scene = scene;
    video.muted = video.defaultMuted = video.playsInline = true;
    video.loop = loop;
    video.preload = "auto";
    video.disablePictureInPicture = true;
    video.setAttribute("aria-hidden","true");
    video.src = localClips.get(scene) ?? window.sceneMedia?.(scene) ?? "assets/" + scene + ".mp4" + (scene.startsWith("sea") ? "?v=4k" : "");
    wall.append(video);
    return video;
  }
  function reveal() {
    document.body.classList.remove("sea-arrival");
  }
  function stopWall(wall) {
    reveal();
    wall.querySelectorAll("video").forEach(v=>v.pause());
  }
  function ambient() {
    const wall = one("#wall");
    const theme = document.body.dataset.theme;
    if (document.documentElement.hasAttribute("data-plain") || !enabled() || (!localClips.has(theme) && !window.tiyuMedia?.has(theme+".mp4"))) {
      stopWall(wall);
      wall.replaceChildren();
      wall.classList.remove("arriving");
      return;
    }
    if (!wall.firstElementChild) {
      const loop = makeVideo(wall, theme, true);
      loop.onplaying = () => loop.classList.add("ready");
      loop.onerror = () => loop.classList.remove("ready");
      if (theme === "sea" && !localClips.has(theme) && window.tiyuMedia?.has("sea-intro.mp4")) {
        const intro = makeVideo(wall, "sea-intro", false);
        const active = () => wall === one("#wall") && intro.parentNode === wall;
        wall.classList.add("arriving");
        intro.onplaying = () => {
          if (!active()) return;
          intro.classList.add("ready");
          if (intro.currentTime < .4 && !intro.dataset.started) {
            intro.dataset.started = "1";
            document.body.classList.add("sea-arrival");
            setTimeout(()=>{ if(active()) reveal() }, 9000);
          }
        };
        intro.ontimeupdate = () => {
          if (active() && intro.currentTime >= 7) reveal();
        };
        intro.onwaiting = () => { if(active()) reveal() };
        intro.onended = intro.onerror = () => {
          if (!active()) return;
          reveal();
          wall.classList.remove("arriving");
          intro.remove();
          ambient();
        };
      }
    }
    const video = wall.lastElementChild;
    if (document.hidden) video.pause();
    else if (video.paused && !video.error) video.play().catch(err=>{
      if (err.name !== "AbortError" && video.dataset.scene === "sea-intro") video.onerror?.();
    });
  }
  document.addEventListener("keydown",reveal);
  document.addEventListener("pointerdown",reveal,{passive:true});
  document.addEventListener("visibilitychange",ambient);
  document.addEventListener("pointerdown",()=>{
    if(one("#wall video:last-child")?.paused) ambient();
  },{passive:true});
  function configure(value) {
    allowed = value;
    document.body.dataset.motion = enabled() ? "on" : "off";
    if (!enabled()) {
      for (const a of running) a.cancel();
      one(".old-wall")?.remove();
    }
    ambient();
  }
  reduce.addEventListener("change", () => configure(allowed));
  function theme(next) {
    if (next === document.body.dataset.theme) return;
    const wall = one("#wall");
    one(".old-wall")?.remove();
    if (enabled()) {
      // 仅淡出原壁纸，不重建表单或中断正在预览的文档。
      const old = wall;
      const bg = getComputedStyle(old).background;
      stopWall(old);
      old.removeAttribute("id");
      old.className = "old-wall";
      old.style.background = bg;
      const fresh = document.createElement("div");
      fresh.id="wall";
      old.before(fresh);
      const anim = play(
        old,
        [{ opacity: 1 }, { opacity: 0 }],
        650,
        0,
        "ease-in-out",
      );
      anim.addEventListener("finish", () => old.remove());
    }
    document.body.dataset.theme = next;
    ambient();
  }
  function drawChart() {
    const curve = one(".chart polyline");
    if (!curve) return;
    const length = curve.getTotalLength();
    play(
      curve,
      [
        { strokeDasharray: `${length} ${length}`, strokeDashoffset: length },
        { strokeDasharray: `${length} ${length}`, strokeDashoffset: 0 },
      ],
      660,
      65,
      "linear",
    );
    play(
      one(".chart polygon"),
      [{ clipPath: "inset(0 100% 0 0)" }, { clipPath: "inset(0 0% 0 0)" }],
      735,
      60,
      "linear",
    );
    all(".chart .pt circle").forEach((dot, i) =>
      play(
        dot,
        [
          { opacity: 0, scale: ".4" },
          { opacity: 1, scale: "1.35" },
          { opacity: 1, scale: "1" },
        ],
        260,
        55 + i * 108,
      ),
    );
    enter(one(".chart > g:last-child"), 700, 0, 5, 220);
  }
  function capture() {
    const ring = one(".ring"),
      progress = one(".progress i"),
      stats = one(".stats");
    return {
      page: currentPage,
      pos: lastPos,
      pct: ring ? getComputedStyle(ring).getPropertyValue("--percent") : "0%",
      progress: progress?.style.width || "0%",
      statsY: stats?.offsetTop,
    };
  }
  function gauges(prev) {
    const r = one(".ring");
    if (r)
      play(
        r,
        [
          { "--percent": prev?.pct || "0%" },
          { "--percent": r.style.getPropertyValue("--percent") },
        ],
        prev ? 450 : 820,
        prev ? 0 : 80,
      );
    const progress = one(".progress i");
    if (progress)
      play(
        progress,
        [{ width: prev?.progress || "0%" }, { width: progress.style.width }],
        prev ? 360 : 720,
      );
  }
  function update(prev, page, act, n, pos) {
    currentPage = page;
    lastPos = pos;
    if (!enabled()) return;
    if (prev.page !== page) {
      ambient();
      if (!prev.page || prev.page === "practice")
        enter(one("aside"), 0, -10, 0, 390);
      enter(one("main header"), 0, 0, -4);
      all(
        "main > .hero, main > .title, main > .tasks, main > .panel, main > .grid > .panel, main > .twin > .panel, .review .sub",
      ).forEach((el, i) => enter(el, Math.min(i * 48, 190)));
      all(".course .bar i,.errors .bar i,.diff").forEach((el, i) =>
        play(el, [{ scale: "0 1" }, { scale: "1 1" }], 700, 120 + i * 80),
      );
      gauges();
      drawChart();
      return;
    }
    switch (act) {
      case "answer":
        gauges(prev);
        pulse(one(".opt.right svg"), 1.23);
        pulse(one(".matrix .current"));
        play(
          one(".opt.right"),
          [
            { boxShadow: "inset 0 0 0 1px #acfb91" },
            { boxShadow: "inset 0 0 18px #a3ed6644" },
            { boxShadow: "none" },
          ],
          560,
        );
        play(
          one(".opt.wrong .letter"),
          [
            { translate: "0" },
            { translate: "-4px" },
            { translate: "3px" },
            { translate: "-2px" },
            { translate: "0" },
          ],
          275,
        );
        enter(one(".explain"), 65, 0, 10, 360);
        break;
      case "pos":
      case "prev":
      case "next":
        if (prev.pos === pos) break;
        all(".practice article h1,.practice .opt,.practice .explain").forEach(
          (el, i) => enter(el, i * 24, pos > prev.pos ? 13 : -13, 0, 245),
        );
        pulse(one(".matrix .current"));
        break;
      case "expand": {
        const stats = one(".stats");
        play(
          stats,
          [
            { translate: `0 ${prev.statsY - stats.offsetTop}px` },
            { translate: "0 0" },
          ],
          320,
        );
        enter(one(".matrix"), 35);
        enter(one(".legend"), 50);
        break;
      }
      case "star":
        play(
          one('[data-do="star"] svg'),
          [
            { scale: "1", rotate: "0deg" },
            { scale: "1.38", rotate: "-18deg" },
            { scale: "1", rotate: "0deg" },
          ],
          390,
        );
        break;
      case "prevReview":
      case "nextReview":
      case "approve":
        enter(one(".paper > div"), 0, act === "prevReview" ? -12 : 12, 0);
        enter(one(".question"), 45);
        play(
          one(".paper mark"),
          [{ backgroundColor: "transparent" }, { backgroundColor: "#ffe396" }],
          390,
          160,
        );
        break;
      case "key":
      case "shuffle":
      case "saveEdit":
        pulse(one(".question .right svg"));
        break;
      case "range":
        drawChart();
        break;
      case "weak":
      case "ePage":
      case "backpage":
      case "forepage":
      case "filter":
        all(".wronglist .listrow").forEach((el, i) =>
          enter(el, i * 38, 0, 6, 240),
        );
        break;
      case "less":
      case "more":
        enter(all(".step span")[n], 0, 0, act === "more" ? 5 : -5, 155);
        break;
      case "mode":
        pulse(one(".tabs .chosen svg"));
        break;
    }
  }
  function notify() {
    const el = one("#notice");
    el.getAnimations().forEach((a) => a.cancel());
    play(
      el,
      [
        { opacity: 0, translate: "0 8px" },
        { opacity: 1, translate: "0 0", offset: 0.08 },
        { opacity: 1, offset: 0.9 },
        { opacity: 0, translate: "0 -4px" },
      ],
      2500,
      0,
      "linear",
    );
  }
  return {
    useLocalClip,
    capture,
    update,
    configure,
    theme,
    notify,
    get enabled() {
      return enabled();
    },
    open(el) {
      enter(el, 0, 0, 12, 245);
    },
  };
})();

