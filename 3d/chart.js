// Theme colours and a small canvas line chart, shared by the model pages.
export function theme() {
  const cs = getComputedStyle(document.documentElement);
  const v = (n, d) => (cs.getPropertyValue(n) || d).trim() || d;
  return { text: v("--text", "#3e4146"), gray: v("--gray", "#8a847c"), line: v("--light-gray", "#d2cbc1"), primary: v("--primary", "#6d8593"), font: v("--code", "monospace") };
}
export const COL = ["#6d8593", "#c0755f", "#8fae8b", "#d9a275", "#8b7a9c", "#7f9fb0"];
function ticks(min, max, n = 5) {
  const span = max - min, m = Math.pow(10, Math.floor(Math.log10(span / n)));
  const st = [1, 2, 2.5, 5, 10].map((k) => k * m).find((s) => span / s <= n);
  const out = [];
  for (let v = Math.ceil(min / st - 1e-9) * st; v <= max + 1e-9; v += st) out.push(+v.toFixed(10));
  return out;
}
export function chart(cv, cfg) {
  const T = theme(), pr = Math.min(window.devicePixelRatio || 1, 2), W = cv.clientWidth, H = cv.clientHeight;
  if (!W || !H) return;
  cv.width = W * pr; cv.height = H * pr;
  const c = cv.getContext("2d");
  c.setTransform(pr, 0, 0, pr, 0, 0); c.clearRect(0, 0, W, H); c.font = `11px ${T.font}`;
  const L = 52, R = 12, Tp = 12, B = 36, pw = W - L - R, ph = H - Tp - B;
  const lx = (x) => (cfg.logx ? Math.log10(x) : x);
  const [x0, x1] = cfg.xr.map(lx), [y0, y1] = cfg.yr;
  const X = (x) => L + ((lx(x) - x0) / (x1 - x0)) * pw, Y = (y) => Tp + (1 - (y - y0) / (y1 - y0)) * ph;
  c.strokeStyle = T.line; c.fillStyle = T.gray; c.lineWidth = 1;
  const xt = cfg.logx ? cfg.xticks : ticks(cfg.xr[0], cfg.xr[1]);
  for (const t of xt) { const x = X(t); c.beginPath(); c.moveTo(x, Tp); c.lineTo(x, Tp + ph); c.globalAlpha = 0.35; c.stroke(); c.globalAlpha = 1; c.textAlign = "center"; c.fillText(cfg.xfmt ? cfg.xfmt(t) : String(t), x, Tp + ph + 14); }
  for (const t of ticks(y0, y1)) { const y = Y(t); c.beginPath(); c.moveTo(L, y); c.lineTo(L + pw, y); c.globalAlpha = 0.35; c.stroke(); c.globalAlpha = 1; c.textAlign = "right"; c.fillText(String(t), L - 6, y + 4); }
  c.textAlign = "center"; c.fillText(cfg.xl, L + pw / 2, H - 6);
  c.save(); c.translate(12, Tp + ph / 2); c.rotate(-Math.PI / 2); c.fillText(cfg.yl, 0, 0); c.restore();
  c.save(); c.beginPath(); c.rect(L, Tp, pw, ph); c.clip();
  cfg.series.forEach((s, k) => {
    c.strokeStyle = s.color || COL[k % COL.length]; c.lineWidth = 2; c.setLineDash(s.dash || []);
    c.beginPath(); let on = false;
    s.pts.forEach(([x, y]) => { if (!Number.isFinite(y)) { on = false; return; } on ? c.lineTo(X(x), Y(y)) : c.moveTo(X(x), Y(y)); on = true; });
    c.stroke(); c.setLineDash([]);
    (s.marks || []).forEach(([x, y]) => { c.fillStyle = s.color || COL[k % COL.length]; c.beginPath(); c.arc(X(x), Y(y), 3.5, 0, 7); c.fill(); });
  });
  c.restore();
  // legend
  let lxp = L + 8, lyp = Tp + 14;
  c.textAlign = "left";
  cfg.series.forEach((s, k) => {
    if (!s.name) return;
    c.strokeStyle = s.color || COL[k % COL.length]; c.lineWidth = 2; c.setLineDash(s.dash || []);
    c.beginPath(); c.moveTo(lxp, lyp - 4); c.lineTo(lxp + 18, lyp - 4); c.stroke(); c.setLineDash([]);
    c.fillStyle = T.text; c.fillText(s.name, lxp + 24, lyp); lyp += 15;
  });
}
