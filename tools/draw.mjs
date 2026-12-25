// Draws pixel art from simple shapes. Each shape is a function that gives the
// distance from a point to its edge, negative inside, so outlines and shading
// come for free. Colors are single letters; "." is empty.

export const ellipse = (cx, cy, rx, ry = rx) => (x, y) =>
  (Math.hypot((x - cx) / rx, (y - cy) / ry) - 1) * Math.min(rx, ry);

// A limb: a line from one point to another, with a thickness at each end.
export const limb = (x1, y1, r1, x2, y2, r2 = r1) => (x, y) => {
  const dx = x2 - x1, dy = y2 - y1;
  const t = Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(x - x1 - t * dx, y - y1 - t * dy) - r1 - t * (r2 - r1);
};

// Corners as [x, y] pairs; "round" softens them.
export const polygon = (points, round = 0) => (x, y) => {
  let d = Infinity, inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const [ax, ay] = points[i], [bx, by] = points[j];
    const ex = bx - ax, ey = by - ay;
    const t = Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey || 1)));
    d = Math.min(d, Math.hypot(x - ax - t * ex, y - ay - t * ey));
    if ((ay > y) !== (by > y) && x < ex * (y - ay) / ey + ax) inside = !inside;
  }
  return (inside ? -d : d) - round;
};

export const union = (...shapes) => (x, y) => Math.min(...shapes.map((s) => s(x, y)));
export const overlap = (...shapes) => (x, y) => Math.max(...shapes.map((s) => s(x, y)));
export const without = (a, b) => (x, y) => Math.max(a(x, y), -b(x, y));

export class Canvas {
  constructor(width, height) {
    Object.assign(this, { width, height, turn: 0, scale: 1, pivot: [0, 0], move: [0, 0] });
    this.rows = Array.from({ length: height }, () => Array(width).fill('.'));
  }

  // Everything drawn after this is turned (in degrees) and scaled around a
  // point, then moved. Used for falling down.
  pose({ turn = 0, scale = 1, pivot = [0, 0], move = [0, 0] }) {
    Object.assign(this, { turn: turn * Math.PI / 180, scale, pivot, move });
  }

  // color: inside. line: the outline, or null. shade: a second color for the
  // side away from the light, "deep" pixels wide.
  draw(shape, color, { line = 'K', width = 1, shade, deep = 2.5 } = {}) {
    const cos = Math.cos(this.turn), sin = Math.sin(this.turn);
    for (let py = 0; py < this.height; py++) for (let px = 0; px < this.width; px++) {
      const qx = (px + 0.5 - this.pivot[0] - this.move[0]) / this.scale;
      const qy = (py + 0.5 - this.pivot[1] - this.move[1]) / this.scale;
      const x = qx * cos + qy * sin + this.pivot[0], y = qy * cos - qx * sin + this.pivot[1];
      const d = shape(x, y) * this.scale;
      // Far away, so skip ahead: d shrinks by about 1 per pixel, or at most 3 in
      // shapes that are not true distances.
      if (d >= 0.1) { px += Math.max(0, Math.ceil((d - 0.1) / 3) - 1); continue; }
      let c = color;
      if (line && d > 0.1 - width) c = line;
      else if (shade && shape(x + deep * 0.8, y + deep * 0.6) > -width) c = shade;
      this.rows[py][px] = c;
    }
  }

  dots(color, ...points) {
    for (const [x, y] of points) if (this.rows[y]?.[x] !== undefined) this.rows[y][x] = color;
  }

  mirror() {
    const out = new Canvas(this.width, this.height);
    out.rows = this.rows.map((r) => [...r].reverse());
    return out;
  }

  toString() { return this.rows.map((r) => r.join('')).join('\n'); }
}
