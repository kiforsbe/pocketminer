"use strict";

(() => {
  const LEAST_WIDTH = 24 * 32;
  const LEAST_HEIGHT = 15 * 32;

  // The largest whole-number enlargement that still shows enough of the mine.
  // The small picture covers the window completely; the last pixel may be cut.
  function fitPicture(windowWidth, windowHeight) {
    const scale = Math.max(1, Math.floor(Math.min(windowWidth / LEAST_WIDTH, windowHeight / LEAST_HEIGHT)));
    return { scale, width: Math.ceil(windowWidth / scale), height: Math.ceil(windowHeight / scale) };
  }

  // Everything is drawn into one small picture, so every pixel is the same size.
  function createScreen(canvas) {
    const picture = document.createElement("canvas");
    const context = picture.getContext("2d");
    const output = canvas.getContext("2d", { alpha: false });
    const screen = { context, width: 0, height: 0, scale: 1, resize, show };

    function resize() {
      const ratio = window.devicePixelRatio || 1;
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
