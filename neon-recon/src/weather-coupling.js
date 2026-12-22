// weather-coupling.js — weather changes how the jet flies, not just looks.
export function evaluateWeatherCoupling(lv, plane, icing, wind) {
  const w = lv ? lv.weather : 'clear';
  const ice = Math.max(0, Math.min(100, icing || 0)) / 100;
  return {
    rainDrag: w === 'rain' ? 0.16 : 0,
    runwayFriction: w === 'rain' ? 0.55 : 1,
    liftLoss: ice * 0.38,
    deIceRate: w === 'snow' && plane.alt < 120 ? 3.4 : 0,
    crosswindYaw: wind ? (wind.speed || 0) * 0.0016 : 0,
    label: w === 'rain' ? 'RAIN DRAG · SLICK'
      : w === 'snow' ? (plane.alt < 120 ? 'DE-ICE · LIFT BACK' : 'ICING · LIFT LOSS')
      : w === 'fog' ? 'FOG · GUST SHEAR' : w === 'night' ? 'POLAR NIGHT' : 'CLEAR AIR',
  };
}
export function applyWeatherCouplingToFlight(plane, fx, dt) {
  if (plane.grounded) { plane.speed = Math.max(0, plane.speed - plane.speed * fx.runwayFriction * dt * 0.5); return; }
  plane.speed = Math.max(24, plane.speed - plane.speed * fx.rainDrag * dt);
  plane.alt -= fx.liftLoss * 9 * dt;
  plane.heading += fx.crosswindYaw * dt * (plane.bank >= 0 ? 1 : -1);
}