// The Thousand Reefs: seven island strips, ten dawn mail sorties, fourteen refits.
// Coordinates are metres in a flat chart; heading 0 is north (-y), angles in radians.

export const STRIPS = [
  { id: 'home',   name: 'Tideline Home',  x: 0,     y: 0,     hdg: 0.4,  len: 640, kind: 'depot' },
  { id: 'coral',  name: 'Coral Cay',      x: 2600,  y: -3400, hdg: -0.7, len: 520, kind: 'village' },
  { id: 'lantern',name: 'Lantern Rock',   x: -4200, y: -5600, hdg: 1.1,  len: 460, kind: 'lighthouse' },
  { id: 'mangrove',name:'Mangrove Bend',  x: 6100,  y: -8200, hdg: 0.2,  len: 560, kind: 'clinic' },
  { id: 'turtle', name: 'Turtle Shoal',   x: -1800, y: -10800,hdg: -1.3, len: 480, kind: 'village' },
  { id: 'widow',  name: "Widow's Tooth",  x: 4800,  y: -13800,hdg: 0.9,  len: 430, kind: 'mine' },
  { id: 'far',    name: 'Far Anchorage',  x: -600,  y: -17200,hdg: -0.2, len: 700, kind: 'depot' },
];

export const ISLANDS = [
  { x: 0, y: 0, r: 1500, h: 60, palms: 26 }, { x: 2600, y: -3400, r: 1100, h: 44, palms: 18 },
  { x: -4200, y: -5600, r: 900, h: 150, palms: 10 }, { x: 6100, y: -8200, r: 1300, h: 52, palms: 30 },
  { x: -1800, y: -10800, r: 1000, h: 38, palms: 16 }, { x: 4800, y: -13800, r: 850, h: 210, palms: 6 },
  { x: -600, y: -17200, r: 1600, h: 70, palms: 24 }, { x: -6500, y: -1800, r: 1200, h: 90, palms: 14 },
  { x: 7200, y: -2600, r: 1000, h: 66, palms: 15 }, { x: 1200, y: -7000, r: 800, h: 34, palms: 12 },
  { x: -7200, y: -9800, r: 1400, h: 120, palms: 18 }, { x: 9000, y: -11800, r: 1100, h: 58, palms: 13 },
  { x: -5200, y: -14800, r: 950, h: 84, palms: 11 }, { x: 2600, y: -19800, r: 1250, h: 64, palms: 17 },
];

export function terrainHeight(x, y) {
  let h = 0;
  for (const isl of ISLANDS) {
    const dx = x - isl.x, dy = y - isl.y;
    const d = Math.hypot(dx, dy);
    if (d < isl.r) {
      const t = 1 - d / isl.r;
      h = Math.max(h, isl.h * t * t * (3 - 2 * t));
    }
  }
  return h;
}

// Each sortie: fly from `from` to `to`, threading `rings` tide-rings on the way.
// kind: mail (land), drop (release cargo over the ring), medevac (land, then return),
// night (lanterns only), storm (a front closes the direct route).
export const SORTIES = [
  { title: 'First Light Post',    from: 'home',    to: 'coral',    rings: 3, kind: 'mail',    pay: 40,  wind: 2,  brief: 'Birthday letters and a sack of rice for Coral Cay. Gentle dawn, learn the rings.' },
  { title: 'Lantern Oil',         from: 'coral',   to: 'lantern',  rings: 4, kind: 'mail',    pay: 55,  wind: 4,  brief: 'Lamp oil for the lighthouse keeper. The rock strip is short — come in slow.' },
  { title: 'Clinic Run',          from: 'lantern', to: 'mangrove', rings: 4, kind: 'medevac', pay: 80,  wind: 5,  brief: 'Serum out to Mangrove Bend, a feverish ferryman back. Two landings, one clock.' },
  { title: 'Turtle Post',         from: 'mangrove',to: 'turtle',   rings: 5, kind: 'drop',    pay: 70,  wind: 6,  brief: 'No strip time today: drop the mail buoy through the last ring over Turtle Shoal.' },
  { title: 'The Squall Line',     from: 'turtle',  to: 'widow',    rings: 5, kind: 'storm',   pay: 110, wind: 9,  brief: 'A squall front is closing the direct route to the mine. Push through or divert south.' },
  { title: 'Night Ferry',         from: 'widow',   to: 'far',      rings: 4, kind: 'night',   pay: 120, wind: 5,  brief: 'Dusk departure, lanterns on the strip at Far Anchorage. Trust the instruments.' },
  { title: 'Reef Survey',         from: 'far',     to: 'turtle',   rings: 7, kind: 'mail',    pay: 95,  wind: 6,  brief: 'Chart the new reef cuts ring by ring on the way back south.' },
  { title: 'Second Squall',       from: 'turtle',  to: 'mangrove', rings: 6, kind: 'storm',   pay: 140, wind: 11, brief: 'The front is back and wider. Fuel is a decision now, not a gauge.' },
  { title: 'The Long Return',     from: 'mangrove',to: 'coral',    rings: 6, kind: 'medevac', pay: 150, wind: 7,  brief: 'A diver with the bends at Coral Cay needs the chamber at Home. Land, load, return.' },
  { title: 'Tideline Dawn',       from: 'coral',   to: 'home',     rings: 8, kind: 'storm',   pay: 200, wind: 12, brief: 'Season finale: every letter on the reefs, one front, one dawn. Bring her home.' },
];

export const REFITS = [
  { id: 'tank',    name: 'Long-range tank',    cost: 60,  desc: '+45% fuel' },
  { id: 'prop',    name: 'Reef prop',          cost: 70,  desc: '+12% thrust, quicker climb' },
  { id: 'flaps',   name: 'Barn-door flaps',    cost: 55,  desc: 'Stall 15% slower, shorter landings' },
  { id: 'hull',    name: 'Plated hull',        cost: 65,  desc: 'Damage taken halved' },
  { id: 'gyro',    name: 'Brass gyro',         cost: 50,  desc: 'Steadier in gusts and rain' },
  { id: 'lamp',    name: 'Search lamp',        cost: 45,  desc: 'Rings glow through storm murk' },
  { id: 'sails',   name: 'Canvas wing sails',  cost: 80,  desc: '+10% cruise, less drag in turns' },
  { id: 'skids',   name: 'Reef skids',         cost: 40,  desc: 'Rough strips forgive hard arrivals' },
  { id: 'radio',   name: 'Valve radio',        cost: 35,  desc: 'Divert calls come earlier' },
  { id: 'compass', name: 'Sun compass',        cost: 30,  desc: 'Objective arrow never lies' },
  { id: 'pump',    name: 'Bilge pump',         cost: 38,  desc: 'Slow self-repair in flight' },
  { id: 'crates',  name: 'Mail crates',        cost: 42,  desc: '+25% pay per sortie' },
  { id: 'trim',    name: 'Trim tabs',          cost: 48,  desc: 'Pitch holds itself level' },
  { id: 'engine',  name: 'Overhauled engine',  cost: 120, desc: '+20% thrust, sips fuel' },
];

export const stripById = (id) => STRIPS.find((s) => s.id === id);

export function ringRoute(from, to, count, seed) {
  const a = stripById(from), b = stripById(to);
  const rings = [];
  let s = seed * 2654435761 % 4294967296;
  const rnd = () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; };
  for (let i = 0; i < count; i++) {
    const t = (i + 1) / (count + 1);
    const bend = Math.sin(t * Math.PI) * (rnd() - 0.5) * 2600;
    const dx = b.x - a.x, dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    rings.push({
      x: a.x + dx * t + (-dy / len) * bend,
      y: a.y + dy * t + (dx / len) * bend,
      alt: 260 + rnd() * 420,
      r: 95,
      done: false,
    });
  }
  return rings;
}
