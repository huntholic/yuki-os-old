// Offline unit conversion for Yuki Command: "10 km to mi", "72 f in c", "2.5 gb to mb".

const U = {
  length: { m: 1, km: 1000, cm: 0.01, mm: 0.001, mi: 1609.344, yd: 0.9144, ft: 0.3048, in: 0.0254 },
  mass: { kg: 1, g: 0.001, mg: 1e-6, lb: 0.45359237, oz: 0.028349523125, t: 1000 },
  data: { b: 1, kb: 1e3, mb: 1e6, gb: 1e9, tb: 1e12, kib: 1024, mib: 1024 ** 2, gib: 1024 ** 3, tib: 1024 ** 4 },
  time: { s: 1, ms: 0.001, min: 60, h: 3600, d: 86400, wk: 604800 },
  speed: { 'm/s': 1, 'km/h': 1 / 3.6, mph: 0.44704, kn: 0.514444 },
  volume: { l: 1, ml: 0.001, gal: 3.785411784, cup: 0.2365882365 },
};
const ALIAS = {
  meter: 'm', meters: 'm', metre: 'm', metres: 'm', kilometer: 'km', kilometers: 'km', kms: 'km', mile: 'mi', miles: 'mi', feet: 'ft', foot: 'ft', inch: 'in', inches: 'in', yard: 'yd', yards: 'yd', centimeter: 'cm', centimeters: 'cm',
  kilo: 'kg', kilos: 'kg', kilogram: 'kg', kilograms: 'kg', gram: 'g', grams: 'g', pound: 'lb', pounds: 'lb', lbs: 'lb', ounce: 'oz', ounces: 'oz',
  byte: 'b', bytes: 'b', kilobyte: 'kb', megabyte: 'mb', megabytes: 'mb', gigabyte: 'gb', gigabytes: 'gb', terabyte: 'tb',
  sec: 's', secs: 's', second: 's', seconds: 's', mins: 'min', minute: 'min', minutes: 'min', hr: 'h', hrs: 'h', hour: 'h', hours: 'h', day: 'd', days: 'd', week: 'wk', weeks: 'wk',
  kmh: 'km/h', kph: 'km/h', 'km/hr': 'km/h', knots: 'kn', knot: 'kn',
  liter: 'l', liters: 'l', litre: 'l', litres: 'l', gallon: 'gal', gallons: 'gal', cups: 'cup',
  celsius: 'c', '°c': 'c', fahrenheit: 'f', '°f': 'f', kelvin: 'k',
};
const TEMP = ['c', 'f', 'k'];
const norm = u => { const x = u.toLowerCase(); return ALIAS[x] ?? x; };
const kindOf = u => Object.keys(U).find(k => u in U[k]) ?? (TEMP.includes(u) ? 'temperature' : null);

function temp(v, from, to) {
  const c = from === 'c' ? v : from === 'f' ? (v - 32) * 5 / 9 : v - 273.15;
  return to === 'c' ? c : to === 'f' ? c * 9 / 5 + 32 : c + 273.15;
}

/** @returns {{value:number, from:string, to:string, result:number, kind:string}|null} */
export function convert(query) {
  const m = String(query).trim().toLowerCase().match(/^(-?\d+(?:\.\d+)?)\s*([a-z°/]+)\s+(?:to|in|as|into)\s+([a-z°/]+)$/);
  if (!m) return null;
  const value = parseFloat(m[1]), from = norm(m[2]), to = norm(m[3]);
  const kf = kindOf(from), kt = kindOf(to);
  if (!kf || kf !== kt) return null;
  const result = kf === 'temperature' ? temp(value, from, to) : value * U[kf][from] / U[kf][to];
  return { value, from, to, result, kind: kf };
}

export function formatConversion(c) {
  const r = Math.abs(c.result) >= 1000 ? +c.result.toFixed(2) : +c.result.toPrecision(6);
  const unit = u => (TEMP.includes(u) ? '°' + u.toUpperCase() : u);
  return `${c.value} ${unit(c.from)} = ${r.toLocaleString('en-US')} ${unit(c.to)}`;
}
