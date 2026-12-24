export function createFlower(canvas: HTMLCanvasElement | null) {
  const ctx = canvas?.getContext('2d');
  const scene = canvas?.parentElement;
  if (!ctx || !scene) return () => {};

  const ink = '#3021a8';
  const random = Math.random;
  const points: { x: number; y: number; color: string; seed: number; phase: number }[] = [];
  function dot(x: number, y: number, color: string) {
    points.push({ x, y, color, seed: random(), phase: random() * 6.28 });
  }

  type Point = [number, number];
  // 沿曲線法線取樣，讓花瓣的亮面、摺痕和背光面隨彎曲方向改變。
  function ribbon(a: Point, b: Point, c: Point, width: number, colors: string[]) {
    const count = Math.ceil((Math.hypot(b[0]-a[0], b[1]-a[1]) + Math.hypot(c[0]-b[0], c[1]-b[1])) * 1.5);
    for (let i = 0; i <= count; i++) {
      const t = i / count;
      const u = 1 - t;
      const angle = Math.atan2(u*(b[1]-a[1]) + t*(c[1]-b[1]), u*(b[0]-a[0]) + t*(c[0]-b[0]));
      const x = u*u*a[0] + 2*u*t*b[0] + t*t*c[0];
      const y = u*u*a[1] + 2*u*t*b[1] + t*t*c[1];
      const radius = width * (.16 + .84 * Math.sqrt(Math.sin(Math.PI*t)));
      for (let d = -radius; d <= radius; d += 1.1) {
        const shade = .5 + .34*d/radius + .15*Math.sin(angle) + .18*(random()-.5);
        const index = Math.max(0, Math.min(colors.length-1, Math.floor(shade*colors.length)));
        dot(x - d*Math.sin(angle), y + d*Math.cos(angle), colors[index]);
      }
    }
  }

  const bark = ['#d9a479', '#98614e', '#663d4b', '#422c46'];
  ribbon([972, 261], [895, 172], [750, 144], 6, bark);
  ribbon([895, 198], [873, 137], [885, 65], 3, bark);
  ribbon([851, 176], [805, 142], [779, 78], 2, bark);
  ribbon([874, 187], [837, 202], [787, 238], 2, bark);
  ribbon([924, 220], [926, 161], [956, 120], 2, bark);
  ribbon([880, 124], [911, 103], [924, 76], 1.5, bark);

  function plum(x: number, y: number, radius: number, rotation: number, tilt = 1) {
    for (let petal = 0; petal < 5; petal++) {
      const angle = rotation + petal * Math.PI * 2 / 5;
      for (let i = 0; i < radius * radius * .85; i++) {
        const r = Math.sqrt(random());
        const theta = random() * Math.PI * 2;
        const along = .56 + .48 * r * Math.cos(theta);
        const across = .41 * r * Math.sin(theta);
        const dx = along * Math.cos(angle) - across * Math.sin(angle);
        const dy = along * Math.sin(angle) + across * Math.cos(angle);
        const light = along - .32 * dy + .12 * random();
        const color = light < .25 ? '#d9988a' : light < .46 ? '#efced3'
          : light < .62 ? '#e0daf4' : '#fffdf1';
        dot(x + radius * dx, y + radius * dy * tilt, color);
      }
    }
    for (let i = 0; i < 16; i++) {
      const angle = i * Math.PI / 8 + rotation;
      const length = radius * (.18 + random() * .22);
      const tip: Point = [x + length * Math.cos(angle), y + length * Math.sin(angle) * tilt];
      ribbon([x, y], [x, y - 2], tip, .45, ['#db8d37']);
      dot(tip[0], tip[1], '#ffcc44');
    }
  }

  for (const [x, y] of [[779, 78], [885, 65], [924, 76], [956, 120], [750, 144], [787, 238], [875, 142]]) {
    ribbon([x, y + 5], [x - 5, y], [x, y - 6], 5, ['#fffde6', '#f9cebd', '#aa636c']);
  }
  plum(798, 111, 18, .4, .78);
  plum(903, 101, 13, .5);
  plum(879, 113, 24, .2);
  plum(770, 149, 14, .8);
  plum(816, 215, 18, .6, .8);
  plum(945, 147, 17, .4);
  plum(865, 182, 19, .7, .72);
  plum(909, 202, 29, .3);
  plum(818, 157, 32, -.4);

  function drawWheel(g: CanvasRenderingContext2D, time: number) {
    g.save();
    g.translate(182, 451);
    g.rotate(-.32);
    const tread = g.createLinearGradient(0,-70,0,70);
    ['#b699dd','#fff9da','#eddac9','#ae94ce','#594393','#261959'].forEach((color,i) => tread.addColorStop(i/5,color));
    for (let x = 42; x >= 0; x--) {
      g.fillStyle = tread;
      g.beginPath();
      g.ellipse(x,0,53,70,0,0,Math.PI*2);
      g.fill();
    }
    g.scale(.76,1);
    function disc(radius: number, paint: string | CanvasGradient) {
      g.fillStyle = paint;
      g.beginPath();
      g.arc(0,0,radius,0,Math.PI*2);
      g.fill();
    }
    disc(69,'#ffefd0');
    disc(64,ink);
    disc(62,'#f9e6cc');
    g.save();
    g.rotate(time*1.8);
    for (let i=0; i<6; i++) {
      g.rotate(Math.PI/3);
      g.fillStyle = i%2 ? '#e75592' : ink;
      g.beginPath();
      g.moveTo(28,5);
      g.quadraticCurveTo(49,-2,57,-17);
      g.quadraticCurveTo(61,15,33,20);
      g.closePath();
      g.fill();
    }
    g.restore();
    disc(30,'#7d609d');
    disc(27,'#231949');
    disc(23,tread);
    disc(19,'#352768');
    for (let i=0;i<8;i++) {
      const angle = time*.8 + i*Math.PI/4;
      g.fillStyle = '#d3cbff';
      g.fillRect(15*Math.cos(angle)-2,15*Math.sin(angle)-2,4,4);
    }
    disc(12,'#b4acce');
    disc(9,'#110e30');
    g.restore();
  }

  function panel(x: number, y: number, w: number, h: number, title: string) {
    ctx!.fillStyle = '#5745ba66';
    ctx!.fillRect(x + 6, y + 6, w, h);
    ctx!.fillStyle = ink;
    ctx!.fillRect(x, y, w, h);
    ctx!.fillStyle = '#eeeafa';
    ctx!.fillRect(x + 2, y + 2, w - 4, h - 4);
    ctx!.fillStyle = ink;
    ctx!.font = 'bold 13px monospace';
    ctx!.fillText(title, x + 6, y + 14);
    for (let j = 94; j < w - 40; j += 6) ctx!.fillText('/', x + j, y + 14);
    ctx!.fillText('□□×', x + w - 32, y + 14);
    ctx!.fillRect(x, y + 17, w, 2);
  }

  const layer = document.createElement('canvas');
  layer.width = 265;
  layer.height = 241;
  const buffer = layer.getContext('2d', { willReadFrequently: true });
  if (!buffer) return () => {};

  function signal(g: CanvasRenderingContext2D, time: number) {
    g.fillStyle = ink;
    for (let x = 0; x < 240; x++) {
      const amplitude = 38 * Math.sin(x / 240 * Math.PI);
      for (let j = 0; j < 5; j++) {
        const wave = Math.sin(x / 27 + j * .4 + time) * .69;
        const noise = Math.sin(x * 73 + j + time) * Math.max(0, 1 - x / 130);
        g.fillRect(55 + x, 136 + amplitude * (wave + noise), 2, 2);
      }
    }
  }

  function plumBranch(g: CanvasRenderingContext2D, time: number) {
    for (const point of points) {
      const wind = Math.max(0, .08 - point.seed * .45 + .07 * Math.sin(time));
      const x = point.x - wind ** 2 * 650 + 5 * Math.sin(time) * (1 - point.y / 550);
      const y = point.y + wind ** 2 * 370 * Math.sin(point.phase + time * .6);
      g.fillStyle = point.color;
      g.fillRect(Math.round(x), Math.round(y), 1.5, 1.5);
    }
  }

  function star(g: CanvasRenderingContext2D, time: number) {
    for (let i = 0; i < 3000; i++) {
      const r = random() ** 3;
      const spread = (random() - .5) * (1 - r) ** 6;
      g.fillStyle = r < .08 ? '#fff5fc' : r < .32 ? '#f497db' : '#7357fb';
      g.fillRect(821 + spread * 80, 447 + (random() < .5 ? -1 : 1) * r * (68 + 8 * Math.sin(time)), 2, 2);
      g.fillRect(821 + (random() < .5 ? -1 : 1) * r * 74, 447 + spread * 52, 2, 2);
    }
  }

  const panels = [
    { x: 46, y: 69, w: 259, h: 120, title: 'SIGNAL.WAV', bg: '#eeeafa', paint: signal },
    { x: 718, y: 26, w: 265, h: 241, title: 'PLUM', bg: '#201951', paint: plumBranch },
    { x: 91, y: 339, w: 220, h: 196, title: 'WHEEL', bg: '#201951', paint: drawWheel },
    { x: 744, y: 351, w: 154, h: 177, title: 'BLOOM', bg: '#100c35', paint: star },
  ];

  // 固定每個取樣點的起始偏移，避免粒子逐幀跳位。
  const offsets = Float32Array.from({ length: layer.width * layer.height * 2 }, () => random() - .5);
  let started: number | undefined;
  const stagger = 470;
  const formationDelay = 350;
  const formationDuration = 850;
  let timer: number | undefined;
  const draw = (still = false) => {
    const now = performance.now();
    started ??= now;
    const elapsed = still || scene.hasAttribute('data-complete') ? Infinity : now - started;
    const time = now / 1000;
    ctx.clearRect(0, 0, 1040, 560);
    ctx.strokeStyle = document.documentElement.dataset.theme === 'dark' ? '#ad9bff' : '#6254bb';
    panels.forEach(({ x, y, w, h, title, bg, paint }, index) => {
      const age = elapsed - index * stagger;
      if (age <= 0) return;
      const side = x < 520 ? -1 : 1;
      const row = y < 280 ? -1 : 1;
      const open = Math.min(1, age / 250);
      ctx.save();
      ctx.globalAlpha = open;
      ctx.beginPath();
      ctx.moveTo(520 + side * 121, 280 + row * 86);
      ctx.lineTo(520 + side * 177, 280 + row * 142);
      ctx.lineTo(520 + side * 327, 280 + row * 142);
      ctx.stroke();
      ctx.fillStyle = ctx.strokeStyle;
      ctx.fillRect(517 + side * 121, 277 + row * 86, 6, 6);
      const scale = 1 + 2.7 * (open - 1) ** 3 + 1.7 * (open - 1) ** 2;
      ctx.translate(x + w / 2, y + h / 2);
      ctx.scale(scale, scale);
      ctx.translate(-x - w / 2, -y - h / 2);
      panel(x, y, w, h, title);
      ctx.fillStyle = bg;
      ctx.fillRect(x + 2, y + 19, w - 4, h - 21);
      ctx.restore();

      if (age <= formationDelay) return;
      ctx.save();
      ctx.beginPath();
      ctx.rect(x + 2, y + 19, w - 4, h - 21);
      ctx.clip();
      const progress = Math.min(1, (age - formationDelay) / formationDuration);
      if (progress === 1) {
        paint(ctx, time);
      } else {
        buffer.clearRect(0, 0, w, h);
        buffer.save();
        buffer.translate(-x, -y);
        paint(buffer, time);
        buffer.restore();
        const pixels = buffer.getImageData(0, 0, w, h).data;
        const spread = (1 - progress) ** 2;
        ctx.globalAlpha = Math.min(1, progress * 4);
        for (let py = 0; py < h; py += 2) {
          for (let px = 0; px < w; px += 2) {
            const i = (py * w + px) * 4;
            if (!pixels[i + 3]) continue;
            const dx = offsets[i / 2] * w * spread;
            const dy = offsets[i / 2 + 1] * h * spread;
            ctx.fillStyle = 'rgb(' + pixels[i] + ',' + pixels[i+1] + ',' + pixels[i+2] + ')';
            ctx.fillRect(x + px + dx, y + py + dy, 2, 2);
          }
        }
      }
      ctx.restore();
    });
    const finish = (panels.length - 1) * stagger + formationDelay + formationDuration;
    if (elapsed >= finish && !scene.hasAttribute('data-complete')) {
      scene.dataset.complete = 'true';
    }
  };
  return (visible: boolean, still: boolean) => {
    if (!visible || still) {
      clearInterval(timer);
      timer = undefined;
      if (visible && still && scene.dataset.static !== 'true') draw(true);
      scene.dataset.static = String(still && visible);
    } else if (timer === undefined) {
      scene.dataset.static = 'false';
      draw();
      timer = window.setInterval(draw, 40);
    }
  };
}
