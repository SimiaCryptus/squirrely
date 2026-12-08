// ThemeCAD theme module for Squirrely — open in https://pcad.cognotik.com/
// Solve with: npm run solve:theme
export default {
  project: 'Squirrely',

  output: {
    css: 'tokens.css',
    manifest: 'themes.js',
    prefix: 'color-',
    format: 'oklch',
    scope: ':root',
    switchMode: ['attribute', 'class'],
    defaultTheme: 'mainMenu',
    fallback: false,
  },

  pcad: `space oklab
units none deg
gamut srgb

var canvasL   = 0.21  locked
var canvasC   = 0.018 locked
var canvasH   = 255   locked
var brandL    = 0.84  locked
var brandC    = 0.16  locked
var brandH    = 88    locked
var stepL     = 0.05  locked
var hoverStep = -0.06 locked
var textL     = 0.94  locked
var mutedL    = 0.78  locked
var borderL   = 0.58  locked
var accentC   = 0.14  locked
var accentDH  = 155   locked
var onAccentL = 0.16  locked
var statusL   = 0.78  locked
var driverL   = 0.68  locked

# orientation references (not exported)
point readingGray at oklch(88% 0.015 255)  orientation
point dangerRef   at oklch(74% 0.16 25)    orientation
point warningRef  at oklch(80% 0.15 80)    orientation
point successRef  at oklch(78% 0.14 148)   orientation
point redRef      at oklch(64% 0.19 26)    orientation
point yellowRef   at oklch(84% 0.16 90)    orientation
point blueRef     at oklch(62% 0.16 254)   orientation
point greenRef    at oklch(70% 0.16 144)   orientation
point purpleRef   at oklch(60% 0.17 304)   orientation

# 14 Core UI Tokens
point canvas      at oklch(21% 0.018 255)  derived
point surface1    at oklch(26% 0.018 260)  derived
point surface2    at oklch(31% 0.018 265)  derived
point text        at oklch(94% 0.015 255)  derived
point textMuted   at oklch(78% 0.015 255)  derived
point border      at oklch(58% 0.025 255)  derived
point brand       at oklch(84% 0.16 88)    derived
point brandHover  at oklch(78% 0.15 88)    derived
point accent      at oklch(78% 0.14 243)   derived
point onAccent    at oklch(16% 0.015 243)  derived
point link        at oklch(82% 0.14 88)    derived
point success     at oklch(78% 0.14 148)   derived
point warning     at oklch(80% 0.15 80)    derived
point danger      at oklch(74% 0.16 25)    derived

# Driver personality tokens (6 color-coded personalities)
point driverRed    at oklch(64% 0.19 26)   derived
point driverYellow at oklch(84% 0.16 90)   derived
point driverBlue   at oklch(62% 0.16 254)  derived
point driverGreen  at oklch(70% 0.16 144)  derived
point driverPurple at oklch(62% 0.16 304)  derived
point driverWhite  at oklch(92% 0.012 90)  derived

# 3D Scene & gameplay tokens
point skyDay       at oklch(78% 0.065 242) anchor
point skyNight     at oklch(16% 0.025 262) anchor
point roadLane     at oklch(42% 0.015 265) anchor
point roadVerge    at oklch(57% 0.115 138) anchor
point roadMarking  at oklch(92% 0.012 95)  anchor
point hollowEmpty  at oklch(19% 0.025 58)  anchor
point hollowFilled at oklch(64% 0.12 58)   anchor
point fur          at oklch(53% 0.105 56)  anchor
point smoke        at oklch(70% 0.015 255) anchor

# anchor targets for canvas & brand
L canvas = canvasL weight 0.8
C canvas = canvasC weight 6
H canvas = canvasH weight 5
L brand  = brandL  weight 0.6
C brand  = brandC  weight 4
H brand  = brandH  weight 5

# strict sRGB gamut enforcement on all exported tokens
gamut canvas       <= 0 weight 30
gamut surface1     <= 0 weight 30
gamut surface2     <= 0 weight 30
gamut text         <= 0 weight 30
gamut textMuted    <= 0 weight 30
gamut border       <= 0 weight 30
gamut brand        <= 0 weight 30
gamut brandHover   <= 0 weight 30
gamut accent       <= 0 weight 30
gamut onAccent     <= 0 weight 30
gamut link         <= 0 weight 30
gamut success      <= 0 weight 30
gamut warning      <= 0 weight 30
gamut danger       <= 0 weight 30
gamut driverRed    <= 0 weight 30
gamut driverYellow <= 0 weight 30
gamut driverBlue   <= 0 weight 30
gamut driverGreen  <= 0 weight 30
gamut driverPurple <= 0 weight 30
gamut driverWhite  <= 0 weight 30
gamut skyDay       <= 0 weight 30
gamut skyNight     <= 0 weight 30
gamut roadLane     <= 0 weight 30
gamut roadVerge    <= 0 weight 30
gamut roadMarking  <= 0 weight 30
gamut hollowEmpty  <= 0 weight 30
gamut hollowFilled <= 0 weight 30
gamut fur          <= 0 weight 30
gamut smoke        <= 0 weight 30

# surface ramp
dL canvas surface1   = stepL weight 2.5
dL surface1 surface2 = stepL weight 2.5
distance canvas surface1   >= 0.04 weight 5
distance surface1 surface2 >= 0.04 weight 5
dH canvas surface1   = 6 weight 0.5
dH surface1 surface2 = 6 weight 0.5
lock C canvas surface1 surface2 weight 1.2

# reading family
lock H readingGray text textMuted
lock C readingGray text textMuted weight 1.5
L text      = textL  weight 0.3
L textMuted = mutedL weight 0.3
contrast text canvas        >= 7   weight 5
contrast text surface1      >= 5.5 weight 4
contrast text surface2      >= 4.5 weight 4
contrast textMuted canvas   >= 4.5 weight 4
contrast textMuted surface1 >= 4   weight 3
contrast textMuted surface2 >= 3.5 weight 3

# borders
lock H readingGray border weight 1.0
C border = 0.03 weight 1.0
L border = borderL weight 0.3
contrast border canvas >= 3 weight 4

# brand, brandHover, link
contrast brand canvas >= 4.5 weight 5
dL brand brandHover = hoverStep weight 1.2
lock H brand brandHover weight 1.5
lock C brand brandHover weight 0.5
contrast brandHover canvas >= 4.0 weight 4

lock H brand link weight 1.5
lock L brand link weight 0.4
lock C brand link weight 0.4
contrast link canvas   >= 4.5 weight 4
contrast link surface1 >= 4.0 weight 3

# accent & onAccent
dH brand accent = accentDH weight 1.0
lock L brand accent weight 0.4
C accent = accentC weight 2.0
contrast accent canvas >= 4.5 weight 4

lock H accent onAccent weight 0.3
C onAccent = 0.015 weight 0.5
L onAccent = onAccentL weight 0.3
contrast onAccent accent >= 4.5 weight 5
contrast onAccent brand  >= 4.5 weight 5

# semantic status
lock H dangerRef danger
L danger = statusL weight 0.3
C danger = 0.15 weight 1.5
contrast danger canvas >= 4.5 weight 4

lock H warningRef warning
L warning = statusL weight 0.3
C warning = 0.14 weight 1.5
contrast warning canvas >= 4.5 weight 4

lock H successRef success
L success = statusL weight 0.3
C success = 0.14 weight 1.5
contrast success canvas >= 4.5 weight 4

# driver personality colors (readable against canvas & distinct hues)
lock H redRef driverRed
L driverRed = driverL weight 0.3
C driverRed = 0.18 weight 1.5
contrast driverRed canvas >= 3.5 weight 4

lock H yellowRef driverYellow
L driverYellow = driverL weight 0.2
C driverYellow = 0.15 weight 1.5
contrast driverYellow canvas >= 3.5 weight 4

lock H blueRef driverBlue
L driverBlue = driverL weight 0.3
C driverBlue = 0.15 weight 1.5
contrast driverBlue canvas >= 3.5 weight 4

lock H greenRef driverGreen
L driverGreen = driverL weight 0.3
C driverGreen = 0.15 weight 1.5
contrast driverGreen canvas >= 3.5 weight 4

lock H purpleRef driverPurple
L driverPurple = driverL weight 0.3
C driverPurple = 0.15 weight 1.5
contrast driverPurple canvas >= 3.5 weight 4

L driverWhite = 0.92 weight 1.0
C driverWhite = 0.012 weight 2.0
H driverWhite = 90 weight 0.5

# ---- 8 Canonical Core Themes --------------------------------------------

theme mainMenu {
  var canvasL   = 0.21
  var canvasC   = 0.018
  var canvasH   = 255
  var brandL    = 0.84
  var brandC    = 0.16
  var brandH    = 88
  var stepL     = 0.05
  var hoverStep = -0.06
  var textL     = 0.94
  var mutedL    = 0.78
  var borderL   = 0.58
  var onAccentL = 0.16
  var statusL   = 0.78
  var driverL   = 0.72
  canvas       at oklch(21% 0.018 255)
  brand        at oklch(84% 0.16 88)
  readingGray  at oklch(88% 0.015 255)
  surface1     at oklch(26% 0.018 261)
  surface2     at oklch(31% 0.018 267)
  text         at oklch(94% 0.015 255)
  textMuted    at oklch(78% 0.015 255)
  border       at oklch(58% 0.025 255)
  brandHover   at oklch(78% 0.15 88)
  accent       at oklch(78% 0.14 243)
  onAccent     at oklch(16% 0.015 243)
  link         at oklch(82% 0.14 88)
  skyDay       at oklch(78% 0.065 242)
  skyNight     at oklch(16% 0.025 262)
  roadLane     at oklch(42% 0.015 265)
  roadVerge    at oklch(57% 0.115 138)
  roadMarking  at oklch(92% 0.012 95)
  hollowEmpty  at oklch(19% 0.025 58)
  hollowFilled at oklch(64% 0.12 58)
  fur          at oklch(53% 0.105 56)
  smoke        at oklch(70% 0.015 255)
}

theme newGame {
  var canvasL   = 0.95
  var canvasC   = 0.012
  var canvasH   = 95
  var brandL    = 0.45
  var brandC    = 0.14
  var brandH    = 148
  var stepL     = -0.05
  var hoverStep = -0.06
  var textL     = 0.20
  var mutedL    = 0.42
  var borderL   = 0.52
  var accentC   = 0.13
  var onAccentL = 0.96
  var statusL   = 0.46
  var driverL   = 0.48
  canvas       at oklch(95% 0.012 95)
  brand        at oklch(45% 0.14 148)
  readingGray  at oklch(26% 0.015 255)
  surface1     at oklch(90% 0.012 101)
  surface2     at oklch(85% 0.012 107)
  text         at oklch(20% 0.015 255)
  textMuted    at oklch(42% 0.015 255)
  border       at oklch(52% 0.02 255)
  brandHover   at oklch(39% 0.14 148)
  accent       at oklch(46% 0.13 303)
  onAccent     at oklch(96% 0.01 303)
  link         at oklch(45% 0.14 148)
  success      at oklch(46% 0.14 148)
  warning      at oklch(48% 0.13 80)
  danger       at oklch(46% 0.16 25)
  driverRed    at oklch(48% 0.18 26)
  driverYellow at oklch(52% 0.13 85)
  driverBlue   at oklch(46% 0.15 254)
  driverGreen  at oklch(48% 0.14 144)
  driverPurple at oklch(46% 0.15 304)
  driverWhite  at oklch(94% 0.01 90)
  skyDay       at oklch(86% 0.055 235)
  skyNight     at oklch(22% 0.03 260)
  roadLane     at oklch(46% 0.015 255)
  roadVerge    at oklch(62% 0.125 138)
  roadMarking  at oklch(96% 0.01 95)
  hollowEmpty  at oklch(24% 0.03 58)
  hollowFilled at oklch(62% 0.13 58)
  fur          at oklch(55% 0.115 56)
  smoke        at oklch(62% 0.015 255)
}

theme hardcoreMode {
  var canvasL   = 0.10
  var canvasC   = 0.005
  var canvasH   = 260
  var brandL    = 0.90
  var brandC    = 0.16
  var brandH    = 95
  var stepL     = 0.06
  var hoverStep = -0.06
  var textL     = 0.98
  var mutedL    = 0.86
  var borderL   = 0.78
  var accentC   = 0.15
  var onAccentL = 0.10
  var statusL   = 0.86
  var driverL   = 0.76
  canvas       at oklch(10% 0.005 260)
  brand        at oklch(90% 0.16 95)
  readingGray  at oklch(96% 0.005 260)
  surface1     at oklch(16% 0.005 266)
  surface2     at oklch(22% 0.005 272)
  text         at oklch(98% 0.005 260)
  textMuted    at oklch(86% 0.005 260)
  border       at oklch(78% 0.01 260)
  brandHover   at oklch(84% 0.15 95)
  accent       at oklch(86% 0.15 250)
  onAccent     at oklch(10% 0.005 250)
  link         at oklch(90% 0.16 95)
  success      at oklch(86% 0.16 148)
  warning      at oklch(88% 0.16 80)
  danger       at oklch(78% 0.18 25)
  skyDay       at oklch(22% 0.01 260)
  skyNight     at oklch(8% 0.005 260)
  roadLane     at oklch(20% 0.005 260)
  roadVerge    at oklch(34% 0.06 145)
  roadMarking  at oklch(98% 0.005 95)
  hollowEmpty  at oklch(12% 0.01 58)
  hollowFilled at oklch(78% 0.15 65)
  fur          at oklch(68% 0.13 56)
  smoke        at oklch(80% 0.01 260)
}

theme synthwave {
  var canvasL   = 0.24
  var canvasC   = 0.10
  var canvasH   = 305
  var brandL    = 0.80
  var brandC    = 0.16
  var brandH    = 340
  var stepL     = 0.055
  var hoverStep = -0.06
  var textL     = 0.94
  var mutedL    = 0.80
  var borderL   = 0.66
  var accentC   = 0.15
  var accentDH  = 175
  var onAccentL = 0.16
  var statusL   = 0.80
  var driverL   = 0.74
  canvas       at oklch(24% 0.10 305)
  brand        at oklch(80% 0.16 340)
  readingGray  at oklch(88% 0.035 315)
  surface1     at oklch(29.5% 0.10 311)
  surface2     at oklch(35% 0.10 317)
  text         at oklch(94% 0.035 315)
  textMuted    at oklch(80% 0.035 315)
  border       at oklch(66% 0.06 315)
  brandHover   at oklch(74% 0.15 340)
  accent       at oklch(80% 0.15 155)
  onAccent     at oklch(16% 0.015 155)
  link         at oklch(80% 0.16 340)
  skyDay       at oklch(34% 0.13 305)
  skyNight     at oklch(15% 0.08 295)
  roadLane     at oklch(28% 0.06 290)
  roadVerge    at oklch(38% 0.11 325)
  roadMarking  at oklch(86% 0.14 195)
  hollowEmpty  at oklch(18% 0.06 300)
  hollowFilled at oklch(76% 0.16 340)
  fur          at oklch(66% 0.14 48)
  smoke        at oklch(74% 0.06 310)
}

theme hydroZone {
  var canvasL   = 0.25
  var canvasC   = 0.10
  var canvasH   = 258
  var brandL    = 0.82
  var brandC    = 0.15
  var brandH    = 78
  var stepL     = 0.055
  var hoverStep = -0.06
  var textL     = 0.95
  var mutedL    = 0.82
  var borderL   = 0.68
  var accentC   = 0.14
  var accentDH  = 135
  var onAccentL = 0.16
  var statusL   = 0.80
  var driverL   = 0.74
  canvas       at oklch(25% 0.10 258)
  brand        at oklch(82% 0.15 78)
  readingGray  at oklch(88% 0.035 230)
  surface1     at oklch(30.5% 0.10 264)
  surface2     at oklch(36% 0.10 270)
  text         at oklch(95% 0.035 230)
  textMuted    at oklch(82% 0.035 230)
  border       at oklch(68% 0.06 230)
  brandHover   at oklch(76% 0.14 78)
  accent       at oklch(80% 0.14 213)
  onAccent     at oklch(16% 0.015 213)
  link         at oklch(82% 0.15 78)
  skyDay       at oklch(52% 0.10 238)
  skyNight     at oklch(16% 0.06 258)
  roadLane     at oklch(34% 0.05 248)
  roadVerge    at oklch(48% 0.10 185)
  roadMarking  at oklch(92% 0.04 205)
  hollowEmpty  at oklch(18% 0.05 250)
  hollowFilled at oklch(76% 0.14 78)
  fur          at oklch(60% 0.11 58)
  smoke        at oklch(74% 0.04 230)
}

theme jungleBiome {
  var canvasL   = 0.24
  var canvasC   = 0.07
  var canvasH   = 162
  var brandL    = 0.82
  var brandC    = 0.16
  var brandH    = 128
  var stepL     = 0.055
  var hoverStep = -0.06
  var textL     = 0.95
  var mutedL    = 0.81
  var borderL   = 0.66
  var accentC   = 0.14
  var accentDH  = 175
  var onAccentL = 0.16
  var statusL   = 0.80
  var driverL   = 0.74
  canvas       at oklch(24% 0.07 162)
  brand        at oklch(82% 0.16 128)
  readingGray  at oklch(88% 0.03 150)
  surface1     at oklch(29.5% 0.07 168)
  surface2     at oklch(35% 0.07 174)
  text         at oklch(95% 0.03 150)
  textMuted    at oklch(81% 0.03 150)
  border       at oklch(66% 0.05 150)
  brandHover   at oklch(76% 0.15 128)
  accent       at oklch(80% 0.14 303)
  onAccent     at oklch(16% 0.015 303)
  link         at oklch(82% 0.16 128)
  skyDay       at oklch(68% 0.075 178)
  skyNight     at oklch(15% 0.045 162)
  roadLane     at oklch(36% 0.025 155)
  roadVerge    at oklch(52% 0.13 142)
  roadMarking  at oklch(92% 0.05 105)
  hollowEmpty  at oklch(18% 0.03 58)
  hollowFilled at oklch(68% 0.13 62)
  fur          at oklch(56% 0.12 52)
  smoke        at oklch(72% 0.03 155)
}

theme questLog {
  var canvasL   = 0.92
  var canvasC   = 0.042
  var canvasH   = 68
  var brandL    = 0.48
  var brandC    = 0.15
  var brandH    = 28
  var stepL     = -0.05
  var hoverStep = -0.06
  var textL     = 0.22
  var mutedL    = 0.42
  var borderL   = 0.50
  var accentC   = 0.13
  var accentDH  = 175
  var onAccentL = 0.96
  var statusL   = 0.46
  var driverL   = 0.48
  canvas       at oklch(92% 0.042 68)
  brand        at oklch(48% 0.15 28)
  readingGray  at oklch(28% 0.03 48)
  surface1     at oklch(87% 0.042 74)
  surface2     at oklch(82% 0.042 80)
  text         at oklch(22% 0.03 48)
  textMuted    at oklch(42% 0.03 48)
  border       at oklch(50% 0.04 48)
  brandHover   at oklch(42% 0.14 28)
  accent       at oklch(46% 0.13 203)
  onAccent     at oklch(96% 0.015 203)
  link         at oklch(48% 0.15 28)
  success      at oklch(46% 0.13 148)
  warning      at oklch(48% 0.12 80)
  danger       at oklch(46% 0.15 25)
  driverRed    at oklch(48% 0.18 26)
  driverYellow at oklch(52% 0.13 85)
  driverBlue   at oklch(46% 0.15 254)
  driverGreen  at oklch(48% 0.14 144)
  driverPurple at oklch(46% 0.15 304)
  driverWhite  at oklch(94% 0.02 78)
  skyDay       at oklch(84% 0.055 72)
  skyNight     at oklch(22% 0.04 42)
  roadLane     at oklch(48% 0.03 65)
  roadVerge    at oklch(60% 0.10 118)
  roadMarking  at oklch(94% 0.03 78)
  hollowEmpty  at oklch(24% 0.04 45)
  hollowFilled at oklch(60% 0.14 42)
  fur          at oklch(52% 0.12 45)
  smoke        at oklch(64% 0.03 68)
}

theme powerUp {
  var canvasL   = 0.93
  var canvasC   = 0.04
  var canvasH   = 136
  var brandL    = 0.45
  var brandC    = 0.14
  var brandH    = 152
  var stepL     = -0.05
  var hoverStep = -0.06
  var textL     = 0.22
  var mutedL    = 0.42
  var borderL   = 0.50
  var accentC   = 0.13
  var accentDH  = 175
  var onAccentL = 0.96
  var statusL   = 0.46
  var driverL   = 0.48
  canvas       at oklch(93% 0.04 136)
  brand        at oklch(45% 0.14 152)
  readingGray  at oklch(28% 0.03 140)
  surface1     at oklch(88% 0.04 142)
  surface2     at oklch(83% 0.04 148)
  text         at oklch(22% 0.03 140)
  textMuted    at oklch(42% 0.03 140)
  border       at oklch(50% 0.04 140)
  brandHover   at oklch(39% 0.13 152)
  accent       at oklch(46% 0.13 327)
  onAccent     at oklch(96% 0.015 327)
  link         at oklch(45% 0.14 152)
  success      at oklch(46% 0.13 148)
  warning      at oklch(48% 0.12 80)
  danger       at oklch(46% 0.15 25)
  driverRed    at oklch(48% 0.18 26)
  driverYellow at oklch(52% 0.13 85)
  driverBlue   at oklch(46% 0.15 254)
  driverGreen  at oklch(48% 0.14 144)
  driverPurple at oklch(46% 0.15 304)
  driverWhite  at oklch(95% 0.015 135)
  skyDay       at oklch(86% 0.055 155)
  skyNight     at oklch(20% 0.04 162)
  roadLane     at oklch(45% 0.025 160)
  roadVerge    at oklch(64% 0.12 138)
  roadMarking  at oklch(95% 0.02 125)
  hollowEmpty  at oklch(22% 0.035 58)
  hollowFilled at oklch(62% 0.13 54)
  fur          at oklch(54% 0.115 54)
  smoke        at oklch(66% 0.025 145)
}

solver gauss-newton iterations 250 tolerance 1e-6`,

  preview: {
    html: `<h2>Squirrely</h2>
<p>HUD body text on <code>canvas</code>. <span class="muted">Muted score label.</span></p>
<div class="card"><b>surface1</b><div class="card"><b>surface2</b></div></div>
<p><span class="btn">Start</span> <span class="badge">Accent</span></p>`,
    css: `body { margin: 0; padding: 20px; font: 14px/1.5 system-ui, sans-serif; background: var(--color-canvas); color: var(--color-text); }
.muted { color: var(--color-text-muted); }
.card { background: var(--color-surface-1); border: 1px solid var(--color-border); border-radius: 8px; padding: 12px; margin: 12px 0; }
.card .card { background: var(--color-surface-2); }
.btn { display: inline-block; background: var(--color-brand); color: var(--color-on-accent); border-radius: 6px; padding: 6px 12px; font-weight: 700; }
.badge { display: inline-block; background: var(--color-accent); color: var(--color-on-accent); border-radius: 6px; padding: 6px 12px; font-weight: 700; }`,
  },
};
