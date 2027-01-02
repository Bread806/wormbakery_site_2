import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { createAirPods } from './airpods-pro';

export function mountEarbuds(studio: HTMLElement, gl: WebGL2RenderingContext, model: ReturnType<typeof createAirPods>) {
  const canvas = studio.querySelector('canvas')!;
  const toggle = studio.querySelector<HTMLButtonElement>('.lid')!;
  const port = studio.querySelector<HTMLButtonElement>('.port')!;
  const renderer = new THREE.WebGLRenderer({ canvas, context: gl, alpha: true, antialias: true });
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-40, 40, 40, -40, 1, 400);
  camera.position.z = 180;
  const room = new RoomEnvironment();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(room, .04, .1, 50, { size: 128 }).texture;
  room.dispose();
  pmrem.dispose();
  scene.environmentIntensity = .54;
  const key = new THREE.DirectionalLight(0xfffaff, 1.06);
  key.position.set(-4, 6, 4);
  const rim = new THREE.DirectionalLight(0xdde3ff, 1.52);
  rim.position.set(4, 2, -3);
  scene.add(key, rim, new THREE.HemisphereLight(0xf2f4ff, 0x989aba, .41));

  const orbit = new THREE.Group();
  const { body, hinge, pair, light } = model;
  orbit.add(body);
  scene.add(orbit);
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const home = { yaw: -.08, pitch: .085 };
  let visible = false, frame = 0, last = 0, aspect = 1;
  let yaw = home.yaw, pitch = home.pitch, speed = 0;
  let open = true, progress = 1, idle = true;
  let inspecting = false, closeUp = 0;
  let pointer: { id: number; x: number; y: number } | null = null;

  function schedule() {
    if (!frame && visible && !document.hidden) frame = requestAnimationFrame(render);
  }

  function render(now: number) {
    frame = 0;
    const dt = Math.min((now - last) / 1000, .05);
    last = now;
    if (motion.matches) speed = 0;
    if (!pointer) yaw += speed * dt;
    speed *= Math.exp(-5 * dt);

    // 闔蓋前先讓短柄對準充電座落下，開蓋時反向播放。
    const step = motion.matches ? 1 : dt / .88;
    const showBuds = open && !inspecting;
    const canOpen = showBuds && (motion.matches || closeUp < .5);
    progress = THREE.MathUtils.clamp(progress + (canOpen ? step : -step), 0, 1);
    const lid = THREE.MathUtils.smootherstep(progress, 0, .49);
    const lift = THREE.MathUtils.smootherstep(progress, .46, 1);
    hinge.rotation.x = -1.87 * lid;
    pair.position.y = 3 + 32.5 * lift;
    pair.position.z = 3 * lift;
    const twist = .66 * (1 - THREE.MathUtils.smoothstep(lift, .28, .9));
    for (const bud of pair.children) bud.rotation.y = -Math.sign(bud.position.x) * twist;
    body.position.y = 7.4 - 7.4 * lid - 7.6 * lift;

    if (!inspecting || progress < .5) {
      closeUp = THREE.MathUtils.clamp(closeUp + (inspecting ? 1 : -1) * step * 1.85, 0, 1);
    }
    const zoom = THREE.MathUtils.smootherstep(closeUp, 0, 1);
    const float = idle && !motion.matches && !inspecting;
    const wave = float ? Math.sin(now * .00084) : 0;
    const mix = THREE.MathUtils.lerp;
    const frontYaw = THREE.MathUtils.euclideanModulo(yaw + Math.PI, 2 * Math.PI) - Math.PI;
    orbit.rotation.set(mix(pitch, -Math.PI / 2 + .055, zoom), mix(frontYaw + .22 * wave, 0, zoom), 0, 'XYZ');
    orbit.position.y = .55 * wave + 1.25 * zoom;

    const tilt = Math.max(0, Math.abs(Math.sin(2 * pitch)) - .2);
    const extra = tilt * (9 + 15 * Math.abs(Math.sin(yaw)));
    const normal = Math.max(54 + 10 * lid + 18 * lift + extra, (68 + 6 * lid) / aspect);
    const height = mix(normal, Math.max(28, 36 / aspect), zoom);
    camera.left = -(camera.right = height * aspect / 2);
    camera.bottom = -(camera.top = height / 2);
    camera.updateProjectionMatrix();
    renderer.render(scene, camera);
    if (float || Math.abs(speed) > .01 || progress !== Number(showBuds) || closeUp !== Number(inspecting)) schedule();
  }

  new ResizeObserver(() => {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    aspect = w / h;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.setSize(w, h, false);
    schedule();
  }).observe(canvas);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible) schedule();
  }).observe(canvas);
  document.addEventListener('visibilitychange', schedule);
  motion.addEventListener('change', schedule);
  canvas.addEventListener('webglcontextlost', () => studio.classList.remove('ready'));
  canvas.addEventListener('webglcontextrestored', () => {
    studio.classList.add('ready');
    schedule();
  });

  function inspectPort(on: boolean) {
    inspecting = on;
    speed = 0;
    toggle.hidden = on;
    port.textContent = on ? '返回' : 'USB-C';
    port.setAttribute('aria-label', on ? '返回耳機視角' : '查看底部 USB-C 充電孔');
    schedule();
  }
  port.addEventListener('click', () => inspectPort(!inspecting));
  studio.closest('#character')!.querySelector('dialog')!.addEventListener('close', () => {
    if (inspecting) inspectPort(false);
  });

  function rotate(dx: number, dy: number) {
    if (idle || inspecting) yaw = orbit.rotation.y;
    if (inspecting) {
      pitch = orbit.rotation.x;
      inspectPort(false);
    }
    idle = false;
    yaw += dx;
    pitch = THREE.MathUtils.clamp(pitch + dy, -Math.PI / 2, Math.PI / 2);
    schedule();
  }
  canvas.addEventListener('pointerdown', event => {
    if (pointer || event.button !== 0) return;
    canvas.setPointerCapture(event.pointerId);
    pointer = { id: event.pointerId, x: event.clientX, y: event.clientY };
    speed = 0;
  });
  canvas.addEventListener('pointermove', event => {
    if (event.pointerId !== pointer?.id) return;
    const delta = (event.clientX - pointer.x) * 6 / canvas.clientWidth;
    rotate(delta, (event.clientY - pointer.y) * 4 / canvas.clientHeight);
    speed = THREE.MathUtils.clamp(delta * 24, -3, 3);
    pointer.x = event.clientX;
    pointer.y = event.clientY;
  });
  canvas.addEventListener('lostpointercapture', () => { pointer = null; });
  canvas.addEventListener('keydown', event => {
    speed = 0;
    switch (event.key) {
      case 'ArrowLeft': rotate(-.25, 0); break;
      case 'ArrowRight': rotate(.25, 0); break;
      case 'ArrowUp': rotate(0, -.18); break;
      case 'ArrowDown': rotate(0, .18); break;
      case 'Home': yaw = home.yaw; pitch = home.pitch; idle = true; inspectPort(false); break;
      default: return;
    }
    event.preventDefault();
  });
  toggle.addEventListener('click', () => {
    if (inspecting) inspectPort(false);
    open = !open;
    light.color.setHex(open ? 0x36ed94 : 0xffa526);
    toggle.textContent = open ? '闔蓋' : '開蓋';
    toggle.setAttribute('aria-expanded', String(open));
    schedule();
  });
  studio.classList.add('ready');
}
