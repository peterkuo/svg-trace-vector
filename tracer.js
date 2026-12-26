'use strict';

// Pure-frontend bitmap-to-SVG vectorization engine.
// Zero dependencies, typed-array iterative algorithms (iOS Safari safe).
(function (root) {
  function clamp(v, min, max) {
    return v < min ? min : v > max ? max : v;
  }

  function rgbToHex(r, g, b) {
    const h = n => clamp(Math.round(n), 0, 255).toString(16).padStart(2, '0');
    return '#' + h(r) + h(g) + h(b);
  }

  function luminance(r, g, b) {
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }

  // Compute grayscale buffer (Float32-free Uint8Array) from RGBA ImageData.
  function toGrayscale(rgba, width, height) {
    const count = width * height;
    const gray = new Uint8Array(count);
    const alpha = new Uint8Array(count);
    for (let i = 0; i < count; i++) {
      const o = i * 4;
      gray[i] = Math.round(luminance(rgba[o], rgba[o + 1], rgba[o + 2]));
      alpha[i] = rgba[o + 3];
    }
    return { gray, alpha };
  }

  // Gentle 3x3 weighted Gaussian-like blur to suppress JPG noise & paper grain.
  function blurGray(gray, alpha, width, height) {
    const out = new Uint8Array(width * height);
    for (let y = 0; y < height; y++) {
      const y0 = Math.max(0, y - 1);
      const y1 = Math.min(height - 1, y + 1);
      for (let x = 0; x < width; x++) {
        const idx = y * width + x;
        if (alpha[idx] < 128) {
          out[idx] = gray[idx];
          continue;
        }
        const x0 = Math.max(0, x - 1);
        const x1 = Math.min(width - 1, x + 1);
        let sum = 0, wsum = 0;
        const sample = (sx, sy, w) => {
          const si = sy * width + sx;
          if (alpha[si] >= 128) { sum += gray[si] * w; wsum += w; }
        };
        sample(x0, y0, 1); sample(x, y0, 2); sample(x1, y0, 1);
        sample(x0, y, 2);  sample(x, y, 4);  sample(x1, y, 2);
        sample(x0, y1, 1); sample(x, y1, 2); sample(x1, y1, 1);
        out[idx] = wsum ? Math.round(sum / wsum) : gray[idx];
      }
    }
    return out;
  }

  // Otsu automatic global threshold ignoring transparent pixels.
  function otsuThreshold(gray, alpha) {
    const hist = new Uint32Array(256);
    let total = 0;
    for (let i = 0; i < gray.length; i++) {
      if (alpha[i] >= 128) {
        hist[gray[i]]++;
        total++;
      }
    }
    if (!total) return 128;
    let sum = 0;
    for (let t = 0; t < 256; t++) sum += t * hist[t];
    let sumB = 0, wB = 0, maxVar = -1, best = 128;
    for (let t = 0; t < 256; t++) {
      wB += hist[t];
      if (!wB) continue;
      const wF = total - wB;
      if (!wF) break;
      sumB += t * hist[t];
      const mB = sumB / wB;
      const mF = (sum - sumB) / wF;
      const between = wB * wF * (mB - mF) * (mB - mF);
      if (between > maxVar) {
        maxVar = between;
        best = t;
      }
    }
    return best;
  }

  // Fast integral-image adaptive mean threshold for photographed sketches with shadows.
  function buildAdaptiveMask(gray, alpha, width, height, thresholdVal, invert) {
    const count = width * height;
    const mask = new Uint8Array(count);
    const iw = width + 1;
    const integral = new Float64Array(iw * (height + 1));
    const counts = new Uint32Array(iw * (height + 1));
    for (let y = 0; y < height; y++) {
      let rowSum = 0, rowCnt = 0;
      const rowOff = (y + 1) * iw;
      const prevOff = y * iw;
      const gOff = y * width;
      for (let x = 0; x < width; x++) {
        const idx = gOff + x;
        if (alpha[idx] >= 128) { rowSum += gray[idx]; rowCnt++; }
        integral[rowOff + x + 1] = integral[prevOff + x + 1] + rowSum;
        counts[rowOff + x + 1] = counts[prevOff + x + 1] + rowCnt;
      }
    }
    const radius = clamp(Math.round(Math.min(width, height) * 0.045), 10, 40);
    // Map slider 0..255 (center 128) to local offset bias (-22 .. +38).
    const bias = Math.round(((128 - thresholdVal) / 128) * 28) + 12;
    for (let y = 0; y < height; y++) {
      const y0 = Math.max(0, y - radius);
      const y1 = Math.min(height, y + radius + 1);
      const r0 = y0 * iw, r1 = y1 * iw;
      for (let x = 0; x < width; x++) {
        const idx = y * width + x;
        if (alpha[idx] < 128) {
          mask[idx] = 0;
          continue;
        }
        const x0 = Math.max(0, x - radius);
        const x1 = Math.min(width, x + radius + 1);
        const s = integral[r1 + x1] - integral[r0 + x1] - integral[r1 + x0] + integral[r0 + x0];
        const c = counts[r1 + x1] - counts[r0 + x1] - counts[r1 + x0] + counts[r0 + x0];
        const localMean = c ? s / c : 128;
        let on = gray[idx] < (localMean - bias) ? 1 : 0;
        if (invert) on = on ? 0 : 1;
        mask[idx] = on;
      }
    }
    return mask;
  }

  function buildThresholdMask(gray, alpha, width, height, thresholdVal, invert, adaptive) {
    if (adaptive) return buildAdaptiveMask(gray, alpha, width, height, thresholdVal, invert);
    const mask = new Uint8Array(width * height);
    for (let i = 0; i < mask.length; i++) {
      if (alpha[i] < 128) {
        mask[i] = 0;
        continue;
      }
      let on = gray[i] <= thresholdVal ? 1 : 0;
      if (invert) on = on ? 0 : 1;
      mask[i] = on;
    }
    return mask;
  }

  // Iterative flood-fill despeckle: removes small isolated specks and fills tiny pinholes.
  function despeckleMask(mask, width, height, minArea) {
    if (minArea <= 1) return mask;
    const total = width * height;
    const visited = new Uint8Array(total);
    const queue = new Int32Array(total);
    const comp = new Int32Array(Math.min(total, minArea + 4));

    for (let start = 0; start < total; start++) {
      if (visited[start]) continue;
      const val = mask[start];
      let head = 0, tail = 0, touchesBorder = false, tooBig = false;
      visited[start] = 1;
      queue[tail++] = start;

      while (head < tail) {
        const cur = queue[head++];
        if (!tooBig) {
          if (head <= minArea) comp[head - 1] = cur;
          else tooBig = true;
        }
        const x = cur % width;
        const y = (cur - x) / width;
        if (x === 0 || x === width - 1 || y === 0 || y === height - 1) touchesBorder = true;

        if (x > 0) {
          const n = cur - 1;
          if (!visited[n] && mask[n] === val) { visited[n] = 1; queue[tail++] = n; }
        }
        if (x + 1 < width) {
          const n = cur + 1;
          if (!visited[n] && mask[n] === val) { visited[n] = 1; queue[tail++] = n; }
        }
        if (y > 0) {
          const n = cur - width;
          if (!visited[n] && mask[n] === val) { visited[n] = 1; queue[tail++] = n; }
        }
        if (y + 1 < height) {
          const n = cur + width;
          if (!visited[n] && mask[n] === val) { visited[n] = 1; queue[tail++] = n; }
        }
      }

      if (!tooBig && tail < minArea && (val === 1 || !touchesBorder)) {
        const flip = val === 1 ? 0 : 1;
        for (let k = 0; k < tail; k++) mask[comp[k]] = flip;
      }
    }
    return mask;
  }

  // Extract directed crack-contour loops keeping foreground (1) on the RIGHT side.
  // Direction IDs: 0=RIGHT(+1,0), 1=DOWN(0,+1), 2=LEFT(-1,0), 3=UP(0,-1)
  const DX = [1, 0, -1, 0];
  const DY = [0, 1, 0, -1];

  function extractContours(mask, width, height) {
    const stride = width + 1;
    // Map vertex index -> bitmask of outgoing directions (4 bits).
    // Maximum vertices = (w+1)*(h+1); Uint8Array holds out-edge flags efficiently!
    const outBits = new Uint8Array(stride * (height + 1));

    for (let y = 0; y < height; y++) {
      const row = y * width;
      for (let x = 0; x < width; x++) {
        if (!mask[row + x]) continue;
        if (y === 0 || !mask[row - width + x]) outBits[y * stride + x] |= 1;             // RIGHT
        if (x + 1 === width || !mask[row + x + 1]) outBits[y * stride + (x + 1)] |= 2;   // DOWN
        if (y + 1 === height || !mask[row + width + x]) outBits[(y + 1) * stride + (x + 1)] |= 4; // LEFT
        if (x === 0 || !mask[row + x - 1]) outBits[(y + 1) * stride + x] |= 8;           // UP
      }
    }

    const loops = [];
    const totalVerts = outBits.length;
    for (let startV = 0; startV < totalVerts; startV++) {
      while (outBits[startV]) {
        // Pick first available outgoing direction.
        let dir = 0;
        if (outBits[startV] & 1) dir = 0;
        else if (outBits[startV] & 2) dir = 1;
        else if (outBits[startV] & 4) dir = 2;
        else dir = 3;

        const pts = [];
        let v = startV;
        let guard = totalVerts * 2 + 16;
        while (guard-- > 0) {
          outBits[v] &= ~(1 << dir);
          const vx = v % stride;
          const vy = (v - vx) / stride;
          pts.push({ x: vx, y: vy });
          const nx = vx + DX[dir];
          const ny = vy + DY[dir];
          v = ny * stride + nx;
          if (v === startV && !(outBits[v] & (1 << ((dir + 1) & 3)))) {
            // Only finish immediately if we don't have a saddle continuation keeping us going right.
            break;
          }
          const bits = outBits[v];
          if (!bits) break;
          // Right turn first ((dir+1)&3) separates diagonal foreground pixels without self-intersections.
          const right = (dir + 1) & 3;
          const straight = dir;
          const left = (dir + 3) & 3;
          const back = (dir + 2) & 3;
          if (bits & (1 << right)) dir = right;
          else if (bits & (1 << straight)) dir = straight;
          else if (bits & (1 << left)) dir = left;
          else if (bits & (1 << back)) dir = back;
          else break;
        }
        if (pts.length >= 4) loops.push(pts);
      }
    }
    return loops;
  }

  function signedArea(pts) {
    let a = 0;
    const n = pts.length;
    for (let i = 0; i < n; i++) {
      const p = pts[i];
      const q = pts[(i + 1) % n];
      a += p.x * q.y - q.x * p.y;
    }
    return a * 0.5;
  }

  // Collapse exact collinear staircase runs & track pinned straight-edge corners.
  function mergeCollinear(pts) {
    const n = pts.length;
    if (n < 4) return pts;
    const out = [];
    for (let i = 0; i < n; i++) {
      const prev = pts[(i - 1 + n) % n];
      const cur = pts[i];
      const next = pts[(i + 1) % n];
      const dx1 = cur.x - prev.x, dy1 = cur.y - prev.y;
      const dx2 = next.x - cur.x, dy2 = next.y - cur.y;
      if (dx1 * dy2 - dy1 * dx2 === 0 && (dx1 * dx2 + dy1 * dy2) > 0) continue;
      out.push({ x: cur.x, y: cur.y, pin: false });
    }
    // Pin rectilinear corners where two genuinely long straight segments meet.
    const m = out.length;
    for (let i = 0; i < m; i++) {
      const prev = out[(i - 1 + m) % m];
      const cur = out[i];
      const next = out[(i + 1) % m];
      const len1 = Math.abs(cur.x - prev.x) + Math.abs(cur.y - prev.y);
      const len2 = Math.abs(next.x - cur.x) + Math.abs(next.y - cur.y);
      if (len1 >= 5 && len2 >= 5) cur.pin = true;
      else if (len1 >= 10 && len2 >= 2.5) cur.pin = true;
      else if (len2 >= 10 && len1 >= 2.5) cur.pin = true;
    }
    return out;
  }

  // Re-subdivide very long straight spans only if we want no warping — actually
  // pinned endpoints keep long straight runs exact without subdividing!
  function smoothLoop(pts, iterations) {
    const n = pts.length;
    if (iterations <= 0 || n < 5) return pts;
    // Check if loop is purely rectilinear pinned box/polygon.
    let allPinned = true;
    for (let i = 0; i < n; i++) if (!pts[i].pin) { allPinned = false; break; }
    if (allPinned) return pts;

    // Expand short runs? No — run Laplacian smoothing on unpinned points weighted
    // by segment length clamping so adjacent staircase points melt smoothly.
    let cur = pts.map(p => ({ x: p.x, y: p.y, pin: !!p.pin }));
    let next = pts.map(p => ({ x: p.x, y: p.y, pin: !!p.pin }));
    const factors = [0.5, -0.46]; // Taubin shrink-free smoothing

    for (let iter = 0; iter < iterations; iter++) {
      const w = factors[iter & 1];
      for (let i = 0; i < n; i++) {
        if (cur[i].pin) {
          next[i].x = cur[i].x;
          next[i].y = cur[i].y;
          continue;
        }
        const a = cur[(i - 1 + n) % n];
        const b = cur[(i + 1) % n];
        // Blend slightly toward midpoint of neighbors while resisting long-edge pull.
        const midX = (a.x + b.x) * 0.5;
        const midY = (a.y + b.y) * 0.5;
        const dx = midX - cur[i].x;
        const dy = midY - cur[i].y;
        // Clamp negative inflation step to keep loops well-behaved on dense staircases.
        next[i].x = cur[i].x + dx * w;
        next[i].y = cur[i].y + dy * w;
      }
      const tmp = cur; cur = next; next = tmp;
    }
    return cur;
  }

  // Detect sharp corners using distance-window chords so diagonal tips stay crisp.
  function markSharpCorners(pts, cornerSharpness, smoothness) {
    const n = pts.length;
    if (n < 5) return pts.map(() => true);
    const isCorner = new Uint8Array(n);
    const windowDist = clamp(4 + (smoothness / 100) * 4, 4, 8);
    // cornerSharpness 0 (soft/round) -> 100 (very sharp)
    // Angle threshold in degrees: lower = more corners preserved.
    const angleDeg = 92 - (cornerSharpness / 100) * 52; // 92° .. 40°
    const cosThresh = Math.cos((angleDeg * Math.PI) / 180);

    const scores = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      if (pts[i].pin) {
        isCorner[i] = 1;
        scores[i] = 2;
        continue;
      }
      let bi = i, distB = 0;
      for (let step = 0; step < Math.min(n - 1, 16) && distB < windowDist; step++) {
        const prev = (bi - 1 + n) % n;
        distB += Math.hypot(pts[bi].x - pts[prev].x, pts[bi].y - pts[prev].y);
        bi = prev;
      }
      let fi = i, distF = 0;
      for (let step = 0; step < Math.min(n - 1, 16) && distF < windowDist; step++) {
        const nxt = (fi + 1) % n;
        distF += Math.hypot(pts[nxt].x - pts[fi].x, pts[nxt].y - pts[fi].y);
        fi = nxt;
      }
      const vx1 = pts[i].x - pts[bi].x;
      const vy1 = pts[i].y - pts[bi].y;
      const vx2 = pts[fi].x - pts[i].x;
      const vy2 = pts[fi].y - pts[i].y;
      const l1 = Math.hypot(vx1, vy1);
      const l2 = Math.hypot(vx2, vy2);
      if (l1 < 1e-4 || l2 < 1e-4) continue;
      const cosA = (vx1 * vx2 + vy1 * vy2) / (l1 * l2);
      if (cosA < cosThresh) {
        // Higher score = sharper turn.
        scores[i] = 1 - cosA;
      }
    }

    // Non-maximum suppression along neighbors.
    for (let i = 0; i < n; i++) {
      if (isCorner[i] || scores[i] === 0) continue;
      let peak = true;
      for (let k = -3; k <= 3; k++) {
        if (k === 0) continue;
        const j = (i + k + n) % n;
        if (isCorner[j] && pts[j].pin) { peak = false; break; }
        if (scores[j] > scores[i] || (scores[j] === scores[i] && j < i)) {
          peak = false;
          break;
        }
      }
      if (peak) isCorner[i] = 1;
    }
    return isCorner;
  }

  function pointToSegDistSq(p, a, b) {
    const abx = b.x - a.x, aby = b.y - a.y;
    const apx = p.x - a.x, apy = p.y - a.y;
    const denom = abx * abx + aby * aby;
    const t = denom ? clamp((apx * abx + apy * aby) / denom, 0, 1) : 0;
    const dx = p.x - (a.x + t * abx);
    const dy = p.y - (a.y + t * aby);
    return dx * dx + dy * dy;
  }

  // Iterative Ramer-Douglas-Peucker simplification (zero recursion risk).
  function simplifyOpen(pts, eps) {
    const n = pts.length;
    if (n <= 2 || eps <= 0) return pts;
    const epsSq = eps * eps;
    const keep = new Uint8Array(n);
    keep[0] = 1;
    keep[n - 1] = 1;
    const stack = [[0, n - 1]];
    while (stack.length) {
      const [s, e] = stack.pop();
      let maxD = -1, maxIdx = -1;
      const a = pts[s], b = pts[e];
      for (let i = s + 1; i < e; i++) {
        const d = pointToSegDistSq(pts[i], a, b);
        if (d > maxD) { maxD = d; maxIdx = i; }
      }
      if (maxD > epsSq && maxIdx !== -1) {
        keep[maxIdx] = 1;
        stack.push([s, maxIdx], [maxIdx, e]);
      }
    }
    const out = [];
    for (let i = 0; i < n; i++) if (keep[i]) out.push(pts[i]);
    return out;
  }

  function fmt(num, precision) {
    const factor = precision === 0 ? 1 : 10;
    const r = Math.round(num * factor) / factor;
    return Object.is(r, -0) ? '0' : String(r);
  }

  function isNearlyCollinear(p0, c1, c2, p3, tol) {
    const d1 = Math.sqrt(pointToSegDistSq(c1, p0, p3));
    const d2 = Math.sqrt(pointToSegDistSq(c2, p0, p3));
    return d1 <= tol && d2 <= tol;
  }

  // Emit smooth cubic Bezier + straight L SVG commands for an open segment or closed loop.
  function loopToPath(pts, isCorner, eps, smoothness, precision, collectNodes) {
    const n = pts.length;
    const cornerIndices = [];
    for (let i = 0; i < n; i++) if (isCorner[i]) cornerIndices.push(i);

    const tension = 0.16 + (smoothness / 100) * 0.12; // ~0.16..0.28 for graceful curves
    const lineTol = 0.16;
    const f = v => fmt(v, precision);

    let d = '';
    let nodeCount = 0;

    if (cornerIndices.length >= 2) {
      // Split cleanly at sharp corners; fit each open chain independently.
      const startPt = pts[cornerIndices[0]];
      d += `M${f(startPt.x)} ${f(startPt.y)}`;
      if (collectNodes) collectNodes.push({ x: startPt.x, y: startPt.y, corner: true });
      nodeCount++;

      for (let c = 0; c < cornerIndices.length; c++) {
        const i0 = cornerIndices[c];
        const i1 = cornerIndices[(c + 1) % cornerIndices.length];
        const chain = [];
        let k = i0;
        while (true) {
          chain.push(pts[k]);
          if (k === i1) break;
          k = (k + 1) % n;
          if (chain.length > n + 1) break;
        }
        const simp = simplifyOpen(chain, eps);
        const m = simp.length;
        if (m === 2) {
          const p = simp[1];
          d += `L${f(p.x)} ${f(p.y)}`;
          if (c + 1 < cornerIndices.length) {
            if (collectNodes) collectNodes.push({ x: p.x, y: p.y, corner: true });
            nodeCount++;
          }
        } else {
          for (let i = 0; i < m - 1; i++) {
            const p0 = simp[i];
            const p3 = simp[i + 1];
            const pm1 = i > 0 ? simp[i - 1] : p0;
            const p4 = i + 2 < m ? simp[i + 2] : p3;
            const segLen = Math.hypot(p3.x - p0.x, p3.y - p0.y);
            let t1x = (p3.x - pm1.x) * tension;
            let t1y = (p3.y - pm1.y) * tension;
            let t2x = (p4.x - p0.x) * tension;
            let t2y = (p4.y - p0.y) * tension;
            const maxH = segLen * 0.44;
            const h1 = Math.hypot(t1x, t1y);
            if (h1 > maxH && h1 > 0) { const s = maxH / h1; t1x *= s; t1y *= s; }
            const h2 = Math.hypot(t2x, t2y);
            if (h2 > maxH && h2 > 0) { const s = maxH / h2; t2x *= s; t2y *= s; }
            const c1 = { x: p0.x + t1x, y: p0.y + t1y };
            const c2 = { x: p3.x - t2x, y: p3.y - t2y };
            if (isNearlyCollinear(p0, c1, c2, p3, lineTol)) {
              d += `L${f(p3.x)} ${f(p3.y)}`;
            } else {
              d += `C${f(c1.x)} ${f(c1.y)} ${f(c2.x)} ${f(c2.y)} ${f(p3.x)} ${f(p3.y)}`;
            }
            if (!(c + 1 === cornerIndices.length && i + 1 === m - 1)) {
              if (collectNodes) collectNodes.push({ x: p3.x, y: p3.y, corner: i + 1 === m - 1 });
              nodeCount++;
            }
          }
        }
      }
      d += 'Z';
      return { d, nodeCount };
    }

    // Smooth closed loop (no sharp corners, or just 1 corner).
    let farIdx = 0, farD = -1;
    for (let i = 1; i < n; i++) {
      const dd = (pts[i].x - pts[0].x) ** 2 + (pts[i].y - pts[0].y) ** 2;
      if (dd > farD) { farD = dd; farIdx = i; }
    }
    const halfA = [];
    for (let i = 0; i <= farIdx; i++) halfA.push(pts[i]);
    const halfB = [];
    for (let i = farIdx; i < n; i++) halfB.push(pts[i]);
    halfB.push(pts[0]);

    const sA = simplifyOpen(halfA, eps);
    const sB = simplifyOpen(halfB, eps);
    const closed = sA.slice(0, -1).concat(sB.slice(0, -1));
    const m = closed.length;
    if (m < 3) return { d: '', nodeCount: 0 };

    d += `M${f(closed[0].x)} ${f(closed[0].y)}`;
    for (let i = 0; i < m; i++) {
      const pm1 = closed[(i - 1 + m) % m];
      const p0 = closed[i];
      const p3 = closed[(i + 1) % m];
      const p4 = closed[(i + 2) % m];
      const segLen = Math.hypot(p3.x - p0.x, p3.y - p0.y);
      let t1x = (p3.x - pm1.x) * tension;
      let t1y = (p3.y - pm1.y) * tension;
      let t2x = (p4.x - p0.x) * tension;
      let t2y = (p4.y - p0.y) * tension;
      const maxH = segLen * 0.45;
      const h1 = Math.hypot(t1x, t1y);
      if (h1 > maxH && h1 > 0) { const s = maxH / h1; t1x *= s; t1y *= s; }
      const h2 = Math.hypot(t2x, t2y);
      if (h2 > maxH && h2 > 0) { const s = maxH / h2; t2x *= s; t2y *= s; }
      const c1 = { x: p0.x + t1x, y: p0.y + t1y };
      const c2 = { x: p3.x - t2x, y: p3.y - t2y };
      if (smoothness === 0 || isNearlyCollinear(p0, c1, c2, p3, lineTol * 0.5)) {
        d += `L${f(p3.x)} ${f(p3.y)}`;
      } else {
        d += `C${f(c1.x)} ${f(c1.y)} ${f(c2.x)} ${f(c2.y)} ${f(p3.x)} ${f(p3.y)}`;
      }
      if (collectNodes) collectNodes.push({ x: p0.x, y: p0.y, corner: false });
      nodeCount++;
    }
    d += 'Z';
    return { d, nodeCount };
  }

  // Trace one binary mask into SVG path string + stats.
  function traceMask(mask, width, height, opts) {
    const specklePx = opts.specklePx || 0;
    const smoothness = clamp(opts.smoothness ?? 55, 0, 100);
    const cornerSharpness = clamp(opts.cornerSharpness ?? 55, 0, 100);
    const precision = opts.precision === 0 ? 0 : 1;
    const collectNodes = opts.collectNodes ? [] : null;

    if (specklePx > 1) despeckleMask(mask, width, height, specklePx);
    const loops = extractContours(mask, width, height);

    const smoothIters = smoothness === 0 ? 0 : Math.round(2 + (smoothness / 100) * 14);
    const eps = smoothness === 0 ? 0.05 : 0.1 + (smoothness / 100) * 1.1;

    const parts = [];
    let pathCount = 0;
    let nodeCount = 0;

    for (const rawLoop of loops) {
      const area = Math.abs(signedArea(rawLoop));
      if (area < Math.max(4, specklePx)) continue;
      const merged = mergeCollinear(rawLoop);
      if (merged.length < 3) continue;
      const smoothed = smoothLoop(merged, smoothIters);
      const corners = markSharpCorners(smoothed, cornerSharpness, smoothness);
      const res = loopToPath(smoothed, corners, eps, smoothness, precision, collectNodes);
      if (res.d) {
        parts.push(res.d);
        pathCount++;
        nodeCount += res.nodeCount;
      }
    }

    return {
      d: parts.join(' '),
      pathCount,
      nodeCount,
      nodes: collectNodes || []
    };
  }

  // Histogram-weighted farthest-point seeding + weighted k-means for crisp logo palettes.
  function quantizeColors(rgba, width, height, k) {
    const total = width * height;
    const stride = Math.max(1, Math.floor(Math.sqrt(total / 24000)));
    // Compress opaque pixels into 5-bit/channel bins (32x32x32) to suppress AA fringes & speed up k-means.
    const bins = new Map();
    for (let y = 0; y < height; y += stride) {
      for (let x = 0; x < width; x += stride) {
        const o = (y * width + x) * 4;
        if (rgba[o + 3] < 128) continue;
        const r = rgba[o], g = rgba[o + 1], b = rgba[o + 2];
        const key = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
        let entry = bins.get(key);
        if (!entry) {
          entry = [r, g, b, 1];
          bins.set(key, entry);
        } else {
          entry[0] += r;
          entry[1] += g;
          entry[2] += b;
          entry[3] += 1;
        }
      }
    }
    if (!bins.size) return [[31, 36, 33]];

    const allBins = [];
    let maxWeight = 0;
    for (const e of bins.values()) {
      const w = e[3];
      if (w > maxWeight) maxWeight = w;
      allBins.push([e[0] / w, e[1] / w, e[2] / w, w]);
    }
    // Prefer bins with meaningful area during seeding so 1px anti-aliasing doesn't steal a palette slot.
    const minSeedWeight = Math.max(2, Math.floor(maxWeight * 0.008));
    const seedBins = allBins.filter(b => b[3] >= minSeedWeight);
    const pool = seedBins.length >= k ? seedBins : allBins;

    pool.sort((a, b) => b[3] - a[3]);
    const targetK = clamp(Math.round(k), 2, Math.min(12, pool.length));
    const colorDistSq = (a, b) => {
      const dr = a[0] - b[0], dg = a[1] - b[1], db = a[2] - b[2];
      return dr * dr * 0.9 + dg * dg * 1.2 + db * db * 0.7;
    };

    const centers = [[pool[0][0], pool[0][1], pool[0][2]]];
    while (centers.length < targetK) {
      let bestIdx = -1, bestScore = -1;
      for (let i = 0; i < pool.length; i++) {
        const p = pool[i];
        let minD = Infinity;
        for (let c = 0; c < centers.length; c++) {
          const d = colorDistSq(p, centers[c]);
          if (d < minD) minD = d;
        }
        // Mildly weight by log(area) so substantial flat colors beat rare fringes.
        const score = minD * (1 + Math.log1p(p[3]) * 0.08);
        if (score > bestScore && minD > 36) {
          bestScore = score;
          bestIdx = i;
        }
      }
      if (bestIdx === -1) break;
      centers.push([pool[bestIdx][0], pool[bestIdx][1], pool[bestIdx][2]]);
    }

    // Weighted k-means refinement over all bins (6 fast passes)
    for (let pass = 0; pass < 6; pass++) {
      const sums = centers.map(() => [0, 0, 0, 0]);
      for (let i = 0; i < allBins.length; i++) {
        const p = allBins[i];
        const w = p[3];
        let best = 0, bestD = Infinity;
        for (let c = 0; c < centers.length; c++) {
          const d = colorDistSq(p, centers[c]);
          if (d < bestD) { bestD = d; best = c; }
        }
        sums[best][0] += p[0] * w;
        sums[best][1] += p[1] * w;
        sums[best][2] += p[2] * w;
        sums[best][3] += w;
      }
      for (let c = 0; c < centers.length; c++) {
        const tw = sums[c][3];
        if (tw > 0) {
          centers[c][0] = sums[c][0] / tw;
          centers[c][1] = sums[c][1] / tw;
          centers[c][2] = sums[c][2] / tw;
        }
      }
    }

    return centers.map(c => [Math.round(c[0]), Math.round(c[1]), Math.round(c[2])]);
  }

  function detectCornerBackgroundCluster(labels, alpha, width, height, numClusters) {
    const counts = new Uint32Array(numClusters);
    let total = 0;
    const step = Math.max(1, Math.floor(Math.min(width, height) / 40));
    const samplePx = (x, y) => {
      const idx = y * width + x;
      if (alpha[idx] < 128) return;
      counts[labels[idx]]++;
      total++;
    };
    for (let x = 0; x < width; x += step) {
      samplePx(x, 0);
      samplePx(x, height - 1);
    }
    for (let y = 0; y < height; y += step) {
      samplePx(0, y);
      samplePx(width - 1, y);
    }
    if (!total) return -1;
    let best = 0;
    for (let c = 1; c < numClusters; c++) if (counts[c] > counts[best]) best = c;
    return counts[best] / total >= 0.45 ? best : -1;
  }

  // Main vectorization entry point.
  function traceImage(imageData, options) {
    const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const width = imageData.width;
    const height = imageData.height;
    const rgba = imageData.data;
    const opts = options || {};
    const mode = opts.mode === 'color' ? 'color' : 'mono';
    const smoothness = clamp(opts.smoothness ?? 55, 0, 100);
    const speckleSlider = clamp(opts.speckle ?? 20, 0, 100);
    const cornerSharpness = clamp(opts.cornerSharpness ?? 55, 0, 100);
    const precision = opts.precision === 0 ? 0 : 1;
    const specklePx = speckleSlider === 0 ? 0 : Math.round((speckleSlider / 100) * (speckleSlider / 100) * 180 + (speckleSlider > 0 ? 3 : 0));
    const { gray, alpha } = toGrayscale(rgba, width, height);
    const cleanGray = opts.denoise === false ? gray : blurGray(gray, alpha, width, height);

    const layers = [];
    let totalPaths = 0;
    let totalNodes = 0;
    let allNodes = [];
    let thresholdUsed = otsuThreshold(cleanGray, alpha);
    let bgClusterRemoved = null;

    if (mode === 'mono') {
      const thresh = opts.autoThreshold ? thresholdUsed : clamp(opts.threshold ?? thresholdUsed, 0, 255);
      thresholdUsed = thresh;
      const mask = buildThresholdMask(cleanGray, alpha, width, height, thresh, !!opts.invert, !!opts.adaptive);
      const fill = opts.fill || '#1f2421';
      const traced = traceMask(mask, width, height, {
        specklePx,
        smoothness,
        cornerSharpness,
        precision,
        collectNodes: !!opts.collectNodes
      });
      if (traced.d) {
        layers.push({ color: fill, d: traced.d, pathCount: traced.pathCount, nodeCount: traced.nodeCount });
        totalPaths += traced.pathCount;
        totalNodes += traced.nodeCount;
        if (opts.collectNodes) allNodes = traced.nodes;
      }
    } else {
      const numColors = clamp(opts.colors ?? 4, 2, 12);
      const palette = quantizeColors(rgba, width, height, numColors);
      const count = width * height;
      const labels = new Int16Array(count);
      const areaCounts = new Uint32Array(palette.length);
      for (let i = 0; i < count; i++) {
        const o = i * 4;
        if (rgba[o + 3] < 128) {
          labels[i] = -1;
          continue;
        }
        const r = rgba[o], g = rgba[o + 1], b = rgba[o + 2];
        let best = 0, bestD = Infinity;
        for (let c = 0; c < palette.length; c++) {
          const ct = palette[c];
          const dr = r - ct[0], dg = g - ct[1], db = b - ct[2];
          const d = dr * dr * 0.9 + dg * dg * 1.2 + db * db * 0.7;
          if (d < bestD) { bestD = d; best = c; }
        }
        labels[i] = best;
        areaCounts[best]++;
      }

      const bgIdx = opts.removeBg ? detectCornerBackgroundCluster(labels, alpha, width, height, palette.length) : -1;
      bgClusterRemoved = bgIdx >= 0 ? rgbToHex(palette[bgIdx][0], palette[bgIdx][1], palette[bgIdx][2]) : null;

      // Sort clusters largest area first for crisp paint order.
      const order = palette.map((rgb, i) => ({ i, hex: rgbToHex(rgb[0], rgb[1], rgb[2]), area: areaCounts[i] }))
        .filter(item => item.area > 0 && item.i !== bgIdx)
        .sort((a, b) => b.area - a.area);

      for (const item of order) {
        const mask = new Uint8Array(count);
        for (let p = 0; p < count; p++) if (labels[p] === item.i) mask[p] = 1;
        const traced = traceMask(mask, width, height, {
          specklePx,
          smoothness,
          cornerSharpness,
          precision,
          collectNodes: !!opts.collectNodes
        });
        if (traced.d) {
          layers.push({ color: item.hex, d: traced.d, pathCount: traced.pathCount, nodeCount: traced.nodeCount });
          totalPaths += traced.pathCount;
          totalNodes += traced.nodeCount;
          if (opts.collectNodes && allNodes.length < 2500) {
            allNodes.push(...traced.nodes.slice(0, 2500 - allNodes.length));
          }
        }
      }
    }

    const svg = buildSvg(layers, width, height, mode);
    const byteSize = typeof TextEncoder !== 'undefined'
      ? new TextEncoder().encode(svg).length
      : svg.length;
    const elapsedMs = Math.max(0, Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0));

    return {
      svg,
      width,
      height,
      mode,
      layers,
      pathCount: totalPaths,
      nodeCount: totalNodes,
      byteSize,
      elapsedMs,
      thresholdUsed,
      bgClusterRemoved,
      palette: layers.map(l => l.color),
      nodes: allNodes
    };
  }

  function buildSvg(layers, width, height, mode) {
    const body = layers.map(l => {
      const seam = mode === 'color'
        ? ` stroke="${l.color}" stroke-width="0.65" stroke-linejoin="round" paint-order="stroke"`
        : '';
      return `  <path fill="${l.color}" fill-rule="evenodd"${seam} d="${l.d}"/>`;
    }).join('\n');
    return `<?xml version="1.0" encoding="UTF-8"?>\n` +
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">\n` +
      (body ? body + '\n' : '') +
      `</svg>\n`;
  }

  const api = {
    otsuThreshold,
    traceImage,
    traceMask,
    extractContours,
    buildSvg
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.VectorTracer = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
