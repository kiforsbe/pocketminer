const OPAQUE = 128;
const BACKGROUND_TINT = 90;
const EDGE_TINT = 35;

const isSolid = ({ width, data }, x, y) => data[(y * width + x) * 4 + 3] >= OPAQUE;

// How strongly a colour leans towards a flat key colour such as magenta or green.
function tintOf(data, index, background) {
  let high = 255;
  let low = 0;
  for (let channel = 0; channel < 3; channel += 1) {
    const value = data[index + channel];
    if (background[channel] > 127) {
      high = Math.min(high, value);
    } else {
      low = Math.max(low, value);
    }
  }
  return high - low;
}

// Makes transparency strictly on or off. With a key colour it also removes that
// colour, including what the generator blended into the outline.
export function clearBackground({ width, height, data }, background = null) {
  const result = { width, height, data: new Uint8ClampedArray(data) };
  for (let index = 0; index < data.length; index += 4) {
    if (data[index + 3] < OPAQUE || (background && tintOf(data, index, background) > BACKGROUND_TINT)) {
      result.data.fill(0, index, index + 4);
    } else {
      result.data[index + 3] = 255;
    }
  }
  if (!background) {
    return result;
  }

  const cleared = { width, height, data: new Uint8ClampedArray(result.data) };
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const index = (y * width + x) * 4;
      const onEdge = x === 0 || y === 0 || x === width - 1 || y === height - 1
        || !isSolid(cleared, x - 1, y) || !isSolid(cleared, x + 1, y)
        || !isSolid(cleared, x, y - 1) || !isSolid(cleared, x, y + 1);
      if (!isSolid(cleared, x, y) || !onEdge || tintOf(data, index, background) <= EDGE_TINT) {
        continue;
      }
      const neutral = Math.min(data[index], data[index + 1], data[index + 2]);
      result.data.fill(neutral, index, index + 3);
    }
  }
  return result;
}

function boundsOf(image, left, top, right, bottom) {
  const box = { left: Infinity, top: Infinity, right: -1, bottom: -1 };
  for (let y = top; y < bottom; y += 1) {
    for (let x = left; x < right; x += 1) {
      if (isSolid(image, x, y)) {
        box.left = Math.min(box.left, x);
        box.right = Math.max(box.right, x);
        box.top = Math.min(box.top, y);
        box.bottom = Math.max(box.bottom, y);
      }
    }
  }
  return box.right < 0 ? null : box;
}

// Copies each pose into its own cell without scaling. Poses stand on the bottom
// row and are lined up on the head, which holds still while arms and legs move.
// The head is centred, or the whole set moves sideways if a long body needs it.
export function cutFrames(image, { columns, rows, cellWidth, cellHeight, headRows = 9 }) {
  const frames = [];
  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      const box = boundsOf(
        image,
        Math.round((column * image.width) / columns),
        Math.round((row * image.height) / rows),
        Math.round(((column + 1) * image.width) / columns),
        Math.round(((row + 1) * image.height) / rows),
      );
      if (!box) {
        frames.push(null);
        continue;
      }
      const width = box.right - box.left + 1;
      const height = box.bottom - box.top + 1;
      if (width > cellWidth || height > cellHeight) {
        throw new Error(`Frame ${row + 1}.${column + 1} is ${width}x${height} and does not fit a ${cellWidth}x${cellHeight} cell.`);
      }
      const head = boundsOf(image, box.left, box.top, box.right + 1, Math.min(box.bottom + 1, box.top + headRows));
      const shiftX = Math.floor((cellWidth - (head.right - head.left + 1)) / 2) - head.left;
      frames.push({ row, column, box, width, height, shiftX });
    }
  }

  const poses = frames.filter(Boolean);
  const left = Math.min(...poses.map(({ box, shiftX }) => box.left + shiftX));
  const right = Math.max(...poses.map(({ box, shiftX }) => box.right + shiftX));
  if (right - left + 1 > cellWidth) {
    throw new Error(`The poses reach outside a ${cellWidth}-wide cell once the heads are lined up.`);
  }
  const fits = left >= 0 && right < cellWidth;
  const moveAll = fits ? 0 : Math.floor((cellWidth - (right - left + 1)) / 2) - left;

  const sheet = {
    width: columns * cellWidth,
    height: rows * cellHeight,
    data: new Uint8ClampedArray(columns * cellWidth * rows * cellHeight * 4),
  };
  for (const { row, column, box, shiftX } of poses) {
    const shiftY = cellHeight - 1 - box.bottom;
    for (let y = box.top; y <= box.bottom; y += 1) {
      for (let x = box.left; x <= box.right; x += 1) {
        if (isSolid(image, x, y)) {
          const from = (y * image.width + x) * 4;
          const to = ((row * cellHeight + y + shiftY) * sheet.width + column * cellWidth + x + shiftX + moveAll) * 4;
          sheet.data.set(image.data.subarray(from, from + 4), to);
        }
      }
    }
  }
  return { image: sheet, frames: frames.map((frame) => frame && { width: frame.width, height: frame.height }) };
}
