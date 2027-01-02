"use strict";

// The languages there are, by their own names, in the order of the Language button. Only
// English and the one in use are loaded, so this list is how the others are known. Each code
// has a file src/lang/<code>.js. This file must hold nothing else.
(() => {
  PocketMiner.LANGUAGE_NAMES = Object.freeze({
    en: "English", sv: "Svenska", "sv-FI": "Svenska (Finland)", nb: "Norsk", da: "Dansk",
    fi: "Suomi", is: "Íslenska", de: "Deutsch", fr: "Français", es: "Español",
  });
})();
