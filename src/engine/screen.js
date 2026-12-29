"use strict";

// One small picture, enlarged onto the page's canvas. Every art pixel is equally big,
// and everybody sees the same amount of the mine. Nothing may draw straight onto the
// page's canvas, and the picture is never read back: a page opened as a file is not
// allowed to read pixels once an image has been drawn.
(() => {
  // The normal screen shapes. The miner and the 32x32 tiles set the size of a pixel, and
  // this decides how many of them fit on the screen: more than on an old
  // console, so there is room to look around, but few enough that everything is large
  // enough to see from a sofa. A full HD screen shows them 2.5 times
  // enlarged and 4K 5 times; see show() for the halves. Every menu must fit all three.
  const SHAPES = Object.freeze([
    { width: 768, height: 432 }, // 16:9
    { width: 768, height: 480 }, // 16:10
    { width: 768, height: 576 }, // 4:3
  ]);
  const BARS = "#06040c"; // around the picture when the window has another shape

  const NEARLY = 0.03; // how far a window may be from 4:3 and still count as that shape

  // The wide shapes are the normal ones. 4:3 is only for windows that really have that
  // shape: while somebody resizes a window it must not jump there.
  const suits = ({ width, height }, windowShape) => width / height > 1.5 || Math.abs(windowShape / (width / height) - 1) < NEARLY;

  // Picks the shape that fills most of the window and centres it. Takes real screen
  // pixels, returns { width, height } of the small picture, the `scale` it is enlarged
  // by, and the `left` and `top` edge of the enlarged picture.
  function fitPicture(windowWidth, windowHeight) {
    const fits = SHAPES.filter((shape) => suits(shape, windowWidth / windowHeight)).map((shape) => ({ ...shape, scale: Math.min(windowWidth / shape.width, windowHeight / shape.height) }));
    const area = ({ width, height, scale }) => width * height * scale * scale;
    const best = fits.reduce((most, fit) => (area(fit) > area(most) + 1 ? fit : most));
    return {
      ...best,
      left: Math.floor((windowWidth - best.width * best.scale) / 2),
      top: Math.floor((windowHeight - best.height * best.scale) / 2),
    };
  }

  // Returns { context, width, height, scale, left, top, resize, show, toPicture }. Draw
  // into `context`, then call show() once a frame. resize() is cheap when nothing
  // changed, so it may be called every frame.
  function createScreen(canvas) {
    const picture = document.createElement("canvas");
    const context = picture.getContext("2d");
    const output = canvas.getContext("2d", { alpha: false });
    // For in-between sizes: the picture enlarged a whole number of times, a bit too big.
    const enlarged = document.createElement("canvas");
    const enlargedContext = enlarged.getContext("2d");
    const screen = { context, width: 0, height: 0, scale: 1, left: 0, top: 0, resize, show };

    function resize() {
      const ratio = window.devicePixelRatio || 1; // work in real pixels, or Windows display scaling blurs the art
      const width = Math.max(1, Math.round(window.innerWidth * ratio));
      const height = Math.max(1, Math.round(window.innerHeight * ratio));
      if (canvas.width === width && canvas.height === height && screen.width) {
        return;
      }
      canvas.width = width;
      canvas.height = height;
      Object.assign(screen, fitPicture(width, height));
      picture.width = screen.width;
      picture.height = screen.height;
      context.imageSmoothingEnabled = false;
      enlarged.width = screen.width * Math.ceil(screen.scale);
      enlarged.height = screen.height * Math.ceil(screen.scale);
    }

    // A whole scale is copied exactly. Any other would make some pixels wider than
    // others, so then the picture is first enlarged too far and shrunk smoothly: all
    // pixels stay equal and only their edges get a touch softer.
    function show() {
      const { width, height, scale, left, top } = screen;
      output.fillStyle = BARS;
      output.fillRect(0, 0, canvas.width, canvas.height);
      if (Number.isInteger(scale)) {
        output.imageSmoothingEnabled = false;
        output.drawImage(picture, left, top, width * scale, height * scale);
        return;
      }
      enlargedContext.imageSmoothingEnabled = false;
      enlargedContext.drawImage(picture, 0, 0, enlarged.width, enlarged.height);
      output.imageSmoothingEnabled = true;
      output.imageSmoothingQuality = "high";
      output.drawImage(enlarged, left, top, Math.round(width * scale), Math.round(height * scale));
    }

    // Where a mouse position in the window lands in the small picture.
    screen.toPicture = (x, y) => {
      const ratio = window.devicePixelRatio || 1;
      return { x: (x * ratio - screen.left) / screen.scale, y: (y * ratio - screen.top) / screen.scale };
    };
    resize();
    return screen;
  }

  Object.assign(PocketMiner, { fitPicture, createScreen });
})();
