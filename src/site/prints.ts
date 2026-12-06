/*
 * Printed decals on the prototype model: drawn to match Espressif's own
 * ESP-Mosaico V1.2 photos (pin legend, back plate, camera sticker, silkscreen).
 */
import * as THREE from 'three';

const SANS = "'Plus Jakarta Sans', 'Nunito', system-ui, sans-serif";

function canvasTex(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  draw(ctx);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.flipY = false;
  t.anisotropy = 8;
  return t;
}

/** The pin legend beside the right-hand header: one row per hole pair, power pins in red. */
function legend() {
  const rows: [string, string, boolean][] = [
    ['3V', 'GND', true],
    ['5V', 'IN', true],
    ['0', 'UART', false],
    ['1', '', false],
    ['5', '', false],
    ['38', '', false],
    ['39', 'CODEC', false],
    ['10', '', false],
    ['11', '', false],
    ['47', '46', false],
  ];
  return canvasTex(160, 1024, (ctx) => {
    ctx.fillStyle = '#16181B';
    ctx.fillRect(0, 0, 160, 1024);
    ctx.strokeStyle = '#E8E8E4';
    ctx.lineWidth = 3;
    ctx.strokeRect(10, 36, 140, 952);
    const top = 36;
    const rowH = 952 / 10;
    rows.forEach(([a, b, power], i) => {
      const y = top + i * rowH;
      if (i) {
        ctx.beginPath();
        ctx.moveTo(10, y);
        ctx.lineTo(150, y);
        ctx.stroke();
      }
      if (power) {
        ctx.fillStyle = '#D9372B';
        ctx.fillRect(12, y + 2, 66, rowH - 4);
      }
      ctx.fillStyle = '#F2F2EE';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `700 30px ${SANS}`;
      ctx.fillText(a, 45, y + rowH / 2);
      if (b) {
        ctx.font = `700 ${b.length > 3 ? 18 : 26}px ${SANS}`;
        ctx.fillText(b, 115, y + rowH / 2);
      }
    });
    ctx.beginPath();
    ctx.moveTo(80, 36);
    ctx.lineTo(80, 988);
    ctx.stroke();
  });
}

/** Back plate: the Espressif mark and wordmark, a QR code and the seven pad labels. */
function backPlate() {
  return canvasTex(1024, 1024, (ctx) => {
    ctx.fillStyle = '#1A1C1F';
    ctx.fillRect(0, 0, 1024, 1024);
    // mark: a red disc with a quarter missing
    ctx.fillStyle = '#E3352B';
    ctx.beginPath();
    ctx.moveTo(300, 150);
    ctx.arc(300, 150, 44, -Math.PI / 2, Math.PI, false);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(306, 102, 40, 40);
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = `800 64px ${SANS}`;
    ctx.fillText('ESP', 362, 140);
    const espW = ctx.measureText('ESP').width;
    ctx.font = `500 64px ${SANS}`;
    ctx.fillText('-MOSAICO', 362 + espW, 140);
    ctx.font = `600 26px ${SANS}`;
    ctx.fillText('Powered by Espressif', 372, 192);
    // QR code: a fixed pseudo-random pattern with the three finder squares
    const qx = 412, qy = 300, cell = 8, n = 25;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(qx - 16, qy - 16, n * cell + 32, n * cell + 32);
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    ctx.fillStyle = '#111111';
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) if (rnd() > 0.52) ctx.fillRect(qx + x * cell, qy + y * cell, cell, cell);
    for (const [fx, fy] of [[0, 0], [n - 7, 0], [0, n - 7]]) {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(qx + fx * cell - cell, qy + fy * cell - cell, 9 * cell, 9 * cell);
      ctx.fillStyle = '#111111';
      ctx.fillRect(qx + fx * cell, qy + fy * cell, 7 * cell, 7 * cell);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(qx + (fx + 1) * cell, qy + (fy + 1) * cell, 5 * cell, 5 * cell);
      ctx.fillStyle = '#111111';
      ctx.fillRect(qx + (fx + 2) * cell, qy + (fy + 2) * cell, 3 * cell, 3 * cell);
    }
    // pad labels under the seven gold pads
    const labels = ['GND', 'BOOT', 'RST', 'RX', 'TX', '5V', 'GND'];
    ctx.fillStyle = '#E8E8E4';
    ctx.textAlign = 'center';
    ctx.font = `700 24px ${SANS}`;
    labels.forEach((l, i) => ctx.fillText(l, 1024 * (0.23 + 0.09 * i), 905));
  });
}

/** The sticker on the camera module, as in the team's footage. */
function camLabel() {
  return canvasTex(512, 400, (ctx) => {
    ctx.fillStyle = '#121416';
    ctx.fillRect(0, 0, 512, 400);
    ctx.strokeStyle = '#3A3F46';
    ctx.lineWidth = 6;
    ctx.strokeRect(8, 8, 496, 384);
    ctx.fillStyle = '#F26A1B';
    ctx.font = `800 56px ${SANS}`;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'top';
    ctx.fillText('L', 486, 22);
    ctx.fillStyle = '#E8E8E4';
    ctx.textAlign = 'left';
    ctx.font = `600 34px ${SANS}`;
    const lines = ['• Please plug it into', '  the LEFT side of', '  ESP-Mosaico', '• Rotate clockwise', '  to focus far'];
    lines.forEach((l, i) => ctx.fillText(l, 28, 40 + i * 66));
  });
}

/** Silkscreen on the CoreBoard. */
function corePrint() {
  return canvasTex(512, 256, (ctx) => {
    ctx.fillStyle = '#141516';
    ctx.fillRect(0, 0, 512, 256);
    ctx.fillStyle = '#F2F2EE';
    ctx.textBaseline = 'top';
    ctx.font = `800 64px ${SANS}`;
    ctx.fillText('ESP-Mosaico', 16, 18);
    ctx.fillRect(16, 104, 250, 52);
    ctx.fillStyle = '#141516';
    ctx.font = `700 40px ${SANS}`;
    ctx.fillText('Coreboard', 30, 110);
    ctx.fillStyle = '#F2F2EE';
    ctx.font = `700 36px ${SANS}`;
    ctx.fillText('V1.2', 16, 176);
  });
}

let cache: Record<string, THREE.Texture> | null = null;

/** Material for a print_* slot, or null if the name isn't a print. */
export function printMaterial(name: string): THREE.Material | null {
  if (!name.startsWith('print_')) return null;
  cache ??= { print_legend: legend(), print_logo: backPlate(), print_label: camLabel(), print_core: corePrint() };
  const map = cache[name];
  if (!map) return null;
  return new THREE.MeshStandardMaterial({ map, roughness: 0.55, metalness: 0, side: THREE.DoubleSide });
}
