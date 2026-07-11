import { PanelScreenController } from "./screenControllerBase.js";

class IntroScreenController extends PanelScreenController {
  async init() {
    await super.init();
    this.show();
  }
}

export function createIntroScreenController({ titleImageSrc = "", onStartAttempt } = {}) {
  return new IntroScreenController({
    overlayId: "intro-overlay",
    screenSelector: ".intro-screen",
    titleImageId: "intro-title-image",
    titleTextId: "intro-title-text",
    actionButtonId: "intro-start-button",
    titleImageSrc,
    onAdvanceAttempt: onStartAttempt,
  });
}
