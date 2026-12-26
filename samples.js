'use strict';

// Built-in procedural studio samples rendered onto an offscreen canvas.
// Zero external image files, zero license ambiguity, instant startup.
(function (root) {
  function drawBotanical(ctx, s) {
    ctx.clearRect(0, 0, s, s);
    ctx.fillStyle = '#fbfaf6';
    ctx.fillRect(0, 0, s, s);

    ctx.fillStyle = '#1f2421';
    const cx = s * 0.5, cy = s * 0.5;

    // Outer circular studio ring with gap
    ctx.beginPath();
    ctx.arc(cx, cy, s * 0.36, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#fbfaf6';
    ctx.beginPath();
    ctx.arc(cx, cy, s * 0.285, 0, Math.PI * 2);
    ctx.fill();

    // Clean leaf silhouette overlapping center
    ctx.fillStyle = '#1f2421';
    ctx.beginPath();
    ctx.moveTo(cx, cy - s * 0.22);
    ctx.bezierCurveTo(cx + s * 0.22, cy - s * 0.08, cx + s * 0.2, cy + s * 0.14, cx, cy + s * 0.22);
    ctx.bezierCurveTo(cx - s * 0.2, cy + s * 0.14, cx - s * 0.22, cy - s * 0.08, cx, cy - s * 0.22);
    ctx.closePath();
    ctx.fill();

    // Central crisp vein cutout
    ctx.strokeStyle = '#fbfaf6';
    ctx.lineWidth = s * 0.032;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx, cy - s * 0.14);
    ctx.lineTo(cx, cy + s * 0.19);
    ctx.stroke();

    ctx.lineWidth = s * 0.022;
    ctx.beginPath();
    ctx.moveTo(cx, cy - s * 0.03);
    ctx.lineTo(cx + s * 0.08, cy - s * 0.09);
    ctx.moveTo(cx, cy + s * 0.06);
    ctx.lineTo(cx - s * 0.085, cy - s * 0.01);
    ctx.stroke();

    // Accent satellite dot
    ctx.fillStyle = '#1f2421';
    ctx.beginPath();
    ctx.arc(cx + s * 0.265, cy - s * 0.265, s * 0.045, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawSketch(ctx, s) {
    // Warm paper with subtle uneven shadow vignette (showcases Adaptive mode + speckle filter!)
    const grad = ctx.createLinearGradient(0, 0, s, s);
    grad.addColorStop(0, '#f3efe5');
    grad.addColorStop(0.55, '#e2dac8');
    grad.addColorStop(1, '#bdb39e');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, s, s);

    // Subtle paper grain / dust specks (deterministic pseudo-random)
    let seed = 4219;
    const rand = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
    for (let i = 0; i < 65; i++) {
      ctx.fillStyle = 'rgba(40,36,30,0.65)';
      const r = 1 + rand() * 2.1;
      ctx.beginPath();
      ctx.arc(rand() * s, rand() * s, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Minimalist hand-inked coffee cup & steam
    ctx.strokeStyle = '#211f1b';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = s * 0.024;

    // Saucer
    ctx.beginPath();
    ctx.moveTo(s * 0.2, s * 0.76);
    ctx.quadraticCurveTo(s * 0.48, s * 0.84, s * 0.76, s * 0.76);
    ctx.stroke();

    // Cup body
    ctx.beginPath();
    ctx.moveTo(s * 0.25, s * 0.42);
    ctx.lineTo(s * 0.29, s * 0.66);
    ctx.quadraticCurveTo(s * 0.31, s * 0.73, s * 0.48, s * 0.73);
    ctx.quadraticCurveTo(s * 0.65, s * 0.73, s * 0.67, s * 0.66);
    ctx.lineTo(s * 0.71, s * 0.42);
    ctx.closePath();
    ctx.stroke();

    // Cup handle
    ctx.beginPath();
    ctx.moveTo(s * 0.70, s * 0.47);
    ctx.bezierCurveTo(s * 0.84, s * 0.45, s * 0.84, s * 0.65, s * 0.68, s * 0.63);
    ctx.stroke();

    // Steam curves
    ctx.lineWidth = s * 0.018;
    for (const ox of [-0.11, 0, 0.11]) {
      const bx = s * (0.48 + ox);
      ctx.beginPath();
      ctx.moveTo(bx, s * 0.34);
      ctx.bezierCurveTo(bx - s * 0.04, s * 0.26, bx + s * 0.045, s * 0.22, bx, s * 0.14);
      ctx.stroke();
    }
  }

  function drawBadge(ctx, s) {
    ctx.clearRect(0, 0, s, s);
    ctx.fillStyle = '#fbfaf6';
    ctx.fillRect(0, 0, s, s);

    // Outer sharp geometric octagon frame
    ctx.fillStyle = '#1f2421';
    const pad = s * 0.12;
    const cut = s * 0.14;
    ctx.beginPath();
    ctx.moveTo(pad + cut, pad);
    ctx.lineTo(s - pad - cut, pad);
    ctx.lineTo(s - pad, pad + cut);
    ctx.lineTo(s - pad, s - pad - cut);
    ctx.lineTo(s - pad - cut, s - pad);
    ctx.lineTo(pad + cut, s - pad);
    ctx.lineTo(pad, s - pad - cut);
    ctx.lineTo(pad, pad + cut);
    ctx.closePath();
    ctx.fill();

    // Inner white cutout frame
    ctx.fillStyle = '#fbfaf6';
    const ip = s * 0.185;
    const ic = s * 0.115;
    ctx.beginPath();
    ctx.moveTo(ip + ic, ip);
    ctx.lineTo(s - ip - ic, ip);
    ctx.lineTo(s - ip, ip + ic);
    ctx.lineTo(s - ip, s - ip - ic);
    ctx.lineTo(s - ip - ic, s - ip);
    ctx.lineTo(ip + ic, s - ip);
    ctx.lineTo(ip, s - ip - ic);
    ctx.lineTo(ip, ip + ic);
    ctx.closePath();
    ctx.fill();

    // Crisp geometric "V" monogram
    ctx.fillStyle = '#1f2421';
    ctx.beginPath();
    ctx.moveTo(s * 0.29, s * 0.31);
    ctx.lineTo(s * 0.40, s * 0.31);
    ctx.lineTo(s * 0.50, s * 0.585);
    ctx.lineTo(s * 0.60, s * 0.31);
    ctx.lineTo(s * 0.71, s * 0.31);
    ctx.lineTo(s * 0.555, s * 0.70);
    ctx.lineTo(s * 0.445, s * 0.70);
    ctx.closePath();
    ctx.fill();

    // Small sharp square bar above V
    ctx.fillRect(s * 0.445, s * 0.30, s * 0.11, s * 0.055);
  }

  function drawMountain(ctx, s) {
    ctx.clearRect(0, 0, s, s);
    ctx.fillStyle = '#fbfaf6';
    ctx.fillRect(0, 0, s, s);

    const cx = s * 0.5, cy = s * 0.5, r = s * 0.39;

    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.clip();

    // Soft cream sky
    ctx.fillStyle = '#ebe4d2';
    ctx.fillRect(cx - r, cy - r, r * 2, r * 2);

    // Warm terracotta sun
    ctx.fillStyle = '#c86246';
    ctx.beginPath();
    ctx.arc(s * 0.63, s * 0.35, s * 0.125, 0, Math.PI * 2);
    ctx.fill();

    // Far sage mountain
    ctx.fillStyle = '#5f8070';
    ctx.beginPath();
    ctx.moveTo(s * 0.06, s * 0.85);
    ctx.lineTo(s * 0.38, s * 0.44);
    ctx.lineTo(s * 0.68, s * 0.72);
    ctx.lineTo(s * 0.94, s * 0.48);
    ctx.lineTo(s * 0.96, s * 0.92);
    ctx.closePath();
    ctx.fill();

    // Near pine mountain
    ctx.fillStyle = '#29493b';
    ctx.beginPath();
    ctx.moveTo(s * 0.05, s * 0.94);
    ctx.lineTo(s * 0.31, s * 0.58);
    ctx.lineTo(s * 0.56, s * 0.76);
    ctx.lineTo(s * 0.75, s * 0.56);
    ctx.lineTo(s * 0.96, s * 0.94);
    ctx.closePath();
    ctx.fill();

    ctx.restore();

    // Outer deep ink ring
    ctx.strokeStyle = '#29493b';
    ctx.lineWidth = s * 0.028;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  const SAMPLES = [
    { id: 'botanical', draw: drawBotanical, defaultMode: 'mono', adaptive: false, colors: 2, removeBg: true, smooth: 60, speckle: 20 },
    { id: 'sketch', draw: drawSketch, defaultMode: 'mono', adaptive: true, colors: 2, removeBg: true, smooth: 55, speckle: 32 },
    { id: 'badge', draw: drawBadge, defaultMode: 'mono', adaptive: false, colors: 2, removeBg: true, smooth: 45, speckle: 15 },
    { id: 'mountain', draw: drawMountain, defaultMode: 'color', adaptive: false, colors: 5, removeBg: true, smooth: 60, speckle: 26 }
  ];

  function renderSample(id, size) {
    const def = SAMPLES.find(item => item.id === id) || SAMPLES[0];
    const s = size || 512;
    const canvas = document.createElement('canvas');
    canvas.width = s;
    canvas.height = s;
    const ctx = canvas.getContext('2d');
    def.draw(ctx, s);
    return { canvas, def };
  }

  const api = { SAMPLES, renderSample };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.VectorSamples = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
