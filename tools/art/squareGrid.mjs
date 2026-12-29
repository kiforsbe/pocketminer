const MAX_STRETCH = 1.15;
const PITCH_SEARCH = 0.06;
const PITCH_STEP = 0.05;
const PHASE_STEP = 0.5;

// How much the picture changes between each line and the one before it.
function edgeStrengths({ width, height, data }, vertical) {
  const length = vertical ? height : width;
  const across = vertical ? width : height;
  const step = (vertical ? width : 1) * 4;
  const strengths = new Float64Array(length + 1);
  for (let line = 1; line < length; line += 1) {
    for (let at = 0; at < across; at += 1) {
      const index = (vertical ? line * width + at : at * width + line) * 4;
      for (let channel = 0; channel < 4; channel += 1) {
        strengths[line] += Math.abs(data[index + channel] - data[index - step + channel]);
      }
    }
  }
  return strengths;
}

// Even cuts close to the given pitch, moved to where the picture has its edges.
function fitCuts(image, vertical, pitch) {
  const strengths = edgeStrengths(image, vertical);
  const length = strengths.length - 1;
  let best = { score: -1, cuts: [] };
  for (let size = pitch * (1 - PITCH_SEARCH); size <= pitch * (1 + PITCH_SEARCH); size += PITCH_STEP) {
    for (let phase = 0; phase < size; phase += PHASE_STEP) {
      const cuts = [];
      let total = 0;
      for (let at = phase; at < length; at += size) {
        const cut = Math.round(at);
        if (cut > 0 && cut < length) {
          cuts.push(cut);
          total += strengths[cut];
        }
      }
      const score = cuts.length ? total / cuts.length : 0;
      if (score > best.score) {
        best = { score, cuts };
      }
    }
  }
  return [0, ...best.cuts, length];
}

// Art pixels are square, but the detector sometimes finds half-size steps along
// one axis. Rebuilds the finer axis with the pitch of the coarser one.
export function squareGrid(grid, image) {
  const { cellWidth, cellHeight } = grid;
  if (Math.max(cellWidth, cellHeight) / Math.min(cellWidth, cellHeight) <= MAX_STRETCH) {
    return grid;
  }
  if (cellHeight < cellWidth) {
    const cutsY = fitCuts(image, true, cellWidth);
    return { ...grid, cutsY, height: cutsY.length - 1, cellHeight: image.height / (cutsY.length - 1), offsetY: 0 };
  }
  const cutsX = fitCuts(image, false, cellHeight);
  return { ...grid, cutsX, width: cutsX.length - 1, cellWidth: image.width / (cutsX.length - 1), offsetX: 0 };
}
