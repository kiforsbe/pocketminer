"use strict";

// One small picture, enlarged a whole number of times onto the page's canvas.
// That keeps every art pixel square and equally big. Nothing may draw straight
// onto the page's canvas, and the picture is never read back: a page opened as a
// file is not allowed to read pixels once an image has been drawn.
(() => {
  // At least this much is visible, close to what a 16-bit console showed, so the miner
  // is big enough to enjoy from a sofa. The common screens (720p, 1080p, 1440p and 4K)
  // all become exactly 640x360. Menus must fit in this size too. Windows too small for
  // it get scale 1 and see less.
  const LEAST_WIDTH = 600;
  const LEAST_HEIGHT = 300; // leaves room for browser toolbars on a 1080p screen

  // The largest whole-number enlargement that still shows enough of the mine.
  // Takes real screen pixels, returns { scale, width, height } of the small picture.
  // It covers the window completely; the last pixel may be cut.
  function fitPicture(windowWidth, windowHeight) {
    const scale = Math.max(1, Math.floor(Math.min(windowWidth / LEAST_WIDTH, windowHeight / LEAST_HEIGHT)));
    return { scale, width: Math.ceil(windowWidth / scale), height: Math.ceil(windowHeight / scale) };
  }

  // Returns { context, width, height, scale, resize, show, toPicture }. Draw into
  // `context`, then call show() once a frame. resize() is cheap when nothing changed,
  // so it may be called every frame.
  function createScreen(canvas) {
    const picture = document.createElement("canvas");
    const context = picture.getContext("2d");
    const output = canvas.getContext("2d", { alpha: false });
    const screen = { context, width: 0, height: 0, scale: 1, resize, show };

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
      context.imageSmoothingEnabled = false; // resizing a canvas switches smoothing back on
    }

    function show() {
      output.imageSmoothingEnabled = false;
      output.drawImage(picture, 0, 0, screen.width * screen.scale, screen.height * screen.scale);
    }

    // Where a mouse position in the window lands in the small picture.
    screen.toPicture = (x, y) => {
      const ratio = (window.devicePixelRatio || 1) / screen.scale;
      return { x: x * ratio, y: y * ratio };
    };
    resize();
    return screen;
  }

  Object.assign(PocketMiner, { fitPicture, createScreen });
})();
