// The alpha plane must cover the whole slot, including its transparent margins.
export function ink(slot, { data, width, height }) {
  let left = width, top = height, right = 0, bottom = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (!data[4 * (y * width + x) + 3]) continue;
      left = Math.min(left, x);
      top = Math.min(top, y);
      right = Math.max(right, x + 1);
      bottom = Math.max(bottom, y + 1);
    }
  }

  slot.toggleAttribute("data-lineup-ink", right > 0);
  if (!right) {
    slot.style.removeProperty("--lineup-ink");
    return null;
  }
  const insets = [top / height, 1 - right / width, 1 - bottom / height, left / width];
  slot.style.setProperty("--lineup-ink", insets.map(n => n * 100 + "%").join(" "));
  return { x: left, y: top, width: right - left, height: bottom - top };
}

// Seek the whole mark as a unit. Seeking each layer to its own halfway
// point can assemble a frame that never occurs in the original loop.
export function pauseLoop(slot) {
  const tracks = slot.getAnimations({ subtree: true }).filter(a => {
    const { iterations, duration } = a.effect.getComputedTiming();
    return iterations === Infinity && Number.isFinite(duration) && duration > 0;
  });
  if (!tracks.length) return null;
  const periods = tracks.map(a => {
    const { duration, direction } = a.effect.getComputedTiming();
    return duration * (direction.startsWith("alternate") ? 2 : 1);
  });
  const longest = Math.max(...periods);
  const period = Number(slot.dataset.lineupPeriod ?? longest);
  const fits = ms => Math.abs(period - Math.round(period / ms) * ms) < 1e-6;
  if (period < longest || !periods.every(fits)) return { slot, period: null };

  // Skip start-up delays by whole cycles. Negative delays still stagger the layers.
  const delay = Math.max(0, ...tracks.map(a => a.effect.getTiming().delay));
  const start = Math.ceil(delay / period) * period;
  const saved = tracks.map(a => [a, a.currentTime, a.playState]);
  for (const track of tracks) track.pause();

  function seek(phase) {
    // Converting to seconds can round an exact steps() boundary down one frame.
    const time = (start + phase * period) * (1 + Number.EPSILON);
    for (const track of tracks) track.currentTime = time;
  }
  function restore() {
    for (const [track, time, state] of saved) {
      // Replaying a CSS animation removed by a media query creates a second loop.
      if (track.playState === "idle") continue;
      track.currentTime = time;
      if (state === "running") track.play();
    }
  }
  return { period, seek, restore };
}

export function lineup(root, options) {
  const bar = root.querySelector("[data-lineup-tools]");
  bar.innerHTML = '<label><input type="checkbox"> Guides</label>';
  const guides = bar.querySelector("input");
  guides.onchange = () => root.toggleAttribute("data-lineup-guides", guides.checked);

  // The project's reduced motion styles can remove or replace the loops.
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  let stop = playback(root, bar, options);
  const refresh = () => {
    stop();
    bar.replaceChildren(guides.parentElement);
    stop = playback(root, bar, options);
  };
  motion.addEventListener("change", refresh);
  return () => {
    motion.removeEventListener("change", refresh);
    stop();
    bar.replaceChildren();
    root.removeAttribute("data-lineup-guides");
  };
}

function playback(root, bar, { draw, duration = 0 } = {}) {
  const groups = [...root.querySelectorAll("[data-lineup-slot]")].map(pauseLoop).filter(Boolean);
  const loops = groups.filter(group => group.period);
  const cycle = Math.max(duration, ...loops.map(group => group.period));

  const notes = groups.filter(group => !group.period).map(({ slot }) => {
    const note = document.createElement("small");
    note.textContent = " · Native timing";
    (slot.closest("figure")?.querySelector("figcaption") ?? bar).append(note);
    return note;
  });

  let frame;
  if (cycle) {
    bar.insertAdjacentHTML("beforeend", `
      <button type="button">Play</button>
      <div data-lineup-playhead>
        <input type="range" aria-label="Loop position" min="0" max="1000" value="0">
        <span></span>
      </div>`);
    const button = bar.querySelector("button");
    const slider = bar.querySelector("input[type=range]");
    const readout = bar.querySelector("span");
    const show = fraction => {
      slider.value = Math.round(fraction * 1000);
      readout.textContent = (slider.valueAsNumber / 10).toFixed(1) + "%";
      slider.setAttribute("aria-valuetext", readout.textContent);
      const phase = (slider.valueAsNumber % 1000) / 1000;
      for (const group of loops) group.seek(phase);
      draw?.(phase);
    };
    const pause = () => {
      cancelAnimationFrame(frame);
      frame = undefined;
      button.textContent = "Play";
    };
    button.onclick = () => {
      if (frame !== undefined) return pause();
      const start = performance.now() - cycle * slider.valueAsNumber / 1000;
      const tick = time => {
        show((Math.max(0, time - start) / cycle) % 1);
        frame = requestAnimationFrame(tick);
      };
      button.textContent = "Pause";
      frame = requestAnimationFrame(tick);
    };
    slider.oninput = () => {
      pause();
      show(slider.valueAsNumber / 1000);
    };
    show(0);
  } else {
    draw?.(0);
  }

  return () => {
    cancelAnimationFrame(frame);
    for (const group of loops) group.restore();
    for (const note of notes) note.remove();
  };
}
