"use strict";

// The glass in front of the picture: the graphics card changes the finished small picture
// on its way to the window. It bends it (bombs, heat), lets bright things glow, and can
// make it look like an old monitor.
//
// It knows nothing about the game and decides nothing: what to bend is a list of numbers,
// see `look` below. Everything here is optional. Without WebGL, or when the browser does
// not let WebGL read the picture, show() returns false and screen.js draws as it always did.
//
// The old monitor and the blur are translated from the runtime of the Amiga Native project
// (src/runtime/effects/shaders/monitor.frag.hlsl and blur.frag.hlsl), by the same owner.
(() => {
  const MOST_WAVES = 6;
  const MOST_HEATS = 8;
  // How strong each part of the old monitor is, from 0 to 1, by the number of the setting:
  // dark gaps between the lines, stripes of red, green and blue, the bend of the glass, and
  // the glow of bright places. The parts are those of Amiga Native.
  const MONITORS = Object.freeze([
    { lines: 0, mask: 0, curve: 0, glow: 0 },
    { lines: 0.4, mask: 0.15, curve: 0, glow: 0.2 },
    { lines: 0.6, mask: 0.25, curve: 0.2, glow: 0.3 },
    { lines: 0.8, mask: 0.4, curve: 0.5, glow: 0.45 },
  ]);
  // What the two kinds of old screen do differently, by the number of the setting. `curve` is
  // the least bend of the glass, `corner` the radius of its corners and `rim` how gradually
  // the picture ends, both in pixels of the picture.
  const TUBES = Object.freeze([
    { curve: 0, corner: 0, rim: 2 }, // a monitor: a good picture into every corner
    { curve: 0.4, corner: 38, rim: 7 }, // a television: the corners of the picture are hidden, that is part of it
  ]);

  // The old screen for these two settings, or null for none: the parts of MONITORS and TUBES
  // together.
  function oldScreen(monitor, tube) {
    if (!monitor) {
      return null;
    }
    const [strength, shape] = [MONITORS[monitor], TUBES[tube]];
    const curve = Math.max(strength.curve, shape.curve);
    return { ...strength, curve, corner: shape.corner, rim: curve > 0 ? shape.rim : 0 }; // flat glass fills the window, and there the picture just ends
  }

  const GLOWS_FROM = 0.55; // how bright something is before it lights up what is around it
  const BEND = 0.12; // of the glass at curve 1; the shader below gets the same number

  // Where the light at a place of the glass comes from. Both are from 0 to 1 over the
  // picture. The mouse needs this too, or a click would miss what it points at.
  function throughGlass(x, y, curve) {
    const [across, down] = [x * 2 - 1, y * 2 - 1];
    return {
      x: (across * (1 + curve * BEND * down * down) + 1) / 2,
      y: (down * (1 + curve * BEND * across * across) + 1) / 2,
    };
  }

  // One triangle that covers everything. `at` runs from 0 to 1 with 0 at the top, like in
  // the picture. Only the window itself counts from below, so there `turned` is -1.
  const CORNERS = `#version 300 es
    uniform float turned;
    out vec2 at;
    void main() {
      vec2 corner = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0);
      at = corner * 0.5 + 0.5;
      gl_Position = vec4(corner.x, corner.y * turned, 0.0, 1.0);
    }`;

  // Light adds up in linear values; pictures and displays have those of sRGB.
  const START = `#version 300 es
    precision highp float;
    in vec2 at;
    out vec4 colour;
    vec3 toLinear(vec3 c) { return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c)); }
    vec3 toDisplay(vec3 c) { c = clamp(c, 0.0, 1.0); return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
  `;

  // Moves whole pixels of the picture and never makes new ones, so the pixel grid stays.
  const BENDING = `${START}
    uniform sampler2D picture;
    uniform vec2 size;
    uniform vec4 waves[${MOST_WAVES}];  // x, y, radius, width of the ring
    uniform vec2 forces[${MOST_WAVES}]; // pixels pushed outwards, and radians turned in the middle
    uniform vec4 heats[${MOST_HEATS}];  // left, top, width, height; strongest at the bottom
    uniform vec3 calm;                  // x, y, radius: where no heat shows
    uniform float time;
    uniform float split;                // pixels between red and blue
    vec4 pixel(vec2 place) { return texelFetch(picture, ivec2(clamp(floor(place), vec2(0.0), size - 1.0)), 0); }
    void main() {
      vec2 here = floor(at * size) + 0.5;
      vec2 from = here;
      for (int n = 0; n < ${MOST_WAVES}; ++n) {
        vec2 away = here - waves[n].xy;
        float far = max(length(away), 0.001);
        float ring = 1.0 - smoothstep(0.0, max(waves[n].w, 0.001), abs(far - waves[n].z));
        from -= away / far * forces[n].x * ring;
        if (forces[n].y != 0.0) {
          float angle = forces[n].y * (1.0 - smoothstep(0.0, max(waves[n].z, 0.001), far));
          from += mat2(cos(angle), sin(angle), -sin(angle), cos(angle)) * away - away;
        }
      }
      float heat = 0.0;
      for (int n = 0; n < ${MOST_HEATS}; ++n) {
        vec4 box = heats[n];
        if (box.z > 0.0 && here.y > box.y && here.y < box.y + box.w) {
          float inside = clamp(min(here.x - box.x, box.x + box.z - here.x) / 12.0, 0.0, 1.0);
          heat = max(heat, inside * (here.y - box.y) / box.w);
        }
      }
      heat *= smoothstep(calm.z * 0.7, max(calm.z, 0.001), distance(here, calm.xy));
      from.x += floor((sin(here.y * 0.42 + time * 6.0) + 0.6 * sin(here.y * 0.17 - time * 3.7)) * heat * 1.1 + 0.5);
      colour = vec4(pixel(from + vec2(split, 0.0)).r, pixel(from).g, pixel(from - vec2(split, 0.0)).b, 1.0);
    }`;

  // One half of a soft blur, across or down. What is darker than `least` gives no light.
  const BLUR = `${START}
    uniform sampler2D picture;
    uniform vec2 stride;
    uniform float level; // which smaller copy of the picture to read, so that no small spark is missed
    uniform float least;
    vec3 light(vec2 place) { return toLinear(max(textureLod(picture, place, level).rgb - least, 0.0) / (1.0 - least)); }
    void main() {
      vec3 sum = light(at) * 0.2270;
      sum += (light(at + stride) + light(at - stride)) * 0.1946;
      sum += (light(at + stride * 2.0) + light(at - stride * 2.0)) * 0.1216;
      sum += (light(at + stride * 3.0) + light(at - stride * 3.0)) * 0.0703;
      colour = vec4(toDisplay(sum), 1.0);
    }`;

  // The bent mine with its glow, and in front of it the display, which nothing bends.
  const JOINING = `${START}
    uniform sampler2D picture, around, front;
    uniform float glow;
    void main() {
      vec3 light = textureLod(picture, at, 0.0).rgb;
      if (glow > 0.0) {
        light = toDisplay(toLinear(light) + toLinear(texture(around, at).rgb) * glow);
      }
      vec4 over = texture(front, at);
      colour = vec4(over.rgb + light * (1.0 - over.a), 1.0);
    }`;

  const SHOWING = `${START}
    uniform sampler2D picture, around;
    uniform vec2 size;      // of the small picture
    uniform vec2 room;      // of the window, in its pixels
    uniform vec4 place;     // of the picture in it: left, top, width, height
    uniform bool softEdges; // between the pixels
    uniform bool monitor;
    uniform vec4 parts;     // lines, mask, curve, glow
    uniform vec2 shape;     // radius of the corners, width of the soft rim, in pixels of the picture
    uniform vec3 bars;

    // Soft edges blend every pixel into the next. Sharp ones are blended only where a pixel
    // of the window lies on two of the picture, by how much it covers of each.
    vec3 seen(vec2 part) {
      if (softEdges) {
        return textureLod(picture, part, 0.0).rgb;
      }
      vec2 covered = size / place.zw;
      vec2 end = part * size + covered * 0.5;
      vec2 border = floor(end + 0.0001);
      return textureLod(picture, (border - 0.5 + clamp((end - border) / covered, 0.0, 1.0)) / size, 0.0).rgb;
    }

    // How much light is left at this place of a line, from 0 to 1 over its height. The beam
    // is brightest in the middle, and bright parts of it are wider.
    float beam(float down, float bright, float strength) {
      float off = abs(down - 0.5) * 2.0;
      float width = mix(0.45, 0.8, sqrt(bright));
      return mix(1.0, exp(-off * off / (width * width)), strength);
    }
    // The mean over a whole line. The light is divided by it, so the picture stays as bright.
    float beamMean(float bright, float strength) {
      float sum = 0.0;
      for (int n = 0; n < 8; ++n) sum += beam((float(n) + 0.5) / 8.0, bright, strength);
      return sum / 8.0;
    }

    void main() {
      vec2 glass = (at * room - place.xy) / place.zw * 2.0 - 1.0;
      glass *= 1.0 + parts.z * ${BEND} * glass.yx * glass.yx;
      // How far inside the glass, in pixels of the window; its corners are quarters of a circle.
      float larger = place.w / size.y;
      vec2 beyond = (abs(glass) - 1.0) * place.zw * 0.5 + shape.x * larger;
      float edge = shape.x * larger - length(max(beyond, 0.0)) - min(max(beyond.x, beyond.y), 0.0);
      float inside = clamp((edge + 0.5) / max(1.0, shape.y * larger), 0.0, 1.0);
      if (shape.y > 0.0) inside *= inside * (3.0 - 2.0 * inside);
      vec2 part = glass * 0.5 + 0.5;
      vec3 shown = inside > 0.0 ? seen(part) : bars;
      if (!monitor || inside <= 0.0) {
        colour = vec4(mix(bars, shown, inside), 1.0);
        return;
      }
      vec3 light = toLinear(shown);
      // Lines lower than two pixels of the window cannot be drawn evenly, so they fade before that.
      float strength = parts.x * smoothstep(1.5, 3.0, place.w / size.y);
      float bright = max(light.r, max(light.g, light.b));
      float left = 0.0;
      for (int n = 0; n < 6; ++n) { // over the height of one pixel, so all lines look the same at any size
        left += beam(fract((part.y + ((float(n) + 0.5) / 6.0 - 0.5) / place.w) * size.y), bright, strength);
      }
      light *= left / 6.0 / beamMean(bright, strength);
      // Stripes of red, green and blue, each at least one pixel wide.
      float stripe = max(1.0, floor(room.y / 1080.0 + 0.5));
      int which = int(mod(floor(at.x * room.x / stripe), 3.0));
      light *= mix(vec3(1.0), 0.4 + 1.8 * vec3(which == 0, which == 1, which == 2), parts.y);
      light += toLinear(texture(around, part).rgb) * parts.w * 0.6;
      light /= 1.0 + parts.w * 0.3;
      light *= 1.0 - parts.z * 0.175 * dot(glass, glass); // the corners of the glass are darker
      colour = vec4(mix(bars, toDisplay(light), inside), 1.0);
    }`;

  // Puts a canvas with WebGL right over `below`, hidden until it is needed. Returns null
  // when the browser has no WebGL 2 or no graphics card for it, or:
  //   working      false for good once the browser has refused the picture, and for as long
  //                as the graphics card is away
  //   show(shot)   draws one picture and returns whether it could. A shot has
  //                  picture   the canvas with the small picture
  //                  front     a see-through canvas of the same size for what lies over it, or null
  //                  place     { left, top, width, height } in the window
  //                  old       what oldScreen() returns
  //                  soft      soft edges between the pixels
  //                  bars      [red, green, blue] from 0 to 1, around the picture
  //                  look      what is bent, or null: { waves: [{ x, y, radius, width, push,
  //                            twist }], heats: [{ x, y, width, height }], calm: { x, y,
  //                            radius }, time, split, glow }, all in pixels of the picture.
  //                            Only the first MOST_WAVES and MOST_HEATS count.
  //   hide()       shows the canvas below again
  function createGlass(below) {
    const canvas = document.createElement("canvas");
    const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, depth: false, failIfMajorPerformanceCaveat: true }); // the last: not when the processor has to do the work of a graphics card, which takes 3 to 5 times as long as the whole frame
    if (!gl) {
      return null;
    }
    // The canvas below keeps the focus, the mouse and its name for screen readers.
    canvas.style.cssText = "position: fixed; left: 0; top: 0; pointer-events: none";
    canvas.setAttribute("aria-hidden", "true");
    canvas.style.display = "none";
    below.after(canvas);

    let tools = null; // programs and textures; gone when the graphics card is taken away
    let refused = false;
    canvas.addEventListener("webglcontextlost", (event) => { event.preventDefault(); tools = null; hide(); }); // or it never comes back
    canvas.addEventListener("webglcontextrestored", () => { tools = prepare(); });
    tools = prepare();

    function prepare() {
      try {
        return {
          bending: program(BENDING), blur: program(BLUR), joining: program(JOINING), showing: program(SHOWING),
          picture: texture(gl.NEAREST), front: texture(gl.NEAREST), nothing: texture(gl.NEAREST, 1, 1),
          bent: target(gl.LINEAR_MIPMAP_NEAREST), joined: target(gl.LINEAR_MIPMAP_NEAREST),
          halves: [target(gl.LINEAR), target(gl.LINEAR)], quarters: [target(gl.LINEAR), target(gl.LINEAR)],
        };
      } catch (error) {
        refuse(error);
        return null;
      }
    }

    function refuse(error) {
      refused = true;
      hide();
      console.warn("The picture is shown without effects:", error.message);
    }

    function hide() {
      canvas.style.display = "none";
    }

    // Returns { use(values) }, which makes it the current program and sets its numbers. The
    // kind of each number is known from the shader itself.
    function program(source) {
      const made = gl.createProgram();
      for (const [kind, text] of [[gl.VERTEX_SHADER, CORNERS], [gl.FRAGMENT_SHADER, source]]) {
        const shader = gl.createShader(kind);
        gl.shaderSource(shader, text);
        gl.compileShader(shader);
        gl.attachShader(made, shader);
      }
      gl.linkProgram(made);
      if (!gl.getProgramParameter(made, gl.LINK_STATUS) && !gl.isContextLost()) {
        throw new Error(gl.getAttachedShaders(made).map((shader) => gl.getShaderInfoLog(shader)).join("") || gl.getProgramInfoLog(made));
      }
      const setters = { [gl.FLOAT]: "uniform1fv", [gl.FLOAT_VEC2]: "uniform2fv", [gl.FLOAT_VEC3]: "uniform3fv", [gl.FLOAT_VEC4]: "uniform4fv", [gl.BOOL]: "uniform1iv", [gl.SAMPLER_2D]: "uniform1i" };
      const uniforms = new Map();
      for (let index = 0; index < (gl.getProgramParameter(made, gl.ACTIVE_UNIFORMS) ?? 0); index += 1) {
        const { name, type } = gl.getActiveUniform(made, index);
        uniforms.set(name.replace("[0]", ""), { place: gl.getUniformLocation(made, name), setter: setters[type] });
      }
      return {
        use(values) {
          gl.useProgram(made);
          let unit = 0;
          for (const [name, value] of Object.entries(values)) {
            const uniform = uniforms.get(name);
            if (uniform?.setter === "uniform1i") {
              gl.activeTexture(gl.TEXTURE0 + unit);
              gl.bindTexture(gl.TEXTURE_2D, value.texture);
              gl.uniform1i(uniform.place, unit);
              unit += 1;
            } else if (uniform) {
              gl[uniform.setter](uniform.place, [value].flat());
            }
          }
        },
      };
    }

    function texture(smaller, width = 0, height = 0) {
      const made = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, made);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, smaller);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, smaller === gl.NEAREST ? gl.NEAREST : gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      if (width) { // see-through black
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      }
      return { texture: made, width, height, copies: smaller === gl.LINEAR_MIPMAP_NEAREST };
    }

    // A texture that can be drawn into.
    function target(smaller) {
      return { ...texture(smaller), buffer: gl.createFramebuffer() };
    }

    // Copies a canvas to the graphics card. Throws if the browser does not allow it.
    function upload(into, source) {
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, into.texture);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    }

    // Runs a program over all of `into`, or over the window if that is null.
    function draw(into, width, height, tool, values) {
      if (into && (into.width !== width || into.height !== height)) {
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, into.texture);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
        gl.bindFramebuffer(gl.FRAMEBUFFER, into.buffer);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, into.texture, 0);
        if (into.copies) {
          gl.generateMipmap(gl.TEXTURE_2D); // reading it without them gives black, even at full size
        }
        Object.assign(into, { width, height });
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, into?.buffer ?? null);
      gl.viewport(0, 0, width, height);
      tool.use({ ...values, turned: into ? 1 : -1 });
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    // Blurs `source` at one `part` of its size. Returns the texture with the result.
    function blurred(source, [first, second], part, least = 0) {
      const [width, height] = [Math.ceil(source.width / part), Math.ceil(source.height / part)];
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, source.texture);
      gl.generateMipmap(gl.TEXTURE_2D);
      draw(first, width, height, tools.blur, { picture: source, stride: [1 / width, 0], level: Math.log2(part), least });
      draw(second, width, height, tools.blur, { picture: first, stride: [0, 1 / height], level: 0, least: 0 });
      return second;
    }

    // The numbers of a list for the shader, with zeros for the places that are left.
    const packed = (things, most, numbers) => Array.from({ length: most }, (_, index) => numbers(things[index] ?? {}).map((number) => number ?? 0)).flat();

    function show({ picture, front, place, old, soft, bars, look }) {
      if (!tools || refused) {
        return false;
      }
      try {
        upload(tools.picture, picture);
        if (front) {
          upload(tools.front, front);
        }
      } catch (error) { // a picture from a file, and the browser keeps it to itself
        refuse(error);
        return false;
      }
      if (canvas.width !== below.width || canvas.height !== below.height) {
        canvas.width = below.width;
        canvas.height = below.height;
      }
      const size = [picture.width, picture.height];
      const { waves = [], heats = [], calm = { x: 0, y: 0, radius: 0 }, time = 0, split = 0, glow = 0 } = look ?? {};
      draw(tools.bent, ...size, tools.bending, {
        picture: tools.picture, size, time, split, calm: [calm.x, calm.y, calm.radius],
        waves: packed(waves, MOST_WAVES, ({ x, y, radius, width }) => [x, y, radius, width]),
        forces: packed(waves, MOST_WAVES, ({ push, twist }) => [push, twist]),
        heats: packed(heats, MOST_HEATS, ({ x, y, width, height }) => [x, y, width, height]),
      });
      const around = glow > 0 ? blurred(tools.bent, tools.quarters, 4, GLOWS_FROM) : tools.nothing;
      draw(tools.joined, ...size, tools.joining, { picture: tools.bent, around, front: front ? tools.front : tools.nothing, glow });
      const { lines, mask, curve, glow: halo, corner, rim } = old ?? { lines: 0, mask: 0, curve: 0, glow: 0, corner: 0, rim: 0 };
      draw(null, canvas.width, canvas.height, tools.showing, {
        around: old ? blurred(tools.joined, tools.halves, 2) : tools.nothing,
        picture: tools.joined, size, room: [canvas.width, canvas.height], place: [place.left, place.top, place.width, place.height],
        softEdges: soft ? 1 : 0, monitor: old ? 1 : 0, parts: [lines, mask, curve, halo], shape: [corner, rim], bars,
      });
      canvas.style.display = "block";
      return true;
    }

    return { get working() { return Boolean(tools) && !refused; }, show, hide };
  }

  Object.assign(PocketMiner, { MONITORS, TUBES, oldScreen, MOST_WAVES, MOST_HEATS, createGlass, throughGlass });
})();
