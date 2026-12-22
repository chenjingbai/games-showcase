// instruments.js — named weather instruments: XWIND / ICE / DE-ICE / RAIN.
export function drawNamedWeatherInstruments(ctx, W, H, st, fx) {
  const u = H / 720, x = 30 * u, y = H - 206 * u, w = 400 * u;
  ctx.beginPath(); ctx.roundRect(x, y, w, 32 * u, 9);
  ctx.fillStyle = 'rgba(10,18,32,0.18)'; ctx.fill();
  ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
  ctx.shadowColor = 'rgba(6,4,20,0.9)'; ctx.shadowBlur = 3 * u; ctx.shadowOffsetY = 1.4;
  const wind = st.windNow ? Math.round(st.windNow.speed || 0) : 0, dim = 'rgba(190,220,245,0.8)';
  const parts = [
    ['XWIND ', dim],
    [`${wind} m/s${st.windNow && st.windNow.from ? ' ' + st.windNow.from : ''}`, wind > 13 ? '#ffb37a' : '#8fd8ff'],
    ['  ·  ICE/DE-ICE ', dim],
    [`${Math.round(st.icing || 0)}%${fx && fx.deIceRate ? ' ON' : ''}`, (st.icing || 0) > 40 ? '#ff8fa3' : '#a5f3fc'],
    ['  ·  WEATHER FX ', dim],
    [fx ? fx.label : 'CLEAR AIR', '#ffd873'],
  ];
  let fs = 12.5 * u;
  const setF = () => { ctx.font = `bold ${fs}px Verdana`; };
  setF();
  while (parts.reduce((a, p) => a + ctx.measureText(p[0]).width, 0) > w - 26 * u && fs > 9 * u) { fs -= 0.5 * u; setF(); }
  let cx = x + 13 * u;
  for (const [t, c] of parts) { ctx.fillStyle = c; ctx.fillText(t, cx, y + 16 * u); cx += ctx.measureText(t).width; }
  ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
}