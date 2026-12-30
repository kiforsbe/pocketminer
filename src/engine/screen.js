"use strict";

// One small picture, enlarged onto the page's canvas. Every art pixel is equally big,
// and everybody sees the same amount of the mine. Nothing may draw straight onto the
// page's canvas, and the picture is never read back: a page opened as a file is not
// allowed to read pixels once an image has been drawn.
//
// On the way to the window the glass (glass.js) may change the picture: effects, and the
// look of an old monitor or television. Whoever wants neither, or has no WebGL, gets the plain way.
(() => {
  const { createGlass, oldScreen, throughGlass } = PocketMiner;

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
  const BARS_LIGHT = [6 / 255, 4 / 255, 12 / 255]; // the same for the glass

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

  // Returns { context, width, height, scale, left, top, resize, begin, over, show, toPicture }.
  // Once a frame: resize(), which is cheap when nothing changed; begin() with how it shall
  // look; draw into `context`; draw the display into over(); show().
  //   begin({ monitor, tube, soft, effects })   monitor: 0 for no old screen, up to 3 for a
  //                      strong one; tube: 0 for a monitor, 1 for a television; soft: soft edges
  //                      between the pixels; effects: whether the glass may bend the picture
  //   over()             the context for what lies in front of the mine and is never bent.
  //                      Without the glass that is `context` itself. At most once a frame.
  //   show(look)         look: what is bent, see glass.js, or null
  //   isPlain            true once the glass was wanted and cannot be had here
  function createScreen(canvas) {
    const picture = document.createElement("canvas");
    const context = picture.getContext("2d");
    const output = canvas.getContext("2d", { alpha: false });
    // For in-between sizes: the picture enlarged a whole number of times, a bit too big.
    const enlarged = document.createElement("canvas");
    const enlargedContext = enlarged.getContext("2d");
    const front = document.createElement("canvas");
    const frontContext = front.getContext("2d");
    const screen = { context, width: 0, height: 0, scale: 1, left: 0, top: 0, resize, begin, over, show, get isPlain() { return glass !== undefined && !glass?.working; } };
    let glass; // made when it is first wanted; null when there is no WebGL
    let wanted = { monitor: 0, tube: 0, soft: false, effects: false };
    let old = null; // the old screen of this frame, see oldScreen
    let onGlass = false; // whether this frame goes through the glass
    let hasFront = false;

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
      front.width = screen.width;
      front.height = screen.height;
      context.imageSmoothingEnabled = false;
      frontContext.imageSmoothingEnabled = false;
      enlarged.width = screen.width * Math.ceil(screen.scale);
      enlarged.height = screen.height * Math.ceil(screen.scale);
    }

    function begin(looks) {
      wanted = looks;
      old = oldScreen(looks.monitor, looks.tube);
      hasFront = false;
      onGlass = (old || wanted.effects) && screen.scale >= 1; // a tiny window has no room for lines
      if (onGlass) {
        if (glass === undefined) { // null is an answer too, and asking again every frame would cost time
          glass = createGlass(canvas);
        }
        onGlass = Boolean(glass?.working);
      }
      if (!onGlass) {
        glass?.hide();
      }
    }

    function over() {
      if (!onGlass) {
        return context;
      }
      hasFront = true;
      frontContext.clearRect(0, 0, front.width, front.height);
      return frontContext;
    }

    // The size of the enlarged picture is rounded in the same way for both ways.
    const placeNow = () => ({ left: screen.left, top: screen.top, width: Math.round(screen.width * screen.scale), height: Math.round(screen.height * screen.scale) });

    function show(look = null) {
      if (onGlass && glass.show({ picture, front: hasFront ? front : null, place: placeNow(), old, soft: wanted.soft, bars: BARS_LIGHT, look: wanted.effects ? look : null })) {
        return;
      }
      if (hasFront) { // the glass broke in the middle of this frame
        context.drawImage(front, 0, 0);
      }
      onGlass = false;
      showPlainly();
    }

    // A whole scale is copied exactly. Any other would make some pixels wider than
    // others, so then the picture is first enlarged too far and shrunk smoothly: all
    // pixels stay equal and only their edges get a touch softer.
    function showPlainly() {
      const { width, height, scale, left, top } = screen;
      output.fillStyle = BARS;
      output.fillRect(0, 0, canvas.width, canvas.height);
      if (wanted.soft) {
        output.imageSmoothingEnabled = true;
        output.imageSmoothingQuality = "low"; // each pixel blends into the next, no more
        output.drawImage(picture, left, top, Math.round(width * scale), Math.round(height * scale));
        return;
      }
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
      const flat = { x: (x * ratio - screen.left) / screen.scale, y: (y * ratio - screen.top) / screen.scale };
      if (!onGlass || !old) {
        return flat;
      }
      const bent = throughGlass(flat.x / screen.width, flat.y / screen.height, old.curve);
      return { x: bent.x * screen.width, y: bent.y * screen.height };
    };
    resize();
    return screen;
  }

  Object.assign(PocketMiner, { fitPicture, createScreen });
})();
