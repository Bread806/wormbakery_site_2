import fragmentSource from './nengan-sky.frag.glsl?raw';

const vertexSource = `#version 300 es
void main() {
  vec2 corner = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(corner * 2.0 - 1.0, 0.0, 1.0);
}`;

function compileShader(gl: WebGL2RenderingContext, type: number, source: string) {
  const shader = gl.createShader(type);
  if (!shader) throw new Error('Could not create the sky shader');
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const message = gl.getShaderInfoLog(shader);
    gl.deleteShader(shader);
    throw new Error(message ?? 'Could not compile the sky shader');
  }
  return shader;
}

function createProgram(gl: WebGL2RenderingContext) {
  const program = gl.createProgram();
  if (!program) throw new Error('Could not create the sky program');
  const shaders: WebGLShader[] = [];
  try {
    shaders.push(compileShader(gl, gl.VERTEX_SHADER, vertexSource));
    shaders.push(compileShader(gl, gl.FRAGMENT_SHADER, fragmentSource));
    shaders.forEach((shader) => gl.attachShader(program, shader));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      throw new Error(gl.getProgramInfoLog(program) ?? 'Could not link the sky program');
    }
    shaders.forEach((shader) => gl.detachShader(program, shader));
    return program;
  } catch (error) {
    gl.deleteProgram(program);
    throw error;
  } finally {
    shaders.forEach((shader) => gl.deleteShader(shader));
  }
}

function createRenderer(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext('webgl2', {
    alpha: false,
    antialias: false,
    depth: false,
    stencil: false,
    powerPreference: 'low-power',
    failIfMajorPerformanceCaveat: true,
  });
  if (!gl) return null;

  const program = createProgram(gl);
  const resolution = gl.getUniformLocation(program, 'uResolution');
  const light = gl.getUniformLocation(program, 'uLight');
  const lightStrength = gl.getUniformLocation(program, 'uLightStrength');
  const sectionLight = gl.getUniformLocation(program, 'uSectionLight');
  const time = gl.getUniformLocation(program, 'uTime');
  const quality = gl.getUniformLocation(program, 'uQuality');
  gl.useProgram(program);

  return {
    resize(width: number, height: number, tier: number) {
      canvas.width = width;
      canvas.height = height;
      gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
      gl.uniform2f(resolution, gl.drawingBufferWidth, gl.drawingBufferHeight);
      gl.uniform1i(quality, tier);
    },
    draw(x: number, y: number, strength: number, section: number, seconds: number) {
      gl.uniform2f(light, x, y);
      gl.uniform1f(lightStrength, strength);
      gl.uniform1f(sectionLight, section);
      gl.uniform1f(time, seconds);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    dispose() {
      gl.deleteProgram(program);
    },
  };
}

const tiers = [
  { scale: 0.56, maxPixels: 440_000 },
  { scale: 0.43, maxPixels: 280_000 },
  { scale: 0.44, maxPixels: 190_000 },
];

const clamp = (value: number) => Math.max(0, Math.min(1, value));

export function mountNenganSky(canvas: HTMLCanvasElement, hero: HTMLElement) {
  const events = new AbortController();
  const options = { signal: events.signal, passive: true };
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const mobile = matchMedia('(pointer: coarse), (max-width: 767px)');
  let renderer: ReturnType<typeof createRenderer> = null;
  let unavailable = false;
  let contextLost = false;
  let tier = mobile.matches ? 2 : 0;
  let frame = 0;
  let previousFrame = 0;
  let previousDraw = 0;
  let nextDraw = 0;
  let elapsedTime = 0;
  let sampleMs = 0;
  let sampleFrames = 0;
  let slowWindows = 0;
  let needsResize = true;
  let needsSection = true;
  let viewportWidth = Math.max(1, canvas.clientWidth);
  let viewportHeight = Math.max(1, canvas.clientHeight);
  let section = 1;
  let targetSection = 1;
  let targetX = 0.7;
  let targetY = 0.65;
  let x = targetX;
  let y = targetY;
  let strength = 0;
  let hovering = false;
  let tapUntil = 0;
  let touch: { id: number; x: number; y: number; time: number } | null = null;

  function resetPointer() {
    hovering = false;
    tapUntil = 0;
    touch = null;
  }

  function updatePointer(event: PointerEvent) {
    targetX = clamp(event.clientX / viewportWidth);
    targetY = 1 - clamp(event.clientY / viewportHeight);
  }

  function updateQuality(milliseconds: number) {
    if (tier >= 2 || milliseconds === 0) return;
    sampleMs += milliseconds;
    sampleFrames++;
    if (sampleMs < 1000) return;
    slowWindows = sampleMs / sampleFrames > 20.5 ? slowWindows + 1 : 0;
    sampleMs = 0;
    sampleFrames = 0;
    if (slowWindows >= 2) {
      tier++;
      slowWindows = 0;
      needsResize = true;
    }
  }

  function animate(now: number) {
    frame = 0;
    if (!renderer || contextLost || document.hidden || reducedMotion.matches) return;
    updateQuality(previousFrame ? now - previousFrame : 0);
    previousFrame = now;
    const interval = 1000 / (mobile.matches ? 30 : 60);
    if (needsResize || now >= nextDraw - 1) {
      const dt = previousDraw ? Math.min((now - previousDraw) / 1000, 0.05) : 1 / 60;
      previousDraw = now;
      nextDraw = nextDraw > now - interval ? nextDraw + interval : now + interval;
      elapsedTime += dt;
      if (needsResize) {
        viewportWidth = Math.max(1, canvas.clientWidth);
        viewportHeight = Math.max(1, canvas.clientHeight);
        const { scale, maxPixels } = tiers[tier];
        const ratio = Math.min(scale, Math.sqrt(maxPixels / (viewportWidth * viewportHeight)));
        renderer.resize(Math.max(1, Math.round(viewportWidth * ratio)), Math.max(1, Math.round(viewportHeight * ratio)), tier);
        needsResize = false;
      }
      if (needsSection) {
        const heroBottom = hero.getBoundingClientRect().bottom;
        targetSection = 0.48 + 0.52 * clamp((heroBottom - 64) / (viewportHeight * 0.65));
        needsSection = false;
      }
      const active = hovering || now < tapUntil;
      const follow = 1 - Math.exp(-dt * 11);
      x += (targetX - x) * follow;
      y += (targetY - y) * follow;
      strength += (Number(active) - strength) * (1 - Math.exp(-dt * (active ? 7 : 3)));
      section += (targetSection - section) * follow;
      renderer.draw(x, y, strength, section, elapsedTime);
      if (!canvas.hasAttribute('data-rendering')) canvas.setAttribute('data-rendering', '');
    }
    frame = requestAnimationFrame(animate);
  }

  function stop() {
    cancelAnimationFrame(frame);
    frame = 0;
    previousFrame = 0;
    previousDraw = 0;
    nextDraw = 0;
    sampleMs = 0;
    sampleFrames = 0;
    slowWindows = 0;
  }

  function sync() {
    if (reducedMotion.matches) canvas.removeAttribute('data-rendering');
    if (document.hidden || reducedMotion.matches || contextLost) {
      resetPointer();
      stop();
      return;
    }
    if (unavailable || frame) return;
    if (!renderer) {
      try {
        renderer = createRenderer(canvas);
      } catch (error) {
        console.warn('Unable to render the Nengan sky', error);
      }
      unavailable = !renderer;
    }
    if (renderer) frame = requestAnimationFrame(animate);
  }

  window.addEventListener('pointermove', (event) => {
    if (event.pointerType === 'touch') {
      if (touch?.id === event.pointerId && Math.hypot(event.clientX - touch.x, event.clientY - touch.y) > 10) {
        touch = null;
      }
      return;
    }
    hovering = true;
    updatePointer(event);
  }, options);
  window.addEventListener('pointerout', (event) => {
    if (event.pointerType !== 'touch' && event.relatedTarget === null) resetPointer();
  }, options);
  window.addEventListener('blur', resetPointer, options);
  window.addEventListener('pointerdown', (event) => {
    if (event.pointerType === 'touch' && event.isPrimary) {
      touch = { id: event.pointerId, x: event.clientX, y: event.clientY, time: event.timeStamp };
    }
  }, options);
  window.addEventListener('pointerup', (event) => {
    if (touch?.id !== event.pointerId) return;
    if (event.timeStamp - touch.time < 400 && Math.hypot(event.clientX - touch.x, event.clientY - touch.y) <= 10) {
      hovering = false;
      updatePointer(event);
      tapUntil = performance.now() + 1250;
    }
    touch = null;
  }, options);
  window.addEventListener('pointercancel', resetPointer, options);
  window.addEventListener('scroll', () => { needsSection = true; }, options);
  window.addEventListener('pagehide', stop, options);
  window.addEventListener('pageshow', sync, options);
  document.addEventListener('visibilitychange', sync, options);
  reducedMotion.addEventListener('change', sync, options);
  mobile.addEventListener('change', () => {
    tier = mobile.matches ? 2 : 0;
    sampleMs = 0;
    sampleFrames = 0;
    slowWindows = 0;
    needsResize = true;
  }, options);
  canvas.addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
    contextLost = true;
    renderer = null;
    canvas.removeAttribute('data-rendering');
    resetPointer();
    stop();
  }, { signal: events.signal });
  canvas.addEventListener('webglcontextrestored', () => {
    contextLost = false;
    unavailable = false;
    needsResize = true;
    sync();
  }, options);

  const observer = new ResizeObserver(() => {
    needsResize = true;
    needsSection = true;
  });
  observer.observe(canvas);
  observer.observe(hero);
  sync();

  return () => {
    stop();
    events.abort();
    observer.disconnect();
    renderer?.dispose();
    canvas.removeAttribute('data-rendering');
  };
}
