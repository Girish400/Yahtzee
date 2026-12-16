let audio;
export function toggleSound() {
  if (audio) {
    const previous = audio;
    audio = null;
    previous.close().catch(() => {});
    return false;
  }
  audio = new AudioContext();
  audio.resume();
  sound("hold");
  return true;
}
export function sound(event) {
  if (!audio) return;
  const roll = event === "roll";
  const notes = roll
    ? [310, 190, 250, 175, 270, 210, 160, 190]
    : event === "win"
      ? [392, 494, 587, 784, 988, 1175]
      : event === "score"
        ? [523, 659, 784]
        : [740];
  notes.forEach((hz, i) => {
    const start =
      audio.currentTime +
      (roll ? [0, 0.037, 0.11, 0.19, 0.22, 0.31, 0.37, 0.44][i] : i * 0.085);
    const amp = audio.createGain();
    amp.connect(audio.destination);
    const length = roll ? 0.045 : event === "hold" ? 0.075 : 0.28;
    amp.gain.setValueAtTime(0.0001, start);
    amp.gain.exponentialRampToValueAtTime(roll ? 0.26 : 0.085, start + 0.002);
    amp.gain.exponentialRampToValueAtTime(0.0001, start + length);
    if (roll) {
      const data = audio.createBuffer(
        1,
        Math.ceil(audio.sampleRate * length),
        audio.sampleRate,
      );
      const samples = data.getChannelData(0);
      for (let j = 0; j < samples.length; j++)
        samples[j] = Math.random() * 2 - 1;
      const noise = audio.createBufferSource(),
        filter = audio.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.value = hz * 9;
      noise.buffer = data;
      noise.connect(filter).connect(amp);
      noise.start(start);
    }
    const tone = audio.createOscillator();
    tone.frequency.value = hz;
    tone.connect(amp);
    tone.start(start);
    tone.stop(start + length);
  });
}

// Adjacent faces for each final value. Opposite sides always sum to seven.
export function tumble(dice, held, die) {
  sound("roll");
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  document.querySelectorAll("[data-die]").forEach((button, i) => {
    if (held[i]) return;
    const front = dice[i],
      top = [0, 2, 6, 2, 2, 1, 5][front],
      right = [0, 3, 3, 6, 1, 3, 3][front];
    const cube = document.createElement("span");
    cube.className = "cube";
    cube.setAttribute("aria-hidden", "true");
    const size = button.firstElementChild.getBoundingClientRect().width;
    cube.style.setProperty("--half", size / 2 + "px");
    cube.innerHTML = [front, right, 7 - front, 7 - right, top, 7 - top]
      .map(die)
      .join("");
    button.append(cube);
    button.classList.add("rolling");
    const direction = i % 2 ? -1 : 1;
    const rotate = (y, x, z) =>
      "translateY(" +
      y +
      "%) rotateX(" +
      x +
      "deg) rotateY(" +
      z * direction +
      "deg)";
    const animation = cube.animate(
      [
        { transform: rotate(0, -360, -360) },
        { transform: rotate(-24, -210, -180), offset: 0.32 },
        { transform: rotate(1, -42, -15), offset: 0.74 },
        { transform: rotate(-5, 7, 4), offset: 0.88 },
        { transform: rotate(0, 0, 0) },
      ],
      { duration: 490 + i * 21, easing: "cubic-bezier(.22,.52,.48,1)" },
    );
    animation.onfinish = () => {
      cube.remove();
      button.classList.remove("rolling");
    };
  });
}
