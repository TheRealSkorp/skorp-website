// Trades sharpness for speed while something moves: under 45 fps for most of a
// second, the pixel ratio drops a step. If a step does not help, the browser is
// capping the frame rate (low power mode), not the GPU, so it is undone for good.
export function sharpness(ratio, apply) {
  let frames = -5, time = 0, before = 0, slowest = 0, settled = false;    // the first frames after a rest are noisy
  const set = (value) => { ratio = value; frames = -5; apply(); };
  return {
    get ratio() { return ratio; },
    rest() { frames = -5; time = 0; },
    frame(seconds) {
      if (settled || ++frames <= 0 || (time += seconds) < 0.8) return;
      const pace = time / frames;
      frames = time = 0;
      if (slowest && pace > slowest * 0.85) { settled = true; set(before); return; }
      slowest = 0;
      if (pace > 1 / 45 && ratio > 0.75) { slowest = pace; before = ratio; set(Math.max(0.75, ratio * 0.75)); }
    },
  };
}
