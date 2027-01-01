import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const seam = .28;
const depth = .61;
const width = 1.42;

// 用相同的超橢圓截面塑出上下殼，讓接縫兩邊有一致的輪廓。
function shell(lid: boolean) {
  const steps = 96;
  const positions: number[] = [];
  const indices: number[] = [];
  const ring = (y: number, w: number, d: number) => {
    const start = positions.length / 3;
    const curve = (n: number) => Math.sign(n) * Math.abs(n) ** .7;
    for (let i = 0; i < steps; i++) {
      const a = i * 2 * Math.PI / steps;
      positions.push(w * curve(Math.cos(a)), lid ? -y : y, d * curve(Math.sin(a)));
      if (!start) continue;
      const p = start + i, q = start + (i + 1) % steps;
      if (!lid) indices.push(p, q, p - steps, q, q - steps, p - steps);
      else indices.push(p, p - steps, q, q, p - steps, q - steps);
    }
  };
  const height = lid ? .73 : 1.29;
  ring(-height, 0, 0);
  for (let i = 0; i <= 20; i++) {
    const a = Math.PI / 2 * i / 20;
    ring(-height + .64 * (1 - Math.cos(a)), width - .69 * (1 - Math.sin(a)), .045 + .565 * Math.sin(a));
  }
  ring(-.05, width, depth);
  ring(-.021, width - .008, depth - .009);
  ring(-.012, width - .025, depth - .025);
  ring(-.012, width - .088, depth - .088);
  ring(-.04, width - .107, depth - .107);
  if (lid) {
    // 最後一圈沿中線分成左右兩半，各自往蓋內延伸成耳機槽。
    const rim = positions.length / 3 - steps;
    for (const side of [-1, 1]) {
      const edge: number[] = [];
      const start = side === 1 ? steps * .75 : steps * .25;
      for (let i = 0; i <= steps / 2; i++) edge.push(rim + (start + i) % steps);
      for (let i = 1; i < 24; i++) {
        edge.push(positions.length / 3);
        positions.push(0, .04, side * (depth - .107) * (1 - i / 12));
      }
      const angles = edge.map(i => Math.atan2(
        positions[3*i + 2] / .42, (positions[3*i] - side * .665) / .54,
      ));
      let previous = edge;
      for (let j = 0; j <= 16; j++) {
        const a = Math.PI / 2 * j / 16;
        const next = angles.map(t => {
          const x = side * .665 + .54 * Math.cos(a) * Math.cos(t);
          const z = .42 * Math.cos(a) * Math.sin(t);
          positions.push(x, .04 + .575 * Math.sin(a), z);
          return positions.length / 3 - 1;
        });
        for (let i = 0; i < edge.length; i++) {
          const k = (i + 1) % edge.length;
          indices.push(next[i], previous[i], next[k], next[k], previous[i], previous[k]);
        }
        previous = next;
      }
    }
  } else {
    ring(-.04, 0, 0);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function makeCase(logo: string, redraw: () => void) {
  const body = new THREE.Group();
  const hinge = new THREE.Group();
  hinge.position.set(0, seam, -.54);
  body.add(hinge);

  const white = new THREE.MeshStandardMaterial({ color: 0xf4f0ff, roughness: .18 });
  const metal = new THREE.MeshStandardMaterial({ color: 0xc3c3d2, metalness: .8, roughness: .29 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x0b0a17, roughness: .45 });
  const inset = new THREE.MeshStandardMaterial({ color: 0x9494ae, roughness: .44 });
  const light = new THREE.MeshBasicMaterial({ color: 0x36ed94 });
  const sphere = new THREE.SphereGeometry(1, 40, 24);

  function mesh(parent: THREE.Group, geometry: THREE.BufferGeometry, material: THREE.Material,
                x: number, y: number, z: number) {
    const part = new THREE.Mesh(geometry, material);
    part.position.set(x, y, z);
    parent.add(part);
    return part;
  }
  function oval(parent: THREE.Group, material: THREE.Material, x: number, y: number, z: number,
                rx: number, ry: number, rz: number) {
    const part = mesh(parent, sphere, material, x, y, z);
    part.scale.set(rx, ry, rz);
    return part;
  }

  mesh(body, shell(false), white, 0, seam, 0);
  mesh(hinge, shell(true), white, 0, 0, .54);
  mesh(body, new THREE.BoxGeometry(1.07, .16, .105), metal, 0, seam - .095, -.576);
  oval(body, metal, 0, -.34, -.608, .144, .144, .009);
  oval(body, white, 0, -.34, -.612, .129, .129, .009);
  oval(body, dark, 0, -1.01, 0, .21, .018, .075);
  oval(body, metal, 0, .112, depth, .046, .046, .012);
  oval(body, light, 0, .112, depth + .009, .032, .032, .009);

  // 讓褲袋上的標誌沿著盒身的弧度貼合。
  const texture = new THREE.TextureLoader().load(logo, redraw);
  texture.colorSpace = THREE.SRGBColorSpace;
  const print = new THREE.PlaneGeometry(1.15, .38, 32);
  const vertices = print.attributes.position;
  for (let i = 0; i < vertices.count; i++) {
    const u = Math.abs(vertices.getX(i) / width);
    vertices.setZ(i, depth * (1 - u ** (2 / .7)) ** .35);
  }
  mesh(body, print, new THREE.MeshBasicMaterial({ map: texture, transparent: true }), 0, -.23, .004);

  for (const side of [-1, 1]) {
    const x = side * .665;
    // 耳機座、短柄與左右對稱的入耳式耳機。
    oval(body, metal, x, seam - .039, 0, .51, .045, .43);
    oval(body, dark, x, seam - .025, 0, .45, .034, .38);
    const bud = new THREE.Group();
    body.add(bud);
    bud.position.set(x, .55, 0);
    bud.rotation.z = side * -.17;
    oval(bud, white, 0, 0, 0, .42, .365, .35);
    oval(bud, inset, -.35 * side, -.035, 0, .133, .206, .205);
    oval(bud, white, -.427 * side, -.05, 0, .135, .208, .212);
    oval(bud, dark, -.548 * side, -.05, 0, .02, .095, .102);
    oval(bud, dark, .075 * side, .184, .28, .153, .056, .04).rotation.x = -.54;
    oval(bud, dark, .35 * side, .093, -.15, .042, .115, .068).rotation.y = side * .53;
    oval(bud, white, .22 * side, -.17, .192, .148, .38, .142);
    oval(bud, dark, .217 * side, -.124, .33, .033, .034, .011);
  }
  return { body, hinge, light };
}

export function mountEarbuds(studio: HTMLElement) {
  const canvas = studio.querySelector('canvas')!;
  const toggle = studio.querySelector('button')!;
  const gl = canvas.getContext('webgl2', { antialias: true, alpha: true });
  if (!gl) return;
  const renderer = new THREE.WebGLRenderer({ canvas, context: gl, alpha: true, antialias: true });
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(27, 1, .1, 50);
  const room = new RoomEnvironment();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(room, .04, .1, 50, { size: 64 }).texture;
  room.dispose();
  pmrem.dispose();
  scene.environmentIntensity = .47;
  const key = new THREE.DirectionalLight(0xffefdf, 1.28);
  key.position.set(-4, 6, 4);
  const rim = new THREE.DirectionalLight(0x9990ff, 1.95);
  rim.position.set(4, 2, -3);
  scene.add(key, rim, new THREE.HemisphereLight(0xc4caff, 0x5244c1, .47));

  const { body, hinge, light } = makeCase(studio.dataset.logo!, schedule);
  scene.add(body);
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let visible = false, frame = 0, last = 0;
  let yaw = -.42, pitch = .31, speed = 0;
  let open = true, angle = 1, idle = true;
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
    const target = Number(open);
    angle = motion.matches ? target : THREE.MathUtils.damp(angle, target, 11, dt);
    if (Math.abs(angle - target) < .001) angle = target;
    hinge.rotation.x = -1.96 * angle;
    const float = idle && !motion.matches;
    const wave = float ? Math.sin(now * .0009) : 0;
    body.rotation.set(pitch, yaw + .3 * wave, -.085, 'XYZ');
    body.position.y = .075 * angle + wave * .035;
    renderer.render(scene, camera);
    if (float || Math.abs(speed) > .01 || angle !== target) schedule();
  }
  new ResizeObserver(() => {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.position.z = Math.max(8.25, 7.8 / camera.aspect);
    camera.updateProjectionMatrix();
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

  function rotate(dx: number, dy: number) {
    if (idle) yaw = body.rotation.y;
    idle = false;
    yaw += dx;
    pitch = THREE.MathUtils.clamp(pitch + dy, -1.5, 1.5);
    schedule();
  }
  canvas.addEventListener('pointerdown', event => {
    if (pointer || event.button !== 0) return;
    canvas.setPointerCapture(event.pointerId);
    pointer = { id: event.pointerId, x: event.clientX, y: event.clientY };
    speed = 0;
    rotate(0, 0);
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
      case 'Home': yaw = -.42; pitch = .31; idle = true; schedule(); break;
      default: return;
    }
    event.preventDefault();
  });
  toggle.addEventListener('click', () => {
    open = !open;
    light.color.setHex(open ? 0x36ed94 : 0xffa526);
    toggle.textContent = open ? '闔蓋' : '開蓋';
    toggle.setAttribute('aria-expanded', String(open));
    schedule();
  });
  studio.classList.add('ready');
}
