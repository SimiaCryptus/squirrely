/**
 * Builds the Three.js scene & driver palette from the active ThemeCAD theme manifest.
 * Zero hardcoded color literals — every 3D material and light derives from solved OKLab tokens.
 */
import { getTheme, defaultTheme } from '../../themes.js';
import { parseOklchToOklab, tweakOklab, lerpOklab, oklabToHexInt, oklabToHexStr } from './oklab.js';

export function buildScenePalette(themeId) {
  const entry = getTheme(themeId) || getTheme(defaultTheme);
  const t = entry.tokens;
  const tok = (name) => parseOklchToOklab(t[name]);

  const canvas = tok('--color-canvas');
  const surface1 = tok('--color-surface-1');
  const surface2 = tok('--color-surface-2');
  const brand = tok('--color-brand');
  const warning = tok('--color-warning');
  const danger = tok('--color-danger');
  const skyDay = tok('--color-sky-day');
  const skyNight = tok('--color-sky-night');
  const roadLane = tok('--color-road-lane');
  const roadVerge = tok('--color-road-verge');
  const roadMarking = tok('--color-road-marking');
  const hollowEmpty = tok('--color-hollow-empty');
  const hollowFilled = tok('--color-hollow-filled');
  const fur = tok('--color-fur');
  const smoke = tok('--color-smoke');

  const dRed = tok('--color-driver-red');
  const dYellow = tok('--color-driver-yellow');
  const dBlue = tok('--color-driver-blue');
  const dGreen = tok('--color-driver-green');
  const dPurple = tok('--color-driver-purple');
  const dWhite = tok('--color-driver-white');

  const skyRain = tweakOklab(lerpOklab(skyDay, skyNight, 0.45), 0, 0.45);
  const skyWinter = tweakOklab(skyDay, 0.12, 0.35);

  const shoulder = tweakOklab(roadLane, 0.12, 0.7);
  const curb = lerpOklab(brand, roadMarking, 0.35);
  const ground = tweakOklab(roadVerge, -0.14, 0.85);
  const winterSnow = tweakOklab(roadMarking, 0.02, 0.4, 130);
  const winterShoulder = tweakOklab(winterSnow, -0.16, 0.7);
  const winterLane = tweakOklab(roadLane, 0.06, 0.9);
  const winterCurb = tweakOklab(winterSnow, -0.14, 0.5);
  const winterGround = tweakOklab(winterSnow, -0.04, 0.85);

  const trunk = tweakOklab(fur, -0.12, 0.75);
  const crown = tweakOklab(roadVerge, -0.02, 1.05);
  const crownWinter = lerpOklab(crown, winterSnow, 0.55);

  const belly = tweakOklab(fur, 0.24, 0.65);
  const darkEye = tweakOklab(canvas, -0.08, 0.25);
  const bomb = tweakOklab(surface2, -0.12, 0.45);
  const acorn = tweakOklab(hollowFilled, -0.04, 1.0);
  const acornCap = tweakOklab(acorn, -0.22, 0.8);
  const fuse = tweakOklab(warning, 0.02, 1.05);

  const glass = tweakOklab(canvas, -0.02, 0.7);
  const wheel = tweakOklab(canvas, -0.06, 0.3);
  const brake = tweakOklab(danger, 0.02, 1.2);
  const tail = tweakOklab(danger, -0.45, 0.9);
  const tailNight = tweakOklab(danger, -0.22, 1.05);
  const amber = tweakOklab(warning, 0.02, 1.15);
  const lampOff = tweakOklab(canvas, -0.04, 0.25);
  const headDay = tweakOklab(roadMarking, -0.15, 0.8);
  const headNight = tweakOklab(roadMarking, 0.05, 1.1);
  const flash = tweakOklab(roadMarking, 0.07, 0.15);

  const hemiSky = tweakOklab(skyDay, 0.14, 0.5);
  const hemiGround = tweakOklab(roadVerge, -0.12, 0.7);
  const sunDay = tweakOklab(roadMarking, 0.05, 0.9);
  const sunNight = tweakOklab(skyDay, -0.04, 1.1);
  const sunWinter = tweakOklab(skyWinter, 0.1, 0.5);

  return {
    id: entry.id,
    colorScheme: entry.colorScheme,
    drivers: {
      red: { hex: oklabToHexInt(dRed), css: oklabToHexStr(dRed) },
      yellow: { hex: oklabToHexInt(dYellow), css: oklabToHexStr(dYellow) },
      blue: { hex: oklabToHexInt(dBlue), css: oklabToHexStr(dBlue) },
      green: { hex: oklabToHexInt(dGreen), css: oklabToHexStr(dGreen) },
      purple: { hex: oklabToHexInt(dPurple), css: oklabToHexStr(dPurple) },
      white: { hex: oklabToHexInt(dWhite), css: oklabToHexStr(dWhite) },
    },
    sky: {
      day: oklabToHexInt(skyDay),
      night: oklabToHexInt(skyNight),
      rain: oklabToHexInt(skyRain),
      winter: oklabToHexInt(skyWinter),
    },
    lights: {
      hemiSky: oklabToHexInt(hemiSky),
      hemiGround: oklabToHexInt(hemiGround),
      sunDay: oklabToHexInt(sunDay),
      sunNight: oklabToHexInt(sunNight),
      sunWinter: oklabToHexInt(sunWinter),
    },
    road: {
      ground: oklabToHexInt(ground),
      groundWinter: oklabToHexInt(winterGround),
      row: {
        verge: oklabToHexInt(roadVerge),
        shoulder: oklabToHexInt(shoulder),
        lane: oklabToHexInt(roadLane),
        median: oklabToHexInt(roadVerge),
        curb: oklabToHexInt(curb),
      },
      winter: {
        verge: oklabToHexInt(winterSnow),
        shoulder: oklabToHexInt(winterShoulder),
        lane: oklabToHexInt(winterLane),
        median: oklabToHexInt(winterSnow),
        curb: oklabToHexInt(winterCurb),
      },
      centerLine: oklabToHexInt(brand),
      marking: oklabToHexInt(roadMarking),
      trunk: oklabToHexInt(trunk),
      crown: oklabToHexInt(crown),
      crownWinter: oklabToHexInt(crownWinter),
      hollowEmpty: oklabToHexInt(hollowEmpty),
      hollowFilled: oklabToHexInt(hollowFilled),
    },
    vehicles: {
      baseWhite: oklabToHexInt(flash),
      glass: oklabToHexInt(glass),
      wheel: oklabToHexInt(wheel),
      brake: oklabToHexInt(brake),
      tail: oklabToHexInt(tail),
      tailNight: oklabToHexInt(tailNight),
      amber: oklabToHexInt(amber),
      off: oklabToHexInt(lampOff),
      headDay: oklabToHexInt(headDay),
      headNight: oklabToHexInt(headNight),
      flash: oklabToHexInt(flash),
    },
    player: {
      fur: oklabToHexInt(fur),
      belly: oklabToHexInt(belly),
      eye: oklabToHexInt(darkEye),
      held: oklabToHexInt(bomb),
    },
    items: {
      acorn: oklabToHexInt(acorn),
      cap: oklabToHexInt(acornCap),
      bomb: oklabToHexInt(bomb),
      fuse: oklabToHexInt(fuse),
      puff: oklabToHexInt(smoke),
    },
  };
}
