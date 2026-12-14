// One small drawing language shared by the API and the browser. Never accept markup.
const within = (n, max, min = 0) => Number.isFinite(n) && n >= min && n <= max;
const point = (x, y) => within(x, 600) && within(y, 500);
const label = (s, max) => typeof s === "string" && s.trim() && s.length <= max && !/[<>\p{Cc}]/u.test(s);
const only = (obj, allowed) => Object.keys(obj).every(key => allowed.includes(key));

function validCommand(c) {
  if (!c || typeof c !== "object" || Array.isArray(c)) return false;
  if (c.shade !== undefined && (!Number.isInteger(c.shade) || !within(c.shade, 3))) return false;
  if (c.strokeWidth !== undefined && !within(c.strokeWidth, 4, 0.5)) return false;
  const fields = (...keys) => only(c, ["type", "shade", "strokeWidth", ...keys]);
  switch (c.type) {
    case "arrow":
    case "line":
      return fields("x1", "y1", "x2", "y2") && point(c.x1, c.y1) && point(c.x2, c.y2);
    case "ellipse":
      return fields("cx", "cy", "rx", "ry") && point(c.cx, c.cy)
        && within(c.rx, Math.min(c.cx, 600 - c.cx), 0.1)
        && within(c.ry, Math.min(c.cy, 500 - c.cy), 0.1);
    case "rect":
      return fields("x", "y", "width", "height") && point(c.x, c.y)
        && within(c.width, 600 - c.x, 0.1) && within(c.height, 500 - c.y, 0.1);
    case "curve":
    case "polygon":
      return fields("points") && Array.isArray(c.points) && within(c.points.length, 40, 3)
        && c.points.every(p => Array.isArray(p) && p.length === 2 && point(p[0], p[1]));
    case "text":
      return fields("x", "y", "text") && point(c.x, c.y) && label(c.text, 54);
    default:
      return false;
  }
}

export function validateDrawing(raw) {
  if (!raw || !only(raw, ["title", "commands"]) || !label(raw.title, 100)
    || !Array.isArray(raw.commands) || !within(raw.commands.length, 96, 1)
    || !raw.commands.every(validCommand) || !raw.commands.some(c => c.type !== "text")) return null;
  return raw;
}
