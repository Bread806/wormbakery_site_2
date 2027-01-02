import * as THREE from 'three';

// 尺寸單位為 mm。盒身接縫在 y = 0，正面朝 +z。
const halfWidth = 30.3;
const halfDepth = 10.85;
const baseHeight = 30;
const lidHeight = 15.2;
const pivot = 9.8;
const sides = [-1, 1] as const;
const circle = Math.PI * 2;
const at = (n: number, fn: (t: number) => THREE.Vector2) =>
  Array.from({ length: n }, (_, i) => fn(i / n));

type Loop = THREE.Vector2[];
type Section = [height: number, outline: Loop, shade?: number];

function ellipse(rx: number, rz: number, x = 0, z = 0) {
  return at(64, t => new THREE.Vector2(x + rx * Math.cos(t * circle), z + rz * Math.sin(t * circle)));
}

function rounded(rx: number, rz: number) {
  const points: Loop = [];
  for (const side of [1, -1]) {
    const x = rx - rz;
    for (let i = -16; i <= 16; i++) {
      const a = i * Math.PI / 32;
      points.push(new THREE.Vector2(side * (x + rz * Math.cos(a)), side * rz * Math.sin(a)));
    }
    // 直邊也細分，投射到彎曲的耳機表面時才不會穿入外殼。
    for (let i = 1; i < 32; i++) points.push(new THREE.Vector2(side * x * (1 - i / 16), side * rz));
  }
  return points;
}

function geometry(points: number[], indices: number[], shades: number[] = []) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  if (shades.length) g.setAttribute('color', new THREE.Float32BufferAttribute(shades, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

// 連接相同點數的截面。陰影係數讓凹槽內側、耳塞內壁有逐漸變暗的遮蔽感。
function loft(sections: Section[], reverse = false) {
  const positions: number[] = [], colors: number[] = [], triangles: number[] = [];
  const count = sections[0][1].length;
  sections.forEach(([y, loop, shade = 1], row) => {
    loop.forEach(({ x, y: z }, i) => {
      positions.push(x, y, z);
      colors.push(shade, shade, shade);
      if (!row) return;
      const p = row * count + i, q = row * count + (i + 1) % count;
      triangles.push(p - count, p, q - count, q - count, p, q);
    });
  });
  return geometry(positions, reverse ? triangles.reverse() : triangles, colors);
}

// 外殼底板與充電座確實開孔，從斜角也能看到孔內結構。
function panel(outline: Loop, holes: Loop[], y: number, up: boolean) {
  const faces = THREE.ShapeUtils.triangulateShape(outline, holes).flat();
  const positions = [outline, ...holes].flat().flatMap(p => [p.x, y, p.y]);
  return geometry(positions, up ? faces.reverse() : faces);
}

function add(parent: THREE.Object3D, shape: THREE.BufferGeometry, material: THREE.Material,
             x = 0, y = 0, z = 0) {
  const part = new THREE.Mesh(shape, material);
  part.position.set(x, y, z);
  parent.add(part);
  return part;
}

function finish(color: number, roughness: number, metalness = 0, vertexColors = false) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness, vertexColors });
}

const glaze = finish(0xf5f6fb, .22, 0, true);
const white = finish(0xf5f6fb, .22);
const silicone = finish(0xf3f2f7, .68, 0, true);
const chrome = finish(0xe4e4ec, .22, .87, true);
const aluminum = finish(0xb0b2ba, .4, .55);
const charcoal = finish(0x121318, .54);
const meshBlack = finish(0x101116, .68, .08, true);
const contact = finish(0xedba69, .34, .67);

function makeShell(parent: THREE.Group, lid: boolean) {
  const h = lid ? lidHeight : baseHeight;
  const sign = lid ? 1 : -1;
  const rings: Section[] = [];
  const bottom = rounded(17.5, 2.55);
  rings.push([h * sign, bottom]);
  for (let i = 1; i <= 32; i++) {
    const a = i * Math.PI / 64;
    const x = 17.5 + (halfWidth - 17.5) * Math.sin(a);
    const z = 2.55 + (halfDepth - 2.55) * Math.sin(a);
    rings.push([sign * (h - 12.4 * (1 - Math.cos(a))), rounded(x, z)]);
  }
  // 盒身正面的開蓋凹口在兩端漸淺，收進接縫下方。
  function lip(x: number, z: number, indent: number) {
    const loop = rounded(x, z);
    if (!lid) {
      for (const p of loop) {
        if (p.y > 0) p.y -= indent * (1 - THREE.MathUtils.smoothstep(Math.abs(p.x), 11.6, 14.6));
      }
    }
    return loop;
  }
  const rim = rounded(29.2, 9.75);
  if (!lid) rings.push(
    [-1.78, rounded(halfWidth, halfDepth)],
    [-1.53, lip(halfWidth, halfDepth, .12)],
    [-1.18, lip(halfWidth, halfDepth, .44)],
  );
  rings.push(
    [sign * .62, lip(halfWidth, halfDepth, .64)],
    [sign * .23, lip(30.24, 10.79, .62)],
    [sign * .11, lip(30.04, 10.59, .48), .74],
    [sign * .11, rounded(29.44, 9.99), .87],
    [sign * .24, rim, .8],
  );
  add(parent, loft(rings, lid), glaze);
  if (lid) add(parent, panel(bottom, [], h, true), white);
  else makeBase(parent, bottom);

  const openings = sides.map(side => ellipse(12.45, 8.88, side * 14.38));
  add(parent, panel(rim, openings, sign * .24, !lid), white);
  for (const side of sides) {
    const well: Section[] = [];
    for (let i = 0; i <= 24; i++) {
      const a = i * Math.PI / 48;
      const c = Math.cos(a), s = Math.sin(a);
      const y = sign * (.24 + (lid ? 12.7 : 7.4) * s);
      const x = side * (14.38 + (lid ? .8 : 1.95) * s);
      const rx = lid ? 12.45 * c : 3.32 + 9.13 * c;
      const rz = lid ? 8.88 * c : 3.18 + 5.7 * c;
      well.push([y, ellipse(rx, rz, x), 1 - .54 * s]);
    }
    if (!lid) {
      well.push([-8, ellipse(3.22, 3.05, side * 16.33), .25],
                [-22, ellipse(3.12, 2.95, side * 16.33), .06],
                [-22.1, ellipse(0, 0, side * 16.33), .03]);
    }
    add(parent, loft(well, lid), glaze);
  }
}

function makeBase(parent: THREE.Group, bottom: Loop) {
  const port = rounded(4.86, 1.98);
  const speakerX = [-10.8, 7.75, 10.8, 13.85];
  const holes = speakerX.map(x => ellipse(.81, .81, x));
  const y = -baseHeight;
  add(parent, panel(bottom, [port, ...holes], y, false), white);
  for (const x of speakerX) {
    add(parent, loft([
      [0, ellipse(.81, .81)], [.16, ellipse(.73, .73), .47],
      [.75, ellipse(.68, .68), .12], [.76, ellipse(0, 0), .05],
    ], true), meshBlack, x, y);
  }

  // USB-C 金屬外框、內壁、中央舌片與上下兩排接點。
  add(parent, loft([
    [0, port], [-.055, rounded(4.73, 1.85)], [-.055, rounded(4.42, 1.54)],
    [.12, rounded(4.32, 1.44), .56], [.7, rounded(4.32, 1.44), .18],
  ], true), chrome, 0, y);
  add(parent, loft([
    [.7, rounded(4.32, 1.44)], [5.8, rounded(4.24, 1.4)], [5.81, rounded(0, 0)],
  ], true), meshBlack, 0, y);
  add(parent, loft([
    [.55, rounded(0, 0)], [.55, rounded(3.15, .29)], [.66, rounded(3.28, .39)],
    [5.8, rounded(3.28, .39)],
  ]), meshBlack, 0, y);
  const pins = new THREE.InstancedMesh(new THREE.BoxGeometry(.22, 3.5, .04), contact, 24);
  for (let i = 0; i < 24; i++) {
    pins.setMatrixAt(i, new THREE.Matrix4().makeTranslation((i % 12 - 5.5) * .5, y + 3.03, i < 12 ? .39 : -.39));
  }
  parent.add(pins);
}

function caseHardware(body: THREE.Group, hinge: THREE.Group) {
  // 背面的配對鈕與三段式鉸鏈。
  const button = add(body, loft([
    [0, ellipse(3.7, 3.7), .25], [.035, ellipse(3.52, 3.52), .4],
    [.085, ellipse(3.38, 3.38)], [.085, ellipse(0, 0)],
  ]), glaze, 0, -12.1, -halfDepth);
  button.rotation.x = -Math.PI / 2;
  add(body, new THREE.BoxGeometry(26.1, 3.1, 1.5), aluminum, 0, -1.65, -10.18);
  add(body, new THREE.BoxGeometry(26.1, 1.35, 2.2), aluminum, 0, -.12, -9.38);
  for (const side of sides) {
    add(body, new THREE.CylinderGeometry(1.16, 1.16, 5.18, 32), aluminum, side * 10.45, 0, -pivot).rotation.z = Math.PI / 2;
  }
  add(hinge, new THREE.CylinderGeometry(1.15, 1.15, 15.45, 32), aluminum).rotation.z = Math.PI / 2;

  // 側邊掛繩孔。
  const lanyard = add(body, loft([
    [-.28, rounded(5.38, 2.07)], [0, rounded(5.2, 1.98)],
    [.06, rounded(5.03, 1.84)], [.06, rounded(0, 0)],
  ]), chrome, halfWidth, -8.5);
  lanyard.rotation.z = -Math.PI / 2;
  for (const side of sides) {
    add(lanyard, panel(ellipse(1.45, 1.32), [], .08, true), charcoal, side * 2.98);
  }

  const light = new THREE.MeshBasicMaterial({ color: 0x38f790 });
  add(body, panel(ellipse(.43, .43), [], 0, true), light, 0, -7.55, halfDepth + .014).rotation.x = Math.PI / 2;
  return light;
}

function makeTip() {
  // 耳塞外側沿口反折，接著收進聲道；消光矽膠與亮面外殼分開處理。
  const profile = [
    [7.9, 3.4], [8.15, 4.9], [8.4, 5.97], [8.74, 6.3], [9.35, 6.44],
    [10.4, 6.39], [11.4, 6.21], [12.45, 5.93], [13.35, 5.54],
    [14.1, 5.04], [14.62, 4.44], [14.87, 3.96], [14.92, 3.55],
    [14.85, 3.19, .9], [14.56, 2.97, .78], [14.05, 2.84, .58],
    [13, 2.72, .38], [11.8, 2.68, .22], [10.3, 2.6, .12], [10.28, 0, .06],
  ];
  return loft(profile.map(([y, r, shade]) => [y, ellipse(r, r * .94), shade]));
}

const headRadii = new THREE.Vector3(9.58, 8.12, 8.05);

// 通氣孔貼合耳機的橢球表面。
function vent(x: number, y: number, rx: number, ry: number, front: boolean) {
  const rings: Section[] = [];
  for (let i = 0; i <= 10; i++) {
    const scale = 1 - i / 10;
    rings.push([0, rounded(rx * scale, ry * scale), i === 0 ? .36 : 1]);
  }
  const g = loft(rings, !front);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const u = x + p.getX(i), v = y - p.getZ(i);
    const z = headRadii.z * Math.sqrt(1 - (u / headRadii.x) ** 2 - (v / headRadii.y) ** 2);
    p.setXYZ(i, u, v, (front ? 1 : -1) * (z + .035));
  }
  g.computeVertexNormals();
  return g;
}

function stemLabel(letter: 'L' | 'R') {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.font = '104px Arial';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#97979f';
  ctx.fillText(letter, 64, 68);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false });
}

function makeBud(side: number) {
  const bud = new THREE.Group();
  const head = new THREE.Group();
  bud.add(head);
  head.rotation.z = side * .49;
  add(head, new THREE.SphereGeometry(1, 64, 48), white).scale.copy(headRadii);
  add(head, vent(side * 2.6, 1.28, 2.68, 1.38, true), meshBlack);
  add(head, vent(-side * 2.85, -.15, 3.33, 1.76, false), meshBlack);
  const tip = add(head, makeTip(), silicone);
  tip.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(-side * .81, -.03, .59).normalize());

  add(bud, loft([
    [-21.03, ellipse(2.48, 2.41), .39], [-20.87, ellipse(2.63, 2.56)],
    [-20.55, ellipse(2.71, 2.62)], [-8.1, ellipse(2.76, 2.69)],
    [-7.65, ellipse(2.84, 2.76)], [-7.27, ellipse(3.04, 2.98)],
    [-6.85, ellipse(3.45, 3.38)], [-5.94, ellipse(3.5, 3.46)],
  ]), glaze);
  add(bud, loft([
    [-22.34, ellipse(0, 0)], [-22.33, ellipse(1.52, 1.44)], [-22.14, ellipse(2, 1.91)],
    [-21.87, ellipse(2.32, 2.21)], [-21.47, ellipse(2.48, 2.41)], [-21, ellipse(2.48, 2.41)],
  ]), chrome);
  add(bud, panel(rounded(1.14, .34), [], -22.35, false), charcoal);
  add(bud, new THREE.PlaneGeometry(3.64, 3.64), stemLabel(side < 0 ? 'L' : 'R'), 0, -17.55, 2.68);
  return bud;
}

export function createAirPods() {
  const body = new THREE.Group();
  const hinge = new THREE.Group();
  hinge.position.z = -pivot;
  body.add(hinge);
  const lid = new THREE.Group();
  lid.position.z = pivot;
  hinge.add(lid);
  makeShell(body, false);
  makeShell(lid, true);
  const light = caseHardware(body, hinge);
  const pair = new THREE.Group();
  for (const side of sides) {
    const bud = makeBud(side);
    bud.position.x = side * 16.33;
    pair.add(bud);
  }
  body.add(pair);
  return { body, hinge, pair, light };
}
