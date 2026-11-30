// Ridge Rush tuning data. Mirrors Assets/Scripts/Data/DefaultContent.cs (Unity version).
// Units: metres, kilograms, seconds. Wheel speed in degrees per second.
(function () {
  'use strict';
  function W(x, y, r, mass, driven, share) { return { x: x, y: y, r: r, mass: mass, driven: driven, share: share === undefined ? 1 : share }; }
  function V(x, y) { return [x, y]; }

  var upgradesDefault = { engineTorque: 0.10, engineSpeed: 0.04, suspFreq: 0.03, suspDamp: 0.025, grip: 0.05, fuel: 0.12, growth: 1.45 };

  window.RR_VEHICLES = [
    { id: 'jeep', name: 'Starter Jeep', shape: 'jeep', unlockCost: 0,
      outline: [V(-1.45, -0.3), V(1.45, -0.3), V(1.52, 0.02), V(1.3, 0.2), V(0.5, 0.26), V(-1.45, 0.32)],
      mass: 1.6, com: V(0, -0.25), angDamp: 0.3, body: '#F2B33D', accent: '#2F6F8F', trim: '#3B3B3B',
      wheels: [W(-0.95, -0.42, 0.45, 0.3, true), W(1.0, -0.42, 0.45, 0.3, true)],
      freq: 4.5, damp: 0.55, torque: 5.5, wheelSpeed: 1300, reverse: 0.45, brake: 9, air: 3.5, tilt: 1.0, grip: 0.95,
      fuel: 28, burnIdle: 0.2, burnThrottle: 0.8,
      seat: V(-0.3, 0.15), head: V(-0.25, 0.95), hand: V(0.3, 0.45), headR: 0.27, driverFront: false,
      upgradeBase: 150, engineHz: 42, pitchMin: 0.6, pitchMax: 1.9 },
    { id: 'dirtbike', name: 'Dirt Bike', shape: 'bike', unlockCost: 2500,
      outline: [V(-0.65, -0.2), V(0.7, -0.15), V(0.55, 0.3), V(-0.1, 0.35), V(-0.6, 0.2)],
      mass: 0.6, com: V(0, 0), angDamp: 0.4, body: '#D9433B', accent: '#FFFFFF', trim: '#2A2A2A',
      wheels: [W(-0.75, -0.4, 0.42, 0.2, true), W(0.8, -0.4, 0.42, 0.2, false)],
      freq: 5, damp: 0.5, torque: 6.5, wheelSpeed: 1500, reverse: 0.45, brake: 6, air: 1.6, tilt: 1.1, grip: 1.0,
      fuel: 18, burnIdle: 0.12, burnThrottle: 0.5,
      seat: V(-0.15, 0.25), head: V(0.05, 1.1), hand: V(0.55, 0.65), headR: 0.25, driverFront: true,
      upgradeBase: 200, engineHz: 58, pitchMin: 0.7, pitchMax: 2.3 },
    { id: 'tractor', name: 'Tractor', shape: 'tractor', unlockCost: 6000,
      outline: [V(-1.0, -0.25), V(1.2, -0.25), V(1.3, 0.15), V(0.2, 0.3), V(-1.0, 0.3)],
      mass: 2.4, com: V(-0.2, -0.2), angDamp: 0.3, body: '#3FA34D', accent: '#F5D547', trim: '#2B2B2B',
      wheels: [W(-0.75, -0.25, 0.85, 0.6, true, 1.3), W(1.0, -0.65, 0.45, 0.25, true, 0.5)],
      freq: 4, damp: 0.7, torque: 14, wheelSpeed: 650, reverse: 0.45, brake: 16, air: 5, tilt: 1.2, grip: 1.2,
      fuel: 40, burnIdle: 0.15, burnThrottle: 0.7,
      seat: V(-0.6, 0.3), head: V(-0.55, 1.1), hand: V(-0.05, 0.6), headR: 0.27, driverFront: false,
      upgradeBase: 300, engineHz: 30, pitchMin: 0.55, pitchMax: 1.5 },
    { id: 'racekart', name: 'Race Kart', shape: 'kart', unlockCost: 15000,
      outline: [V(-1.0, -0.12), V(1.1, -0.12), V(1.2, 0.05), V(0.4, 0.12), V(-1.0, 0.15)],
      mass: 1.0, com: V(0, -0.1), angDamp: 0.3, body: '#2F80ED', accent: '#FF5A5F', trim: '#1F1F1F',
      wheels: [W(-0.75, -0.18, 0.28, 0.15, true), W(0.8, -0.18, 0.28, 0.15, true)],
      freq: 7, damp: 0.7, torque: 3.5, wheelSpeed: 3000, reverse: 0.45, brake: 5, air: 2, tilt: 0.6, grip: 1.1,
      fuel: 20, burnIdle: 0.2, burnThrottle: 1.0,
      seat: V(-0.3, 0.05), head: V(-0.25, 0.68), hand: V(0.25, 0.25), headR: 0.24, driverFront: false,
      upgradeBase: 450, engineHz: 64, pitchMin: 0.75, pitchMax: 2.4 },
    { id: 'monster', name: 'Monster Truck', shape: 'monster', unlockCost: 30000,
      outline: [V(-1.5, -0.2), V(1.55, -0.2), V(1.6, 0.25), V(1.0, 0.35), V(-1.5, 0.4)],
      mass: 2.6, com: V(0, -0.15), angDamp: 0.3, body: '#7B4FD1', accent: '#8EE04F', trim: '#222222',
      wheels: [W(-1.05, -0.55, 0.8, 0.55, true), W(1.1, -0.55, 0.8, 0.55, true)],
      freq: 3.2, damp: 0.45, torque: 16, wheelSpeed: 1000, reverse: 0.45, brake: 18, air: 9, tilt: 2, grip: 1.05,
      fuel: 36, burnIdle: 0.3, burnThrottle: 1.2,
      seat: V(-0.3, 0.35), head: V(-0.25, 1.2), hand: V(0.3, 0.65), headR: 0.28, driverFront: false,
      upgradeBase: 600, engineHz: 34, pitchMin: 0.55, pitchMax: 1.6 },
    { id: 'rover', name: 'Moon Rover', shape: 'rover', unlockCost: 60000,
      outline: [V(-1.3, -0.15), V(1.3, -0.15), V(1.35, 0.15), V(-1.3, 0.2)],
      mass: 1.2, com: V(0, -0.1), angDamp: 0.3, body: '#E9EEF2', accent: '#F28C28', trim: '#5A6772',
      wheels: [W(-1.05, -0.45, 0.38, 0.2, true, 0.8), W(0, -0.45, 0.38, 0.2, true, 0.8), W(1.05, -0.45, 0.38, 0.2, true, 0.8)],
      freq: 2.6, damp: 0.5, torque: 3, wheelSpeed: 1300, reverse: 0.45, brake: 6, air: 2.5, tilt: 0.8, grip: 1.0,
      fuel: 32, burnIdle: 0.1, burnThrottle: 0.5,
      seat: V(0, 0.15), head: V(0.05, 0.95), hand: V(0.5, 0.45), headR: 0.3, driverFront: false,
      upgradeBase: 800, engineHz: 48, pitchMin: 0.6, pitchMax: 1.9 },
  ].map(function (v) { v.up = upgradesDefault; return v; });

  function O(wl, amp, kind) { return { wl: wl, amp: amp, kind: kind || 'smooth' }; }

  window.RR_STAGES = [
    { id: 'meadow', bridgeChance: 0.5, name: 'Clover Meadow', unlockCost: 0,
      octaves: [O(60, 4), O(22, 1.5), O(8, 0.25)], flat: 20, diffPerKm: 0.45, maxDiff: 2.6, uphill: 0,
      feature: null, friction: 1.0, gravity: 1.0,
      // the first 200 m teach air control: three kickers, then one steep hill (good air control earns ~5x the stunt points)
      intro: [{ kind: 'kick', x: 62, len: 5, h: 2.0 }, { kind: 'kick', x: 100, len: 5, h: 2.8 }, { kind: 'kick', x: 140, len: 5, h: 3.4 }, { kind: 'hill', x: 180, w: 7, h: 4.5 }],
      sky: ['#6EC6FF', '#CFF1FF'], skyBody: 'sun', stars: false,
      ground: { surface: '#6CC24A', edge: '#3E8E2F', fill: '#8B5A3C', deep: '#5E3B26' }, hills: ['#A5DDB0', '#7CC583'],
      particles: 'dust', particleColor: '#B9895B', deco: 'trees', decoColor: '#4FA845', decoDensity: 0.25,
      fuel: [190, 100, 600], coinSpacing: 55, music: { root: 60, scale: 'majorPenta', tempo: 88, timbre: 'soft' } },
    { id: 'desert', bridgeChance: 0.35, name: 'Amber Dunes', unlockCost: 1500,
      octaves: [O(75, 5.5), O(28, 1.8), O(11, 0.3, 'ridged')], flat: 20, diffPerKm: 0.4, maxDiff: 2.4, uphill: 0,
      feature: null, friction: 0.55, gravity: 1.0,
      sky: ['#FFB35C', '#FFE7B0'], skyBody: 'sun', stars: false,
      ground: { surface: '#F2C46D', edge: '#D9A24E', fill: '#E0A458', deep: '#B5763A' }, hills: ['#F7D69A', '#EDBF77'],
      particles: 'sand', particleColor: '#E8C07D', deco: 'cacti', decoColor: '#5E9E4A', decoDensity: 0.12,
      fuel: [200, 105, 620], coinSpacing: 55, music: { root: 62, scale: 'minorPenta', tempo: 76, timbre: 'pluck' } },
    { id: 'snowpeak', bridgeChance: 0.4, name: 'Frostcap Peak', unlockCost: 5000,
      octaves: [O(50, 3.5), O(18, 1.4, 'ridged'), O(6, 0.2)], flat: 20, diffPerKm: 0.35, maxDiff: 2.0, uphill: 0.035,
      feature: null, friction: 0.3, gravity: 1.0,
      sky: ['#8FB8E8', '#EAF5FF'], skyBody: 'paleSun', stars: false,
      ground: { surface: '#FFFFFF', edge: '#BFD8EE', fill: '#8AA6C1', deep: '#5D7A96' }, hills: ['#D8E8F6', '#BCD5EC'],
      particles: 'snow', particleColor: '#FFFFFF', deco: 'pines', decoColor: '#2E6B4F', decoDensity: 0.2,
      fuel: [180, 90, 560], coinSpacing: 55, music: { root: 64, scale: 'major', tempo: 70, timbre: 'bell' } },
    { id: 'canyon', bridgeChance: 0.55, name: 'Redrock Canyon', unlockCost: 12000, recommend: 'monster',
      octaves: [O(45, 4), O(16, 1.6, 'ridged'), O(6, 0.3)], flat: 20, diffPerKm: 0.35, maxDiff: 2.0, uphill: 0,
      feature: { kind: 'cliffs', spacing: 70, chance: 0.55, depth: [2.5, 6], width: 1.8 }, friction: 0.95, gravity: 1.0,
      sky: ['#F7A072', '#FFDCB8'], skyBody: 'sun', stars: false,
      ground: { surface: '#C8553D', edge: '#8F3B2A', fill: '#D97E4A', deep: '#A0522D' }, hills: ['#EBAA82', '#DB8E63'],
      particles: 'gravel', particleColor: '#B5653F', deco: 'rocks', decoColor: '#9C4A33', decoDensity: 0.15,
      fuel: [190, 95, 580], coinSpacing: 55, music: { root: 57, scale: 'dorian', tempo: 80, timbre: 'pluck' } },
    { id: 'moonbase', bridgeChance: 0.3, name: 'Moon Base Selene', unlockCost: 25000, recommend: 'rover',
      octaves: [O(55, 4), O(20, 1.2)], flat: 20, diffPerKm: 0.3, maxDiff: 1.8, uphill: 0,
      feature: { kind: 'craters', spacing: 45, chance: 0.6, depth: [1.2, 3.0], width: 6 }, friction: 0.8, gravity: 0.3,
      sky: ['#0B1033', '#2A2F5E'], skyBody: 'planet', stars: true,
      ground: { surface: '#C9CED6', edge: '#8D95A3', fill: '#9AA1AD', deep: '#5F6673' }, hills: ['#3B4170', '#565D8A'],
      particles: 'moon', particleColor: '#D8DCE3', deco: 'antennas', decoColor: '#AEB6C4', decoDensity: 0.06,
      fuel: [220, 100, 650], coinSpacing: 55, music: { root: 53, scale: 'lydian', tempo: 64, timbre: 'pad' } },
  ];

  window.RR_OUTFITS = [
    { id: 'classic', cost: 0, style: 'helmet', headwear: '#F28C28', accent: '#2D3A4A', jacket: '#2F6F8F', scarf: '#E5484D' },
    { id: 'explorer', cost: 1500, style: 'hat', headwear: '#C9A66B', accent: '#7A5C35', jacket: '#6B8E4E', scarf: '#F2D16B' },
    { id: 'frost', cost: 3000, style: 'beanie', headwear: '#3D7DD8', accent: '#FFFFFF', jacket: '#E9EEF2', scarf: '#3D7DD8' },
    { id: 'racer', cost: 6000, style: 'striped', headwear: '#E63946', accent: '#FFFFFF', jacket: '#1F1F1F', scarf: '#FFFFFF' },
    { id: 'astro', cost: 12000, style: 'bubble', headwear: '#BFE7FF', accent: '#F28C28', jacket: '#E9EEF2', scarf: '#F28C28' },
    { id: 'golden', cost: 40000, style: 'golden', headwear: '#F5C542', accent: '#B8860B', jacket: '#7B4FD1', scarf: '#F5C542' },
    // other original characters
    { id: 'mira', character: true, cost: 2000, style: 'ponytail', skin: '#D9A07A', hair: '#4A2C1E', headwear: '#4A2C1E', accent: '#FF5A8A', jacket: '#E5484D', scarf: '#FFD23F' },
    { id: 'kiko', character: true, cost: 4000, style: 'cap', skin: '#A86B45', hair: '#1F1F1F', headwear: '#2F80ED', accent: '#FFD23F', jacket: '#F5A623', scarf: '#2F80ED' },
    { id: 'bolt', character: true, cost: 8000, style: 'robot', headwear: '#B9C3D1', accent: '#4FD1FF', jacket: '#8D95A3', scarf: '#4FD1FF' },
    { id: 'zara', character: true, cost: 10000, style: 'puffs', skin: '#7A4A2E', hair: '#2B1A12', headwear: '#2B1A12', accent: '#4FD1A5', jacket: '#7B4FD1', scarf: '#4FD1A5' },
  ];

  // Vehicle colour skins: index 0 is the vehicle's own colours.
  window.RR_SKINS = [
    null,
    { body: '#E5484D', accent: '#FFFFFF', cost: 750 },
    { body: '#2F80ED', accent: '#FFD23F', cost: 1500 },
    { body: '#2B2E33', accent: '#F28C28', cost: 3000 },
  ];
})();
