'use strict';

/* ==========================================================================
   Pure Color & Speed Computation Functions
   ========================================================================== */

const ROAD_MODES = Object.freeze({
  NORMAL: 'normal',
  HIGHWAY: 'highway',
});

const DEFAULT_ROAD_MODE = ROAD_MODES.NORMAL;

const ROAD_MODE_CONFIG = Object.freeze({
  [ROAD_MODES.NORMAL]: Object.freeze({
    id: ROAD_MODES.NORMAL,
    label: '一般道',
    colorStartKmh: 30,
    peakKmh: 60,
    maxKmh: 60,
    majorTickStepKmh: 10,
    minorTickStepKmh: 5,
    presetStopSpeeds: Object.freeze([30, 35, 40, 45, 50, 60]),
  }),
  [ROAD_MODES.HIGHWAY]: Object.freeze({
    id: ROAD_MODES.HIGHWAY,
    label: '高速道路',
    colorStartKmh: 60,
    peakKmh: 100,
    maxKmh: 100,
    majorTickStepKmh: 20,
    minorTickStepKmh: 10,
    presetStopSpeeds: Object.freeze([60, 70, 80, 90, 95, 100]),
  }),
});

const SPEED_BAR_MAX_KMH = ROAD_MODE_CONFIG[DEFAULT_ROAD_MODE].maxKmh;
const DEMO_MAX_SPEED_KMH = 120;
const BASE_COLOR_PEAK_KMH = 80;

const COLOR_THEMES = Object.freeze({
  ASTRA: 'astra',
  CLASSIC: 'classic',
  CUSTOM: 'custom',
});

const DEFAULT_COLOR_THEME = COLOR_THEMES.ASTRA;

const ASTRA_COLOR_STOPS = Object.freeze([
  Object.freeze({ speed: 0, hex: '#172554', r: 23, g: 37, b: 84 }),
  Object.freeze({ speed: 20, hex: '#0D9488', r: 13, g: 148, b: 136 }),
  Object.freeze({ speed: 40, hex: '#5EEAD4', r: 94, g: 234, b: 212 }),
  Object.freeze({ speed: 60, hex: '#E9C46A', r: 233, g: 196, b: 106 }),
  Object.freeze({ speed: 70, hex: '#F4845F', r: 244, g: 132, b: 95 }),
  Object.freeze({ speed: 80, hex: '#E63956', r: 230, g: 57, b: 86 }),
]);

const DEFAULT_COLOR_STOPS = Object.freeze([
  Object.freeze({ speed: 0, hue: 220 }),
  Object.freeze({ speed: 20, hue: 140 }),
  Object.freeze({ speed: 40, hue: 90 }),
  Object.freeze({ speed: 60, hue: 55 }),
  Object.freeze({ speed: 70, hue: 30 }),
  Object.freeze({ speed: 80, hue: 0 }),
]);

const COLOR_SATURATION = 95;
const COLOR_LIGHTNESS = 50;
const INACTIVE_LIGHTNESS = 20; // hsl(h, 0%, 20%) === #333333
const INACTIVE_RGB = Object.freeze({ r: 51, g: 51, b: 51 });

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function normalizeRoadMode(roadMode) {
  return roadMode === ROAD_MODES.HIGHWAY
    ? ROAD_MODES.HIGHWAY
    : DEFAULT_ROAD_MODE;
}

function getRoadModeConfig(roadMode) {
  return ROAD_MODE_CONFIG[normalizeRoadMode(roadMode)];
}

function getRoadModeColorStartKmh(roadMode) {
  return getRoadModeConfig(roadMode).colorStartKmh;
}

function getRoadModePeakKmh(roadMode) {
  return getRoadModeConfig(roadMode).peakKmh;
}

function getRoadModeMaxKmh(roadMode) {
  return getRoadModeConfig(roadMode).maxKmh;
}

function getRoadModeMajorTicks(roadMode) {
  const { maxKmh, majorTickStepKmh } = getRoadModeConfig(roadMode);
  const ticks = [];
  for (let speed = 0; speed <= maxKmh; speed += majorTickStepKmh) {
    ticks.push(speed);
  }
  return ticks;
}

function getRoadModeScaleTicks(roadMode) {
  const { maxKmh, majorTickStepKmh, minorTickStepKmh } = getRoadModeConfig(roadMode);
  const ticks = [];
  for (let speed = 0; speed <= maxKmh; speed += minorTickStepKmh) {
    ticks.push({
      speed,
      isMajor: speed % majorTickStepKmh === 0,
      ratio: speed / maxKmh,
    });
  }
  return ticks;
}

function scaleStopsToRange(stops, startKmh, peakKmh) {
  if (!Array.isArray(stops) || stops.length === 0) {
    return [];
  }
  const maxSpeed = stops[stops.length - 1].speed;
  if (
    !Number.isFinite(startKmh) ||
    !Number.isFinite(peakKmh) ||
    peakKmh < startKmh ||
    !Number.isFinite(maxSpeed) ||
    maxSpeed <= 0
  ) {
    return stops.map((stop) => ({ ...stop }));
  }
  const span = peakKmh - startKmh;
  return stops.map((stop) => ({
    ...stop,
    speed: startKmh + (stop.speed / maxSpeed) * span,
  }));
}

function scaleStopsToPeak(stops, peakKmh, startKmh = 0) {
  return scaleStopsToRange(stops, startKmh, peakKmh);
}

function convertCustomStopSpeed(
  baseSpeed,
  maxStopSpeed,
  roadMode = DEFAULT_ROAD_MODE
) {
  const modeConfig = getRoadModeConfig(roadMode);
  const safeBase = Number.isFinite(baseSpeed) ? Math.max(0, baseSpeed) : 0;
  if (!Number.isFinite(maxStopSpeed) || maxStopSpeed <= 0) {
    return safeBase;
  }
  const span = modeConfig.peakKmh - modeConfig.colorStartKmh;
  return modeConfig.colorStartKmh + (safeBase / maxStopSpeed) * span;
}

function getRoadModeColorStops(
  theme = DEFAULT_COLOR_THEME,
  customStops = DEFAULT_COLOR_STOPS,
  roadMode = DEFAULT_ROAD_MODE
) {
  const modeConfig = getRoadModeConfig(roadMode);

  if (theme === COLOR_THEMES.CUSTOM) {
    const normalized = normalizeColorStops(customStops);
    return scaleStopsToRange(
      normalized,
      modeConfig.colorStartKmh,
      modeConfig.peakKmh
    );
  }

  const baseStops =
    theme === COLOR_THEMES.ASTRA ? ASTRA_COLOR_STOPS : DEFAULT_COLOR_STOPS;
  const presetSpeeds = modeConfig.presetStopSpeeds;
  if (
    Array.isArray(presetSpeeds) &&
    presetSpeeds.length === baseStops.length
  ) {
    return baseStops.map((stop, index) => ({
      ...stop,
      speed: presetSpeeds[index],
    }));
  }

  return scaleStopsToRange(
    baseStops,
    modeConfig.colorStartKmh,
    modeConfig.peakKmh
  );
}

function formatScaledSpeed(speedKmh) {
  if (!Number.isFinite(speedKmh)) {
    return '0';
  }
  const rounded = Math.round(speedKmh * 10) / 10;
  return Math.abs(rounded - Math.round(rounded)) < 0.05
    ? String(Math.round(rounded))
    : rounded.toFixed(1);
}

function cloneDefaultStops() {
  return DEFAULT_COLOR_STOPS.map((stop) => ({ speed: stop.speed, hue: stop.hue }));
}

function normalizeColorStops(stops) {
  if (!Array.isArray(stops) || stops.length === 0) {
    return cloneDefaultStops();
  }

  const valid = stops
    .filter(
      (stop) =>
        stop !== null &&
        typeof stop === 'object' &&
        Number.isFinite(Number(stop.speed)) &&
        Number.isFinite(Number(stop.hue))
    )
    .map((stop) => ({
      speed: Math.max(0, Number(stop.speed)),
      hue: clamp(Number(stop.hue), 0, 360),
    }));

  if (valid.length === 0) {
    return cloneDefaultStops();
  }

  return valid.sort((a, b) => a.speed - b.speed);
}

/**
 * Piecewise-linear interpolation from speed (km/h) to HSL hue.
 */
function computeHueForSpeed(speedKmh, stops = DEFAULT_COLOR_STOPS) {
  const sorted = normalizeColorStops(stops);
  const safeSpeed = Number.isFinite(speedKmh) ? Math.max(0, speedKmh) : 0;

  if (safeSpeed <= sorted[0].speed) {
    return sorted[0].hue;
  }

  const last = sorted[sorted.length - 1];
  if (safeSpeed >= last.speed) {
    return last.hue;
  }

  for (let i = 0; i < sorted.length - 1; i += 1) {
    const a = sorted[i];
    const b = sorted[i + 1];
    if (safeSpeed >= a.speed && safeSpeed <= b.speed) {
      if (b.speed === a.speed) {
        return b.hue;
      }
      const ratio = (safeSpeed - a.speed) / (b.speed - a.speed);
      return a.hue + (b.hue - a.hue) * ratio;
    }
  }

  return last.hue;
}

/**
 * Pure function mapping speed (km/h) and stops to an HSL color object and CSS string.
 */
function speedToColor(
  speedKmh,
  stops = DEFAULT_COLOR_STOPS,
  saturation = COLOR_SATURATION,
  lightness = COLOR_LIGHTNESS
) {
  const hue = computeHueForSpeed(speedKmh, stops);
  return {
    hue,
    saturation,
    lightness,
    css: formatHsl(hue, saturation, lightness),
  };
}

function formatHsl(hue, saturation, lightness) {
  return `hsl(${hue.toFixed(1)}, ${saturation.toFixed(1)}%, ${lightness.toFixed(1)}%)`;
}

function formatRgb(r, g, b) {
  return `rgb(${Math.round(clamp(r, 0, 255))}, ${Math.round(clamp(g, 0, 255))}, ${Math.round(clamp(b, 0, 255))})`;
}

function formatRgba(r, g, b, alpha) {
  return `rgba(${Math.round(clamp(r, 0, 255))}, ${Math.round(clamp(g, 0, 255))}, ${Math.round(clamp(b, 0, 255))}, ${clamp(alpha, 0, 1).toFixed(3)})`;
}

function interpolateHsl(from, to, t) {
  const ratio = clamp(t, 0, 1);
  return {
    h: from.h + (to.h - from.h) * ratio,
    s: from.s + (to.s - from.s) * ratio,
    l: from.l + (to.l - from.l) * ratio,
  };
}

function interpolateRgb(from, to, t) {
  const ratio = clamp(t, 0, 1);
  return {
    r: from.r + (to.r - from.r) * ratio,
    g: from.g + (to.g - from.g) * ratio,
    b: from.b + (to.b - from.b) * ratio,
  };
}

function hslToRgb(h, s, l) {
  const hue = (((h % 360) + 360) % 360) / 360;
  const sat = clamp(s, 0, 100) / 100;
  const light = clamp(l, 0, 100) / 100;

  if (sat === 0) {
    const gray = light * 255;
    return { r: gray, g: gray, b: gray };
  }

  const q = light < 0.5 ? light * (1 + sat) : light + sat - light * sat;
  const p = 2 * light - q;
  const hueToChannel = (t) => {
    let wrapped = t;
    if (wrapped < 0) wrapped += 1;
    if (wrapped > 1) wrapped -= 1;
    if (wrapped < 1 / 6) return p + (q - p) * 6 * wrapped;
    if (wrapped < 1 / 2) return q;
    if (wrapped < 2 / 3) return p + (q - p) * (2 / 3 - wrapped) * 6;
    return p;
  };

  return {
    r: hueToChannel(hue + 1 / 3) * 255,
    g: hueToChannel(hue) * 255,
    b: hueToChannel(hue - 1 / 3) * 255,
  };
}

function rgbToHsl(r, g, b) {
  const rn = clamp(r, 0, 255) / 255;
  const gn = clamp(g, 0, 255) / 255;
  const bn = clamp(b, 0, 255) / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;

  if (max === min) {
    return { h: 0, s: 0, l: l * 100 };
  }

  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h;
  if (max === rn) {
    h = (gn - bn) / d + (gn < bn ? 6 : 0);
  } else if (max === gn) {
    h = (bn - rn) / d + 2;
  } else {
    h = (rn - gn) / d + 4;
  }
  return {
    h: (h / 6) * 360,
    s: s * 100,
    l: l * 100,
  };
}

/**
 * Piecewise-linear RGB interpolation from speed (km/h) using Astra-style RGB stops.
 */
function computeRgbForSpeed(speedKmh, rgbStops = ASTRA_COLOR_STOPS) {
  const stops = Array.isArray(rgbStops) && rgbStops.length > 0 ? rgbStops : ASTRA_COLOR_STOPS;
  const safeSpeed = Number.isFinite(speedKmh) ? Math.max(0, speedKmh) : 0;

  if (safeSpeed <= stops[0].speed) {
    const first = stops[0];
    return { r: first.r, g: first.g, b: first.b, css: formatRgb(first.r, first.g, first.b) };
  }

  const last = stops[stops.length - 1];
  if (safeSpeed >= last.speed) {
    return { r: last.r, g: last.g, b: last.b, css: formatRgb(last.r, last.g, last.b) };
  }

  for (let i = 0; i < stops.length - 1; i += 1) {
    const a = stops[i];
    const b = stops[i + 1];
    if (safeSpeed >= a.speed && safeSpeed <= b.speed) {
      if (b.speed === a.speed) {
        return { r: b.r, g: b.g, b: b.b, css: formatRgb(b.r, b.g, b.b) };
      }
      const ratio = (safeSpeed - a.speed) / (b.speed - a.speed);
      const rgb = interpolateRgb(a, b, ratio);
      return { r: rgb.r, g: rgb.g, b: rgb.b, css: formatRgb(rgb.r, rgb.g, rgb.b) };
    }
  }

  return { r: last.r, g: last.g, b: last.b, css: formatRgb(last.r, last.g, last.b) };
}

/**
 * Resolves the speed color for the active theme ('astra' | 'classic' | 'custom')
 * and road mode ('normal' -> 30-60 km/h, 'highway' -> 60-100 km/h).
 * Used identically across GPS, demo mode, and onboarding preview.
 */
function resolveSpeedColor(
  speedKmh,
  theme = DEFAULT_COLOR_THEME,
  customStops = DEFAULT_COLOR_STOPS,
  roadMode = DEFAULT_ROAD_MODE
) {
  const activeStops = getRoadModeColorStops(theme, customStops, roadMode);

  if (theme === COLOR_THEMES.ASTRA) {
    const rgb = computeRgbForSpeed(speedKmh, activeStops);
    const hsl = rgbToHsl(rgb.r, rgb.g, rgb.b);
    return {
      mode: 'rgb',
      r: rgb.r,
      g: rgb.g,
      b: rgb.b,
      hue: hsl.h,
      saturation: hsl.s,
      lightness: hsl.l,
      css: rgb.css,
    };
  }

  const hslColor = speedToColor(speedKmh, activeStops);
  const rgb = hslToRgb(hslColor.hue, hslColor.saturation, hslColor.lightness);
  return {
    mode: 'hsl',
    r: rgb.r,
    g: rgb.g,
    b: rgb.b,
    hue: hslColor.hue,
    saturation: hslColor.saturation,
    lightness: hslColor.lightness,
    css: hslColor.css,
  };
}

function speedToLevelRatio(speedKmh, maxSpeedOrRoadMode = DEFAULT_ROAD_MODE) {
  const safeSpeed = Number.isFinite(speedKmh) ? speedKmh : 0;
  const resolvedMax =
    typeof maxSpeedOrRoadMode === 'number'
      ? maxSpeedOrRoadMode
      : getRoadModeMaxKmh(maxSpeedOrRoadMode);
  const safeMax =
    Number.isFinite(resolvedMax) && resolvedMax > 0
      ? resolvedMax
      : getRoadModeMaxKmh(DEFAULT_ROAD_MODE);
  return clamp(safeSpeed, 0, safeMax) / safeMax;
}

function hasCustomColorStops(stops) {
  if (!Array.isArray(stops) || stops.length === 0) {
    return false;
  }
  const normalized = normalizeColorStops(stops);
  if (normalized.length !== DEFAULT_COLOR_STOPS.length) {
    return true;
  }
  for (let i = 0; i < DEFAULT_COLOR_STOPS.length; i += 1) {
    const a = normalized[i];
    const b = DEFAULT_COLOR_STOPS[i];
    if (Math.abs(a.speed - b.speed) > 1e-6 || Math.abs(a.hue - b.hue) > 1e-6) {
      return true;
    }
  }
  return false;
}

function normalizeColorTheme(theme, legacyColorStops) {
  if (
    theme === COLOR_THEMES.ASTRA ||
    theme === COLOR_THEMES.CLASSIC ||
    theme === COLOR_THEMES.CUSTOM
  ) {
    return theme;
  }
  if (hasCustomColorStops(legacyColorStops)) {
    return COLOR_THEMES.CUSTOM;
  }
  return DEFAULT_COLOR_THEME;
}

function haversineDistanceMeters(lat1, lon1, lat2, lon2) {
  const EARTH_RADIUS_M = 6371000;
  const toRad = Math.PI / 180;
  const dLat = (lat2 - lat1) * toRad;
  const dLon = (lon2 - lon1) * toRad;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * toRad) *
      Math.cos(lat2 * toRad) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_M * c;
}

/**
 * Derives speed in km/h from GeolocationCoordinates, falling back to
 * distance / time between consecutive fixes when coords.speed is null.
 */
function deriveSpeedKmh(coords, timestamp, prevFix) {
  if (
    coords &&
    typeof coords.speed === 'number' &&
    Number.isFinite(coords.speed) &&
    coords.speed >= 0
  ) {
    return coords.speed * 3.6;
  }

  if (
    coords &&
    prevFix &&
    Number.isFinite(coords.latitude) &&
    Number.isFinite(coords.longitude) &&
    Number.isFinite(timestamp) &&
    timestamp > prevFix.timestamp
  ) {
    const dtSeconds = (timestamp - prevFix.timestamp) / 1000;
    if (dtSeconds >= 0.2 && dtSeconds <= 30) {
      const distanceM = haversineDistanceMeters(
        prevFix.latitude,
        prevFix.longitude,
        coords.latitude,
        coords.longitude
      );
      return (distanceM / dtSeconds) * 3.6;
    }
  }

  return null;
}

/**
 * Exponential moving average (EMA) for gentle speed smoothing.
 */
function applyEma(previousValue, nextValue, alpha = 0.4) {
  const safeNext = Math.max(0, nextValue);
  if (previousValue === null || !Number.isFinite(previousValue)) {
    return safeNext;
  }
  return Math.max(0, alpha * safeNext + (1 - alpha) * previousValue);
}

/* ==========================================================================
   Browser Application
   ========================================================================== */

if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  const STORAGE_KEY = 'speedchk_settings_v1';
  const ONBOARDING_STORAGE_KEY = 'speedchk_onboarding_done_v1';
  const ONBOARDING_MIN_SPEED = 0;
  const ONBOARDING_INITIAL_SPEED = 32;
  const EMA_ALPHA = 0.4;
  const GPS_STALE_MS = 5000;
  const COLOR_FADE_MS = 1200;
  const SETTINGS_AUTO_HIDE_MS = 5000;
  const MAX_DIMMER = 0.85;
  const CHIME_HYSTERESIS_KMH = 5;
  const CHIME_COOLDOWN_MS = 30000;
  const CHIME_DEMO_COOLDOWN_MS = 3000;
  const CHIME_VOLUME = 0.3;
  const SYNTH_LFO_MIN_HZ = 0.5;
  const SYNTH_LFO_MAX_HZ = 8;
  const SYNTH_TREMOLO_DEPTH = 0.55;
  const SYNTH_LFO_FILTER_CENTS = 700;
  const SYNTH_OFF_HYSTERESIS_KMH = 3;
  const SYNTH_PEAK_HYSTERESIS_KMH = 2;
  const SYNTH_MODES = Object.freeze({ OFF: 'off', FILTER: 'filter', LFO: 'lfo' });
  const SYNTH_PRESETS = Object.freeze({
    // Warm string pad: A3-E4-A4, two detuned saws per note
    strings: {
      notes: [220, 329.63, 440],
      layers: [
        { type: 'sawtooth', detuneCents: -7, level: 0.09 },
        { type: 'sawtooth', detuneCents: 7, level: 0.09 },
      ],
      q: 1.5,
      minCutoff: 250,
      maxCutoff: 5000,
      lfoCutoff: 1400,
    },
    // Airy glass pad: A4-E5, triangle + octave sine + a touch of saw
    glass: {
      notes: [440, 659.25],
      layers: [
        { type: 'triangle', detuneCents: 0, level: 0.16 },
        { type: 'sine', detuneCents: 1200, level: 0.07 },
        { type: 'sawtooth', detuneCents: 5, level: 0.04 },
      ],
      q: 1,
      minCutoff: 500,
      maxCutoff: 8000,
      lfoCutoff: 2500,
    },
    // Soft analog-style lead: single A4, square + saw, resonant filter
    lead: {
      notes: [440],
      layers: [
        { type: 'square', detuneCents: 0, level: 0.12 },
        { type: 'sawtooth', detuneCents: 9, level: 0.1 },
      ],
      q: 7,
      minCutoff: 300,
      maxCutoff: 4500,
      lfoCutoff: 1200,
    },
  });
  const DEFAULT_SYNTH_PRESET = 'strings';

  function normalizeSynthMode(mode) {
    return mode === SYNTH_MODES.FILTER || mode === SYNTH_MODES.LFO
      ? mode
      : SYNTH_MODES.OFF;
  }

  function normalizeSynthPreset(preset) {
    return Object.prototype.hasOwnProperty.call(SYNTH_PRESETS, preset)
      ? preset
      : DEFAULT_SYNTH_PRESET;
  }

  const DEFAULT_SETTINGS = {
    roadMode: DEFAULT_ROAD_MODE,
    dimmer: 0,
    showSpeed: true,
    showHorizon: true,
    chimeEnabled: true,
    synthMode: SYNTH_MODES.OFF,
    synthReverse: false,
    synthPreset: DEFAULT_SYNTH_PRESET,
    synthVolume: 0.35,
    colorTheme: DEFAULT_COLOR_THEME,
    colorStops: cloneDefaultStops(),
  };

  function loadSettings() {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        return {
          roadMode: DEFAULT_SETTINGS.roadMode,
          dimmer: DEFAULT_SETTINGS.dimmer,
          showSpeed: DEFAULT_SETTINGS.showSpeed,
          showHorizon: DEFAULT_SETTINGS.showHorizon,
          chimeEnabled: DEFAULT_SETTINGS.chimeEnabled,
          synthMode: DEFAULT_SETTINGS.synthMode,
          synthReverse: DEFAULT_SETTINGS.synthReverse,
          synthPreset: DEFAULT_SETTINGS.synthPreset,
          synthVolume: DEFAULT_SETTINGS.synthVolume,
          colorTheme: DEFAULT_SETTINGS.colorTheme,
          colorStops: cloneDefaultStops(),
        };
      }
      const parsed = JSON.parse(raw);
      const colorStops = normalizeColorStops(parsed.colorStops);
      const colorTheme = normalizeColorTheme(parsed.colorTheme, parsed.colorStops);
      return {
        roadMode: normalizeRoadMode(parsed.roadMode),
        dimmer: Number.isFinite(Number(parsed.dimmer))
          ? clamp(Number(parsed.dimmer), 0, MAX_DIMMER)
          : DEFAULT_SETTINGS.dimmer,
        showSpeed:
          typeof parsed.showSpeed === 'boolean'
            ? parsed.showSpeed
            : DEFAULT_SETTINGS.showSpeed,
        showHorizon:
          typeof parsed.showHorizon === 'boolean'
            ? parsed.showHorizon
            : DEFAULT_SETTINGS.showHorizon,
        chimeEnabled:
          typeof parsed.chimeEnabled === 'boolean'
            ? parsed.chimeEnabled
            : DEFAULT_SETTINGS.chimeEnabled,
        synthMode: normalizeSynthMode(parsed.synthMode),
        synthReverse:
          typeof parsed.synthReverse === 'boolean'
            ? parsed.synthReverse
            : DEFAULT_SETTINGS.synthReverse,
        synthPreset: normalizeSynthPreset(parsed.synthPreset),
        synthVolume: Number.isFinite(Number(parsed.synthVolume))
          ? clamp(Number(parsed.synthVolume), 0, 1)
          : DEFAULT_SETTINGS.synthVolume,
        colorTheme,
        colorStops,
      };
    } catch {
      return {
        roadMode: DEFAULT_SETTINGS.roadMode,
        dimmer: DEFAULT_SETTINGS.dimmer,
        showSpeed: DEFAULT_SETTINGS.showSpeed,
        showHorizon: DEFAULT_SETTINGS.showHorizon,
        chimeEnabled: DEFAULT_SETTINGS.chimeEnabled,
        synthMode: DEFAULT_SETTINGS.synthMode,
        synthReverse: DEFAULT_SETTINGS.synthReverse,
        synthPreset: DEFAULT_SETTINGS.synthPreset,
        synthVolume: DEFAULT_SETTINGS.synthVolume,
        colorTheme: DEFAULT_SETTINGS.colorTheme,
        colorStops: cloneDefaultStops(),
      };
    }
  }

  function saveSettings(settings) {
    try {
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          roadMode: normalizeRoadMode(settings.roadMode),
          dimmer: clamp(settings.dimmer, 0, MAX_DIMMER),
          showSpeed: Boolean(settings.showSpeed),
          showHorizon: Boolean(settings.showHorizon),
          chimeEnabled: Boolean(settings.chimeEnabled),
          synthMode: normalizeSynthMode(settings.synthMode),
          synthReverse: Boolean(settings.synthReverse),
          synthPreset: normalizeSynthPreset(settings.synthPreset),
          synthVolume: clamp(Number(settings.synthVolume) || 0, 0, 1),
          colorTheme: normalizeColorTheme(settings.colorTheme, settings.colorStops),
          colorStops: settings.colorStops,
        })
      );
    } catch {
      // Ignore storage quota or private-mode errors
    }
  }

  function loadOnboardingCompleted() {
    try {
      return window.localStorage.getItem(ONBOARDING_STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  }

  function saveOnboardingCompleted() {
    try {
      window.localStorage.setItem(ONBOARDING_STORAGE_KEY, '1');
    } catch {
      // Ignore storage quota or private-mode errors
    }
  }

  /**
   * Smooth ~1.2s color animator using requestAnimationFrame.
   * Interpolates in RGB space for Astra and in HSL space for Classic/Custom
   * while keeping both representations synced for seamless theme/inactive fades.
   */
  class ColorAnimator {
    constructor(element, durationMs, isReducedMotion = () => false) {
      this.element = element;
      this.durationMs = durationMs;
      this.isReducedMotion =
        typeof isReducedMotion === 'function' ? isReducedMotion : () => false;
      this.mode = 'rgb';
      this.currentRgb = { ...INACTIVE_RGB };
      this.fromRgb = { ...INACTIVE_RGB };
      this.targetRgb = { ...INACTIVE_RGB };
      this.currentHsl = { h: 220, s: 0, l: INACTIVE_LIGHTNESS };
      this.fromHsl = { ...this.currentHsl };
      this.targetHsl = { ...this.currentHsl };
      this.targetInactive = true;
      this.startTime = 0;
      this.rafId = null;
      this.applyInactive();
    }

    cancelAnimation() {
      if (this.rafId !== null && typeof window.cancelAnimationFrame === 'function') {
        window.cancelAnimationFrame(this.rafId);
      }
      this.rafId = null;
    }

    snapNow() {
      this.cancelAnimation();
      this.snapToTarget();
    }

    setTarget(nextTarget) {
      const isInactive = Boolean(nextTarget.inactive);
      const nextMode =
        nextTarget.mode === 'hsl' || nextTarget.mode === 'rgb'
          ? nextTarget.mode
          : this.mode;

      if (nextMode === 'rgb') {
        const targetRgb = isInactive
          ? { ...INACTIVE_RGB }
          : { r: nextTarget.r, g: nextTarget.g, b: nextTarget.b };

        const isSameTarget =
          this.mode === 'rgb' &&
          this.targetInactive === isInactive &&
          Math.abs(targetRgb.r - this.targetRgb.r) < 0.2 &&
          Math.abs(targetRgb.g - this.targetRgb.g) < 0.2 &&
          Math.abs(targetRgb.b - this.targetRgb.b) < 0.2;

        if (isSameTarget) {
          if (this.isReducedMotion() && this.rafId !== null) {
            this.snapNow();
          }
          return;
        }

        this.mode = 'rgb';
        this.targetInactive = isInactive;
        this.fromRgb = { ...this.currentRgb };
        this.targetRgb = targetRgb;
      } else {
        const targetHsl = isInactive
          ? { h: this.currentHsl.h, s: 0, l: INACTIVE_LIGHTNESS }
          : { h: nextTarget.h, s: nextTarget.s, l: nextTarget.l };

        if (this.currentHsl.s < 1 && targetHsl.s > 0) {
          this.currentHsl.h = targetHsl.h;
        }

        const isSameTarget =
          this.mode === 'hsl' &&
          this.targetInactive === isInactive &&
          Math.abs(targetHsl.h - this.targetHsl.h) < 0.05 &&
          Math.abs(targetHsl.s - this.targetHsl.s) < 0.05 &&
          Math.abs(targetHsl.l - this.targetHsl.l) < 0.05;

        if (isSameTarget) {
          if (this.isReducedMotion() && this.rafId !== null) {
            this.snapNow();
          }
          return;
        }

        this.mode = 'hsl';
        this.targetInactive = isInactive;
        this.fromHsl = { ...this.currentHsl };
        this.targetHsl = targetHsl;
      }

      if (
        this.isReducedMotion() ||
        typeof window.requestAnimationFrame !== 'function'
      ) {
        this.snapNow();
        return;
      }

      this.startTime = performance.now();
      if (this.rafId === null) {
        this.rafId = window.requestAnimationFrame((now) => this.tick(now));
      }
    }

    snapToTarget() {
      if (this.mode === 'rgb') {
        this.currentRgb = { ...this.targetRgb };
        this.currentHsl = rgbToHsl(
          this.currentRgb.r,
          this.currentRgb.g,
          this.currentRgb.b
        );
        if (this.targetInactive) {
          this.applyInactive();
        } else {
          this.applyRgb(this.currentRgb);
        }
      } else {
        this.currentHsl = { ...this.targetHsl };
        this.currentRgb = hslToRgb(
          this.currentHsl.h,
          this.currentHsl.s,
          this.currentHsl.l
        );
        if (this.targetInactive) {
          this.applyInactive();
        } else {
          this.applyHsl(this.currentHsl);
        }
      }
    }

    tick(now) {
      const elapsed = now - this.startTime;
      const progress = clamp(elapsed / this.durationMs, 0, 1);
      // Cubic ease-out: responsive start, gentle 1.2s settle
      const eased = 1 - Math.pow(1 - progress, 3);

      if (this.mode === 'rgb') {
        this.currentRgb = interpolateRgb(this.fromRgb, this.targetRgb, eased);
        this.currentHsl = rgbToHsl(
          this.currentRgb.r,
          this.currentRgb.g,
          this.currentRgb.b
        );
        this.applyRgb(this.currentRgb);
      } else {
        this.currentHsl = interpolateHsl(this.fromHsl, this.targetHsl, eased);
        this.currentRgb = hslToRgb(
          this.currentHsl.h,
          this.currentHsl.s,
          this.currentHsl.l
        );
        this.applyHsl(this.currentHsl);
      }

      if (progress < 1) {
        this.rafId = window.requestAnimationFrame((nextNow) => this.tick(nextNow));
      } else {
        this.snapToTarget();
        this.rafId = null;
      }
    }

    applyInactive() {
      this.element.style.backgroundColor = '#333333';
    }

    applyRgb(rgb) {
      if (
        this.targetInactive &&
        Math.abs(rgb.r - INACTIVE_RGB.r) < 0.5 &&
        Math.abs(rgb.g - INACTIVE_RGB.g) < 0.5 &&
        Math.abs(rgb.b - INACTIVE_RGB.b) < 0.5
      ) {
        this.applyInactive();
      } else {
        this.element.style.backgroundColor = formatRgb(rgb.r, rgb.g, rgb.b);
      }
    }

    applyHsl(hsl) {
      if (hsl.s < 0.1 && Math.abs(hsl.l - INACTIVE_LIGHTNESS) < 0.1) {
        this.applyInactive();
      } else {
        this.element.style.backgroundColor = formatHsl(hsl.h, hsl.s, hsl.l);
      }
    }
  }

  /**
   * Smooth exponential-damping animator for the road-mode horizontal line.
   * Dynamically parts/softens the line behind the center digits when overlapping.
   */
  class LevelAnimator {
    constructor(horizonEl, getOverlapMetrics, isReducedMotion = () => false) {
      this.horizonEl = horizonEl;
      this.getOverlapMetrics = getOverlapMetrics;
      this.isReducedMotion =
        typeof isReducedMotion === 'function' ? isReducedMotion : () => false;
      this.current = 0;
      this.target = 0;
      this.tauMs = 220;
      this.lastTickMs = 0;
      this.rafId = null;
      this.applyRatio(0);
    }

    cancelAnimation() {
      if (this.rafId !== null && typeof window.cancelAnimationFrame === 'function') {
        window.cancelAnimationFrame(this.rafId);
      }
      this.rafId = null;
    }

    snapNow() {
      this.cancelAnimation();
      this.current = this.target;
      this.applyRatio(this.current);
    }

    setTarget(ratio, { fast = false } = {}) {
      const clamped = clamp(ratio, 0, 1);
      this.target = clamped;
      this.tauMs = fast ? 55 : 220;
      if (this.horizonEl) {
        this.horizonEl.dataset.targetRatio = clamped.toFixed(4);
      }

      if (
        this.isReducedMotion() ||
        typeof window.requestAnimationFrame !== 'function'
      ) {
        this.snapNow();
        return;
      }

      if (Math.abs(this.target - this.current) < 0.0005) {
        this.snapNow();
        return;
      }

      if (this.rafId === null) {
        this.lastTickMs = performance.now();
        this.rafId = window.requestAnimationFrame((now) => this.tick(now));
      }
    }

    reset(ratio = 0) {
      const clamped = clamp(ratio, 0, 1);
      this.cancelAnimation();
      this.current = clamped;
      this.target = clamped;
      if (this.horizonEl) {
        this.horizonEl.dataset.targetRatio = clamped.toFixed(4);
      }
      this.applyRatio(clamped);
    }

    refreshOverlap() {
      this.applyRatio(this.current);
    }

    tick(now) {
      const dt = Math.max(0, Math.min(100, now - this.lastTickMs));
      this.lastTickMs = now;
      const factor = 1 - Math.exp(-dt / this.tauMs);
      this.current += (this.target - this.current) * factor;

      if (Math.abs(this.target - this.current) < 0.0005) {
        this.current = this.target;
        this.applyRatio(this.current);
        this.rafId = null;
      } else {
        this.applyRatio(this.current);
        this.rafId = window.requestAnimationFrame((nextNow) => this.tick(nextNow));
      }
    }

    applyRatio(ratio) {
      if (!this.horizonEl) return;
      this.horizonEl.style.setProperty('--level-ratio', ratio.toFixed(4));

      const metrics =
        typeof this.getOverlapMetrics === 'function'
          ? this.getOverlapMetrics(ratio)
          : null;
      if (!metrics || !metrics.active) {
        this.horizonEl.style.setProperty('--line-center-alpha', '0.94');
        return;
      }

      const alpha = 0.94 - clamp(metrics.overlap, 0, 1) * 0.86;
      this.horizonEl.style.setProperty('--line-center-alpha', alpha.toFixed(3));
      this.horizonEl.style.setProperty(
        '--line-gap-inner',
        `${Math.round(metrics.gapInner)}px`
      );
      this.horizonEl.style.setProperty(
        '--line-gap-outer',
        `${Math.round(metrics.gapOuter)}px`
      );
    }
  }

  /**
   * Soft two-note rising chime ("pon-pon") synthesized with Web Audio.
   * No audio files needed, so it also works offline.
   */
  let sharedAudioCtx = null;

  function getSharedAudioContext() {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!sharedAudioCtx) {
      try {
        sharedAudioCtx = new AudioCtx();
      } catch {
        return null;
      }
    }
    if (
      sharedAudioCtx.state === 'suspended' &&
      typeof sharedAudioCtx.resume === 'function'
    ) {
      sharedAudioCtx.resume().catch(() => {});
    }
    return sharedAudioCtx;
  }

  function createChimePlayer() {
    const getContext = getSharedAudioContext;

    function playNote(ac, destination, freq, startAt, durationS) {
      // Soft attack (25ms) removes clicks; exponential decay sounds natural
      const env = ac.createGain();
      env.gain.setValueAtTime(0.0001, startAt);
      env.gain.exponentialRampToValueAtTime(0.9, startAt + 0.025);
      env.gain.exponentialRampToValueAtTime(0.0001, startAt + durationS);
      env.connect(destination);

      // Sine fundamental + faint harmonics for a gentle bell-like tone
      [[1, 1], [2, 0.18], [3, 0.05]].forEach(([mult, level]) => {
        const osc = ac.createOscillator();
        const partialGain = ac.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq * mult, startAt);
        partialGain.gain.value = level;
        osc.connect(partialGain);
        partialGain.connect(env);
        osc.start(startAt);
        osc.stop(startAt + durationS + 0.05);
      });
    }

    return {
      // Must be called from a user gesture (tap) so browsers allow audio later
      unlock() {
        const ac = getContext();
        if (!ac) return;
        try {
          const src = ac.createBufferSource();
          src.buffer = ac.createBuffer(1, 1, 22050);
          src.connect(ac.destination);
          src.start(0);
        } catch {
          // Ignore unlock failures; play() will retry resume
        }
      },
      play() {
        const ac = getContext();
        if (!ac) return false;
        const t0 = ac.currentTime + 0.03;
        const master = ac.createGain();
        master.gain.value = CHIME_VOLUME;
        const lowpass = ac.createBiquadFilter();
        lowpass.type = 'lowpass';
        lowpass.frequency.value = 4500;
        master.connect(lowpass);
        lowpass.connect(ac.destination);
        playNote(ac, master, 659.25, t0, 1.1); // E5
        playNote(ac, master, 880.0, t0 + 0.2, 1.6); // A5
        return true;
      },
    };
  }

  /**
   * Continuous synth voice whose filter cutoff or LFO rate follows how close
   * the speed is to the road-mode threshold (progress 0 -> 1).
   */
  class SynthEngine {
    constructor(getContext) {
      this.getContext = getContext;
      this.voice = null;
      this.teardownTimerId = null;
    }

    buildVoice(presetId) {
      const ac = this.getContext();
      if (!ac) return null;
      const preset = SYNTH_PRESETS[normalizeSynthPreset(presetId)];
      const now = ac.currentTime;

      const filter = ac.createBiquadFilter();
      filter.type = 'lowpass';
      filter.Q.value = preset.q;
      filter.frequency.setValueAtTime(preset.minCutoff, now);

      const tremolo = ac.createGain();
      tremolo.gain.value = 1;
      const out = ac.createGain();
      out.gain.setValueAtTime(0, now);
      filter.connect(tremolo);
      tremolo.connect(out);
      out.connect(ac.destination);

      const lfo = ac.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.setValueAtTime(SYNTH_LFO_MIN_HZ, now);
      const lfoToAmp = ac.createGain();
      lfoToAmp.gain.value = 0;
      const lfoToFilter = ac.createGain();
      lfoToFilter.gain.value = 0;
      // Smooth the LFO edges so the square "gate" at the peak doesn't click
      const lfoSmooth = ac.createBiquadFilter();
      lfoSmooth.type = 'lowpass';
      lfoSmooth.frequency.value = 70;
      lfoSmooth.Q.value = 0.7;
      lfo.connect(lfoSmooth);
      lfoSmooth.connect(lfoToAmp);
      lfoToAmp.connect(tremolo.gain);
      lfo.connect(lfoToFilter);
      lfoToFilter.connect(filter.detune);
      lfo.start(now);

      const oscillators = [lfo];
      preset.notes.forEach((freq) => {
        preset.layers.forEach((layer) => {
          const osc = ac.createOscillator();
          osc.type = layer.type;
          osc.frequency.setValueAtTime(freq, now);
          osc.detune.setValueAtTime(layer.detuneCents, now);
          const level = ac.createGain();
          level.gain.value = layer.level;
          osc.connect(level);
          level.connect(filter);
          osc.start(now);
          oscillators.push(osc);
        });
      });

      return {
        presetId: normalizeSynthPreset(presetId),
        preset,
        filter,
        tremolo,
        out,
        lfo,
        lfoToAmp,
        lfoToFilter,
        oscillators,
      };
    }

    clearTeardownTimer() {
      if (this.teardownTimerId !== null) {
        window.clearTimeout(this.teardownTimerId);
        this.teardownTimerId = null;
      }
    }

    teardown() {
      this.clearTeardownTimer();
      const voice = this.voice;
      if (!voice) return;
      this.voice = null;
      const ac = this.getContext();
      const now = ac ? ac.currentTime : 0;
      try {
        voice.out.gain.cancelScheduledValues(now);
        voice.out.gain.setTargetAtTime(0, now, 0.05);
      } catch {
        // Ignore scheduling errors on teardown
      }
      voice.oscillators.forEach((osc) => {
        try {
          osc.stop(now + 0.4);
        } catch {
          // Already stopped
        }
      });
      window.setTimeout(() => {
        try {
          voice.out.disconnect();
        } catch {
          // Already disconnected
        }
      }, 700);
    }

    fadeOut() {
      const voice = this.voice;
      if (!voice || !sharedAudioCtx) return;
      voice.out.gain.setTargetAtTime(0, sharedAudioCtx.currentTime, 0.35);
      if (this.teardownTimerId === null) {
        this.teardownTimerId = window.setTimeout(() => {
          this.teardownTimerId = null;
          this.teardown();
        }, 2500);
      }
    }

    update({ active, progress, mode, reverse, presetId, volume, atPeak = false }) {
      if (!active || normalizeSynthMode(mode) === SYNTH_MODES.OFF) {
        this.fadeOut();
        return;
      }
      this.clearTeardownTimer();
      if (!this.voice || this.voice.presetId !== normalizeSynthPreset(presetId)) {
        this.teardown();
        this.voice = this.buildVoice(presetId);
      }
      const voice = this.voice;
      const ac = this.getContext();
      if (!voice || !ac) return;

      const now = ac.currentTime;
      const tc = 0.6;
      const p = clamp(reverse ? 1 - progress : progress, 0, 1);
      const { preset } = voice;
      voice.out.gain.setTargetAtTime(clamp(volume, 0, 1) * 0.5, now, 0.4);

      if (mode === SYNTH_MODES.FILTER) {
        const cutoff =
          preset.minCutoff * Math.pow(preset.maxCutoff / preset.minCutoff, p);
        voice.filter.frequency.setTargetAtTime(cutoff, now, tc);
        voice.lfoToAmp.gain.setTargetAtTime(0, now, tc);
        voice.tremolo.gain.setTargetAtTime(1, now, tc);
        voice.lfoToFilter.gain.setTargetAtTime(0, now, tc);
      } else {
        const rate =
          SYNTH_LFO_MIN_HZ * Math.pow(SYNTH_LFO_MAX_HZ / SYNTH_LFO_MIN_HZ, p);
        voice.lfo.frequency.setTargetAtTime(rate, now, tc);
        voice.filter.frequency.setTargetAtTime(preset.lfoCutoff, now, tc);
        // At the threshold: normal -> choppy "ta-ta-ta" gate, reverse -> sustain
        const peakStyle = atPeak ? (reverse ? 'sustain' : 'gate') : 'wobble';
        const lfoType = peakStyle === 'gate' ? 'square' : 'sine';
        if (voice.lfo.type !== lfoType) {
          voice.lfo.type = lfoType;
        }
        const fast = 0.08;
        if (peakStyle === 'sustain') {
          voice.lfoToAmp.gain.setTargetAtTime(0, now, fast);
          voice.tremolo.gain.setTargetAtTime(1, now, fast);
          voice.lfoToFilter.gain.setTargetAtTime(0, now, fast);
        } else if (peakStyle === 'gate') {
          voice.lfoToAmp.gain.setTargetAtTime(0.5, now, fast);
          voice.tremolo.gain.setTargetAtTime(0.5, now, fast);
          voice.lfoToFilter.gain.setTargetAtTime(0, now, fast);
        } else {
          voice.lfoToAmp.gain.setTargetAtTime(SYNTH_TREMOLO_DEPTH / 2, now, tc);
          voice.tremolo.gain.setTargetAtTime(1 - SYNTH_TREMOLO_DEPTH / 2, now, tc);
          voice.lfoToFilter.gain.setTargetAtTime(SYNTH_LFO_FILTER_CENTS, now, tc);
        }
      }
    }
  }

  function initApp() {
    const colorScreen = document.getElementById('color-screen');
    const speedHorizon = document.getElementById('speed-horizon');
    const horizonScaleLeft = document.getElementById('horizon-scale-left');
    const horizonScaleRight = document.getElementById('horizon-scale-right');
    const statusMessage = document.getElementById('status-message');
    const speedReadout = document.getElementById('speed-readout');
    const speedReadoutInner = document.getElementById('speed-readout-inner');
    const speedValue = document.getElementById('speed-value');
    const dimmerOverlay = document.getElementById('dimmer-overlay');
    const onboardingScreen = document.getElementById('onboarding-screen');
    const onboardingBackButton = document.getElementById('onboarding-back-button');
    const onboardingGauge = document.getElementById('onboarding-gauge');
    const onboardingModeSummary = document.getElementById('onboarding-mode-summary');
    const onboardingSlider = document.getElementById('onboarding-slider');
    const onboardingSliderScale = document.getElementById('onboarding-slider-scale');
    const onboardingSpeedBadge = document.getElementById('onboarding-speed-badge');
    const onboardingStartButton = document.getElementById('onboarding-start-button');
    const onboardingDemoButton = document.getElementById('onboarding-demo-button');
    const gaugeTicksGroup = document.getElementById('gauge-ticks');
    const gaugeLabelsGroup = document.getElementById('gauge-labels');
    const gaugeMarkerGlow = document.getElementById('gauge-marker-glow');
    const gaugeMarkerNeedle = document.getElementById('gauge-marker-needle');
    const gaugeMarkerDot = document.getElementById('gauge-marker-dot');
    const gaugeSpeedValue = document.getElementById('gauge-speed-value');
    const gaugeColorBar = document.getElementById('gauge-color-bar');
    const gaugeGlowStop = document.getElementById('gauge-glow-stop');
    const gaugeGlowStopMid = document.getElementById('gauge-glow-stop-mid');
    const startScreen = document.getElementById('start-screen');
    const startButton = document.getElementById('start-button');
    const startDemoButton = document.getElementById('start-demo-button');
    const showOnboardingButton = document.getElementById('show-onboarding-button');
    const demoBar = document.getElementById('demo-bar');
    const demoSlider = document.getElementById('demo-slider');
    const demoSpeedLabel = document.getElementById('demo-speed-label');
    const demoExitButton = document.getElementById('demo-exit-button');
    const settingsPanel = document.getElementById('settings-panel');
    const settingsClose = document.getElementById('settings-close');
    const roadNormalButton = document.getElementById('road-normal');
    const roadHighwayButton = document.getElementById('road-highway');
    const roadModeButtons = [roadNormalButton, roadHighwayButton].filter(Boolean);
    const dimmerSlider = document.getElementById('dimmer-slider');
    const dimmerValue = document.getElementById('dimmer-value');
    const showSpeedToggle = document.getElementById('show-speed-toggle');
    const showHorizonToggle = document.getElementById('show-horizon-toggle');
    const demoModeToggle = document.getElementById('demo-mode-toggle');
    const themeButtons = Array.from(
      document.querySelectorAll('#color-theme-group .theme-option')
    );
    const themePreviewCustom = document.getElementById('theme-preview-custom');
    const colorStopsSection = document.getElementById('color-stops-section');
    const colorStopsNote = document.getElementById('color-stops-note');
    const colorStopsList = document.getElementById('color-stops-list');
    const addStopButton = document.getElementById('add-stop-button');
    const resetSettingsButton = document.getElementById('reset-settings-button');
    const chimeToggle = document.getElementById('chime-toggle');
    const chimeTestButton = document.getElementById('chime-test-button');
    const chimeThresholdLabel = document.getElementById('chime-threshold-label');
    const chimePlayer = createChimePlayer();
    const synthEngine = new SynthEngine(getSharedAudioContext);
    const synthModeButtons = Array.from(
      document.querySelectorAll('#synth-mode-group [data-synth-mode]')
    );
    const synthPresetButtons = Array.from(
      document.querySelectorAll('#synth-preset-group [data-synth-preset]')
    );
    const synthOptions = document.getElementById('synth-options');
    const synthReverseToggle = document.getElementById('synth-reverse-toggle');
    const synthVolumeSlider = document.getElementById('synth-volume-slider');
    const synthVolumeValue = document.getElementById('synth-volume-value');
    const synthFilterHint = document.getElementById('synth-filter-hint');
    const synthLfoHint = document.getElementById('synth-lfo-hint');

    const settings = loadSettings();
    const state = {
      started: false,
      demoOnly: false,
      onboardingDone: loadOnboardingCompleted(),
      onboardingSpeed: ONBOARDING_INITIAL_SPEED,
      demoMode: false,
      demoSpeed: 0,
      gpsStatus: 'waiting', // 'waiting' | 'active' | 'denied' | 'unsupported'
      smoothedSpeedKmh: null,
      lastGpsUpdateMs: 0,
      lastFix: null,
      watchId: null,
      staleTimerId: null,
      settingsHideTimerId: null,
      wakeLockSentinel: null,
      chimeArmed: true,
      lastChimeMs: 0,
      synthOn: false,
      synthAtPeak: false,
    };

    const reducedMotionMql =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null;

    function isReducedMotion() {
      if (typeof window.matchMedia === 'function') {
        try {
          return Boolean(
            window.matchMedia('(prefers-reduced-motion: reduce)').matches
          );
        } catch {
          // Fall back to cached MediaQueryList
        }
      }
      return Boolean(reducedMotionMql && reducedMotionMql.matches);
    }

    const colorAnimator = new ColorAnimator(
      colorScreen,
      COLOR_FADE_MS,
      isReducedMotion
    );

    function computeLineOverlapMetrics(ratio) {
      if (!settings.showSpeed || speedReadout.classList.contains('hidden')) {
        return { active: false, overlap: 0, gapInner: 110, gapOuter: 165 };
      }

      const viewportH = window.innerHeight || 0;
      if (
        speedReadoutInner &&
        typeof speedReadoutInner.getBoundingClientRect === 'function' &&
        viewportH > 0
      ) {
        const rect = speedReadoutInner.getBoundingClientRect();
        if (rect && rect.height > 0 && rect.width > 0) {
          const lineY = viewportH * (1 - ratio);
          const centerY = (rect.top + rect.bottom) * 0.5;
          const halfHeight = rect.height * 0.5 + 16;
          const fadeMargin = 28;
          const dist = Math.abs(lineY - centerY);
          let overlap = 0;
          if (dist <= halfHeight) {
            overlap = 1;
          } else if (dist < halfHeight + fadeMargin) {
            overlap = 1 - (dist - halfHeight) / fadeMargin;
          }
          const gapInner = Math.max(48, rect.width * 0.52);
          const gapOuter = gapInner + 42;
          return { active: true, overlap, gapInner, gapOuter };
        }
      }

      // Fallback band when layout geometry is unavailable
      const centerRatio = state.demoMode ? 0.58 : 0.5;
      const distRatio = Math.abs(ratio - centerRatio);
      const overlap =
        distRatio <= 0.14 ? 1 : distRatio < 0.24 ? 1 - (distRatio - 0.14) / 0.1 : 0;
      return { active: true, overlap, gapInner: 110, gapOuter: 165 };
    }

    const levelAnimator = new LevelAnimator(
      speedHorizon,
      computeLineOverlapMetrics,
      isReducedMotion
    );

    if (reducedMotionMql) {
      const handleReducedMotionChange = () => {
        if (isReducedMotion()) {
          colorAnimator.snapNow();
          levelAnimator.snapNow();
        }
      };
      if (typeof reducedMotionMql.addEventListener === 'function') {
        reducedMotionMql.addEventListener('change', handleReducedMotionChange);
      } else if (typeof reducedMotionMql.addListener === 'function') {
        reducedMotionMql.addListener(handleReducedMotionChange);
      }
    }

    let builtHorizonRoadMode = null;

    function buildHorizonScales(roadMode = settings.roadMode, { force = false } = {}) {
      const activeMode = normalizeRoadMode(roadMode);
      if (!force && builtHorizonRoadMode === activeMode) {
        return;
      }
      builtHorizonRoadMode = activeMode;

      const modeConfig = getRoadModeConfig(activeMode);
      const ticks = getRoadModeScaleTicks(activeMode);
      if (speedHorizon) {
        speedHorizon.dataset.roadMode = modeConfig.id;
        speedHorizon.dataset.maxKmh = String(modeConfig.maxKmh);
      }

      const containers = [horizonScaleLeft, horizonScaleRight].filter(Boolean);
      containers.forEach((container) => {
        container.textContent = '';
        ticks.forEach(({ speed, isMajor, ratio }) => {
          const tick = document.createElement('div');
          tick.className = `horizon-tick ${
            isMajor ? 'horizon-tick--major' : 'horizon-tick--minor'
          }`;
          tick.dataset.speed = String(speed);
          if (speed === 0) {
            tick.classList.add('horizon-tick--edge-bottom');
          } else if (speed === modeConfig.maxKmh) {
            tick.classList.add('horizon-tick--edge-top');
          }
          tick.style.bottom = `${Number((ratio * 100).toFixed(4))}%`;

          const mark = document.createElement('span');
          mark.className = 'horizon-tick-mark';
          tick.appendChild(mark);

          if (isMajor && speed > 0) {
            const label = document.createElement('span');
            label.className = 'horizon-tick-label';
            label.textContent = String(speed);
            tick.appendChild(label);
          }

          container.appendChild(tick);
        });
      });
    }

    function updateDemoBarClearance() {
      if (!state.demoMode || demoBar.classList.contains('hidden')) {
        colorScreen.style.removeProperty('--demo-bar-clearance');
        return;
      }
      const height = demoBar.offsetHeight;
      if (height > 0) {
        colorScreen.style.setProperty('--demo-bar-clearance', `${height + 18}px`);
      }
      levelAnimator.refreshOverlap();
    }

    /* ---------- Onboarding SVG Speedometer & Flow ---------- */

    const SVG_NS = 'http://www.w3.org/2000/svg';
    const GAUGE_CX = 180;
    const GAUGE_CY = 186;
    const GAUGE_TICK_OUTER_R = 144;
    const GAUGE_LABEL_R = 160;
    const GAUGE_MARKER_INNER_R = 110;
    const GAUGE_MARKER_OUTER_R = 148;
    const gaugeTickEntries = [];
    let builtOnboardingRoadMode = null;

    function speedToGaugeAngle(speedKmh, maxSpeedKmh = getRoadModeMaxKmh(settings.roadMode)) {
      const safeMax =
        Number.isFinite(maxSpeedKmh) && maxSpeedKmh > 0
          ? maxSpeedKmh
          : getRoadModeMaxKmh(DEFAULT_ROAD_MODE);
      const ratio = clamp(speedKmh, ONBOARDING_MIN_SPEED, safeMax) / safeMax;
      return Math.PI * (1 - ratio);
    }

    function gaugePolarPoint(radius, angleRad) {
      return {
        x: GAUGE_CX + radius * Math.cos(angleRad),
        y: GAUGE_CY - radius * Math.sin(angleRad),
      };
    }

    function buildOnboardingSliderScale(roadMode = settings.roadMode) {
      if (!onboardingSliderScale) return;
      const majorTicks = getRoadModeMajorTicks(roadMode);
      onboardingSliderScale.textContent = '';
      majorTicks.forEach((speed, index) => {
        const span = document.createElement('span');
        span.textContent =
          index === majorTicks.length - 1 ? `${speed} km/h` : String(speed);
        onboardingSliderScale.appendChild(span);
      });
    }

    function buildOnboardingGauge(roadMode = settings.roadMode, { force = false } = {}) {
      const activeMode = normalizeRoadMode(roadMode);
      if (!force && builtOnboardingRoadMode === activeMode) {
        return;
      }
      builtOnboardingRoadMode = activeMode;

      const modeConfig = getRoadModeConfig(activeMode);
      const maxSpeedKmh = modeConfig.maxKmh;

      buildOnboardingSliderScale(activeMode);

      if (!gaugeTicksGroup || !gaugeLabelsGroup) return;

      gaugeTicksGroup.textContent = '';
      gaugeLabelsGroup.textContent = '';
      gaugeTickEntries.length = 0;

      for (let speed = ONBOARDING_MIN_SPEED; speed <= maxSpeedKmh; speed += 1) {
        const angle = speedToGaugeAngle(speed, maxSpeedKmh);
        const isMajor = speed % modeConfig.majorTickStepKmh === 0;
        const isMid = !isMajor && speed % modeConfig.minorTickStepKmh === 0;
        const innerR = isMajor ? 118 : isMid ? 125 : 130;
        const strokeWidth = isMajor ? '2.4' : isMid ? '1.75' : '1.25';
        const inner = gaugePolarPoint(innerR, angle);
        const outer = gaugePolarPoint(GAUGE_TICK_OUTER_R, angle);

        const line = document.createElementNS(SVG_NS, 'line');
        line.setAttribute('x1', inner.x.toFixed(2));
        line.setAttribute('y1', inner.y.toFixed(2));
        line.setAttribute('x2', outer.x.toFixed(2));
        line.setAttribute('y2', outer.y.toFixed(2));
        line.setAttribute('stroke-width', strokeWidth);
        line.setAttribute('stroke-linecap', 'round');
        line.dataset.speed = String(speed);
        line.dataset.tick = isMajor ? 'major' : isMid ? 'minor' : 'step';

        gaugeTicksGroup.appendChild(line);
        gaugeTickEntries.push({ speed, line });
      }

      getRoadModeMajorTicks(activeMode).forEach((speed) => {
        const angle = speedToGaugeAngle(speed, maxSpeedKmh);
        const pos = gaugePolarPoint(GAUGE_LABEL_R, angle);
        const label = document.createElementNS(SVG_NS, 'text');
        label.setAttribute('x', pos.x.toFixed(2));
        label.setAttribute('y', pos.y.toFixed(2));
        label.setAttribute('text-anchor', 'middle');
        label.setAttribute('dominant-baseline', 'middle');
        label.textContent = String(speed);
        gaugeLabelsGroup.appendChild(label);
      });
    }

    function buildThemeGradient(
      theme,
      customStops,
      roadMode = settings.roadMode,
      maxSpeedKmh = getRoadModeMaxKmh(roadMode)
    ) {
      const modeMaxKmh = getRoadModeMaxKmh(roadMode);
      const safeMax =
        Number.isFinite(maxSpeedKmh) && maxSpeedKmh > 0
          ? maxSpeedKmh
          : modeMaxKmh;
      const activeStops = getRoadModeColorStops(theme, customStops, roadMode);

      const speedSet = [];
      for (let speed = ONBOARDING_MIN_SPEED; speed <= safeMax; speed += 5) {
        speedSet.push(speed);
      }
      speedSet.push(safeMax);
      activeStops.forEach((stop) => {
        if (stop.speed >= ONBOARDING_MIN_SPEED && stop.speed <= safeMax) {
          speedSet.push(stop.speed);
        }
      });
      speedSet.sort((a, b) => a - b);

      const uniqueSpeeds = [];
      speedSet.forEach((speed) => {
        if (
          uniqueSpeeds.length === 0 ||
          Math.abs(speed - uniqueSpeeds[uniqueSpeeds.length - 1]) > 1e-4
        ) {
          uniqueSpeeds.push(speed);
        }
      });

      const samples = uniqueSpeeds.map((speed) => {
        const pct = ((speed - ONBOARDING_MIN_SPEED) / safeMax) * 100;
        const resolved = resolveSpeedColor(speed, theme, customStops, roadMode);
        return `${resolved.css} ${pct.toFixed(1)}%`;
      });
      return `linear-gradient(90deg, ${samples.join(', ')})`;
    }

    function updateOnboardingPreview(speedKmh) {
      const modeConfig = getRoadModeConfig(settings.roadMode);
      const maxSpeedKmh = modeConfig.maxKmh;
      buildOnboardingGauge(modeConfig.id);

      const speed = clamp(
        Math.round(Number(speedKmh)),
        ONBOARDING_MIN_SPEED,
        maxSpeedKmh
      );
      state.onboardingSpeed = speed;

      const color = resolveSpeedColor(
        speed,
        settings.colorTheme,
        settings.colorStops,
        modeConfig.id
      );
      if (onboardingScreen) {
        onboardingScreen.style.setProperty('--preview-hue', color.hue.toFixed(1));
        onboardingScreen.style.setProperty('--preview-color', color.css);
        onboardingScreen.style.setProperty(
          '--preview-glow',
          formatRgba(color.r, color.g, color.b, 0.2)
        );
        onboardingScreen.style.setProperty(
          '--slider-gradient',
          buildThemeGradient(
            settings.colorTheme,
            settings.colorStops,
            modeConfig.id,
            maxSpeedKmh
          )
        );
      }

      if (onboardingModeSummary) {
        onboardingModeSummary.textContent = `${modeConfig.label}・色変化 ${modeConfig.colorStartKmh}〜${modeConfig.peakKmh} km/h`;
      }

      if (onboardingGauge) {
        onboardingGauge.setAttribute(
          'aria-label',
          `速度に応じた色の変化を示す半円スピードメーター（${modeConfig.label}・${ONBOARDING_MIN_SPEED}から${maxSpeedKmh} km/h）`
        );
      }

      gaugeTickEntries.forEach((entry) => {
        const tickColor = resolveSpeedColor(
          entry.speed,
          settings.colorTheme,
          settings.colorStops,
          modeConfig.id
        );
        entry.line.setAttribute('stroke', tickColor.css);
        entry.line.setAttribute('opacity', entry.speed <= speed ? '1' : '0.26');
      });

      const angle = speedToGaugeAngle(speed, maxSpeedKmh);
      const markerInner = gaugePolarPoint(GAUGE_MARKER_INNER_R, angle);
      const markerOuter = gaugePolarPoint(GAUGE_MARKER_OUTER_R, angle);

      if (gaugeMarkerGlow) {
        gaugeMarkerGlow.setAttribute('x1', markerInner.x.toFixed(2));
        gaugeMarkerGlow.setAttribute('y1', markerInner.y.toFixed(2));
        gaugeMarkerGlow.setAttribute('x2', markerOuter.x.toFixed(2));
        gaugeMarkerGlow.setAttribute('y2', markerOuter.y.toFixed(2));
        gaugeMarkerGlow.setAttribute('stroke', color.css);
      }

      if (gaugeMarkerNeedle) {
        gaugeMarkerNeedle.setAttribute('x1', markerInner.x.toFixed(2));
        gaugeMarkerNeedle.setAttribute('y1', markerInner.y.toFixed(2));
        gaugeMarkerNeedle.setAttribute('x2', markerOuter.x.toFixed(2));
        gaugeMarkerNeedle.setAttribute('y2', markerOuter.y.toFixed(2));
      }

      if (gaugeMarkerDot) {
        gaugeMarkerDot.setAttribute('cx', markerOuter.x.toFixed(2));
        gaugeMarkerDot.setAttribute('cy', markerOuter.y.toFixed(2));
        gaugeMarkerDot.setAttribute('stroke', color.css);
      }

      if (gaugeSpeedValue) {
        gaugeSpeedValue.textContent = String(speed);
      }
      if (gaugeColorBar) {
        gaugeColorBar.setAttribute('fill', color.css);
      }
      if (gaugeGlowStop) {
        gaugeGlowStop.setAttribute('stop-color', color.css);
      }
      if (gaugeGlowStopMid) {
        gaugeGlowStopMid.setAttribute('stop-color', color.css);
      }
      if (onboardingSpeedBadge) {
        onboardingSpeedBadge.textContent = `${speed} km/h`;
      }
      if (onboardingSlider) {
        onboardingSlider.min = String(ONBOARDING_MIN_SPEED);
        onboardingSlider.max = String(maxSpeedKmh);
        onboardingSlider.value = String(speed);
        onboardingSlider.setAttribute(
          'aria-label',
          `プレビュー速度 (${ONBOARDING_MIN_SPEED}から${maxSpeedKmh} km/h)`
        );
        onboardingSlider.setAttribute('aria-valuemin', String(ONBOARDING_MIN_SPEED));
        onboardingSlider.setAttribute('aria-valuemax', String(maxSpeedKmh));
        onboardingSlider.setAttribute('aria-valuenow', String(speed));
        onboardingSlider.setAttribute('aria-valuetext', `${speed} km/h`);
      }
    }

    function showOnboardingScreen({ allowBack = false, focusTarget = null } = {}) {
      if (!onboardingScreen) return;
      updateOnboardingPreview(state.onboardingSpeed);
      if (onboardingBackButton) {
        onboardingBackButton.classList.toggle('hidden', !allowBack);
      }
      startScreen.classList.add('hidden');
      startScreen.setAttribute('aria-hidden', 'true');
      onboardingScreen.classList.remove('hidden');
      onboardingScreen.setAttribute('aria-hidden', 'false');
      onboardingScreen.scrollTop = 0;

      if (focusTarget && typeof focusTarget.focus === 'function') {
        focusTarget.focus();
      }
    }

    function showStartScreen({ restoreFocus = false } = {}) {
      if (onboardingScreen) {
        onboardingScreen.classList.add('hidden');
        onboardingScreen.setAttribute('aria-hidden', 'true');
      }
      startScreen.classList.remove('hidden');
      startScreen.setAttribute('aria-hidden', 'false');

      if (restoreFocus && showOnboardingButton) {
        showOnboardingButton.focus();
      }
    }

    function startSession() {
      state.onboardingDone = true;
      saveOnboardingCompleted();
      state.started = true;
      state.demoOnly = false;
      state.demoMode = false;

      if (onboardingScreen) {
        onboardingScreen.classList.add('hidden');
        onboardingScreen.setAttribute('aria-hidden', 'true');
      }
      startScreen.classList.add('hidden');
      startScreen.setAttribute('aria-hidden', 'true');

      chimePlayer.unlock();
      requestFullscreenSafe();
      acquireWakeLock();
      startGeolocation();

      if (state.staleTimerId === null) {
        state.staleTimerId = window.setInterval(checkGpsStaleness, 500);
      }
      syncSettingsControls();
      refreshDisplay();
    }

    function startDemoSession() {
      state.started = true;
      state.demoOnly = true;
      state.demoMode = true;
      if (state.demoSpeed === 0) {
        state.demoSpeed = 40;
      }

      if (onboardingScreen) {
        onboardingScreen.classList.add('hidden');
        onboardingScreen.setAttribute('aria-hidden', 'true');
      }
      startScreen.classList.add('hidden');
      startScreen.setAttribute('aria-hidden', 'true');

      chimePlayer.unlock();
      requestFullscreenSafe();
      acquireWakeLock();
      syncSettingsControls();
      refreshDisplay();
      updateDemoBarClearance();
    }

    function exitDemoMode() {
      state.demoMode = false;
      demoBar.classList.add('hidden');
      colorScreen.classList.remove('is-demo-active');
      demoModeToggle.checked = false;
      updateDemoBarClearance();

      if (state.demoOnly) {
        state.demoOnly = false;
        state.started = false;
        hideSettingsPanel();
        releaseWakeLock();
        showStartScreen();
        refreshDisplay();
        return;
      }

      checkGpsStaleness();
      refreshDisplay();
    }

    /* ---------- Display & Settings Rendering ---------- */

    function applyDimmer() {
      const opacity = clamp(settings.dimmer, 0, MAX_DIMMER);
      dimmerOverlay.style.opacity = String(opacity);
      dimmerSlider.value = String(opacity);
      dimmerValue.textContent = `${Math.round(opacity * 100)}%`;
    }

    function updateSpeedDisplay(speedKmh, { fastLevel = false } = {}) {
      statusMessage.classList.add('hidden');
      const color = resolveSpeedColor(
        speedKmh,
        settings.colorTheme,
        settings.colorStops,
        settings.roadMode
      );
      colorAnimator.setTarget({
        mode: color.mode,
        r: color.r,
        g: color.g,
        b: color.b,
        h: color.hue,
        s: color.saturation,
        l: color.lightness,
        inactive: false,
      });

      if (speedValue) {
        speedValue.textContent = String(Math.round(speedKmh));
      } else {
        speedReadout.textContent = `${Math.round(speedKmh)} km/h`;
      }
      speedReadout.classList.toggle('hidden', !settings.showSpeed);

      const levelRatio = speedToLevelRatio(speedKmh, settings.roadMode);
      if (speedHorizon) {
        speedHorizon.classList.toggle('hidden', !settings.showHorizon);
      }
      if (settings.showHorizon) {
        levelAnimator.setTarget(levelRatio, { fast: fastLevel });
        levelAnimator.refreshOverlap();
      } else {
        levelAnimator.reset(levelRatio);
      }

      checkSpeedChime(speedKmh);
      updateSynth(speedKmh);
    }

    function checkSpeedChime(speedKmh) {
      if (!Number.isFinite(speedKmh)) return;
      const threshold = getRoadModePeakKmh(settings.roadMode);
      if (speedKmh < threshold - CHIME_HYSTERESIS_KMH) {
        state.chimeArmed = true;
        return;
      }
      if (!settings.chimeEnabled || !state.chimeArmed || speedKmh < threshold) {
        return;
      }
      const now = Date.now();
      const cooldown = state.demoMode ? CHIME_DEMO_COOLDOWN_MS : CHIME_COOLDOWN_MS;
      if (now - state.lastChimeMs < cooldown) return;
      state.chimeArmed = false;
      state.lastChimeMs = now;
      chimePlayer.play();
    }

    function updateSynth(speedKmh) {
      const usable =
        state.started &&
        Number.isFinite(speedKmh) &&
        normalizeSynthMode(settings.synthMode) !== SYNTH_MODES.OFF &&
        document.visibilityState === 'visible';
      const modeConfig = getRoadModeConfig(settings.roadMode);
      const startKmh = modeConfig.colorStartKmh;

      if (!usable) {
        state.synthOn = false;
      } else if (speedKmh >= startKmh) {
        state.synthOn = true;
      } else if (speedKmh < startKmh - SYNTH_OFF_HYSTERESIS_KMH) {
        state.synthOn = false;
      }

      if (!usable) {
        state.synthAtPeak = false;
      } else if (speedKmh >= modeConfig.peakKmh) {
        state.synthAtPeak = true;
      } else if (speedKmh < modeConfig.peakKmh - SYNTH_PEAK_HYSTERESIS_KMH) {
        state.synthAtPeak = false;
      }

      const span = modeConfig.peakKmh - startKmh;
      const progress =
        usable && span > 0 ? clamp((speedKmh - startKmh) / span, 0, 1) : 0;
      synthEngine.update({
        active: state.synthOn,
        progress,
        mode: settings.synthMode,
        reverse: settings.synthReverse,
        presetId: settings.synthPreset,
        volume: settings.synthVolume,
        atPeak: state.synthAtPeak,
      });
    }

    function refreshDisplay() {
      colorScreen.classList.toggle('is-demo-active', state.demoMode);

      if (state.demoMode) {
        updateSpeedDisplay(state.demoSpeed, { fastLevel: true });
        return;
      }

      if (state.gpsStatus === 'active' && state.smoothedSpeedKmh !== null) {
        updateSpeedDisplay(state.smoothedSpeedKmh, { fastLevel: false });
        return;
      }

      // GPS unavailable, stale, or permission denied -> dark gray #333, hide both number & bar
      if (state.gpsStatus === 'denied') {
        statusMessage.textContent = '位置情報が許可されていません';
      } else if (state.gpsStatus === 'unsupported') {
        statusMessage.textContent = '位置情報が利用できません';
      } else {
        statusMessage.textContent = 'GPS待機中';
      }
      statusMessage.classList.remove('hidden');
      speedReadout.classList.add('hidden');
      if (speedHorizon) {
        speedHorizon.classList.add('hidden');
      }
      levelAnimator.reset(0);
      updateSynth(NaN);
      colorAnimator.setTarget({
        mode: settings.colorTheme === COLOR_THEMES.ASTRA ? 'rgb' : 'hsl',
        inactive: true,
      });
    }

    function getCustomMaxStopSpeed() {
      const normalized = normalizeColorStops(settings.colorStops);
      return normalized.length > 0 ? normalized[normalized.length - 1].speed : 0;
    }

    function updateCustomStopConversionLabels() {
      const modeConfig = getRoadModeConfig(settings.roadMode);
      const maxStopSpeed = getCustomMaxStopSpeed();

      if (colorStopsNote) {
        if (maxStopSpeed > 0) {
          colorStopsNote.textContent = `入力値は基準値のまま保存し、0〜最大停止点（${formatScaledSpeed(maxStopSpeed)}）を${modeConfig.label}の ${modeConfig.colorStartKmh}〜${modeConfig.peakKmh} km/h に比例換算して適用します。`;
        } else {
          colorStopsNote.textContent =
            '入力値は基準値のまま保存します（最大停止点が 0 のため換算されません）。';
        }
      }

      if (!colorStopsList) return;
      const convertedEls = colorStopsList.querySelectorAll('.stop-converted');
      convertedEls.forEach((el, index) => {
        const stop = settings.colorStops[index];
        if (!stop) return;
        const baseVal = Number.isFinite(Number(stop.speed))
          ? Math.max(0, Number(stop.speed))
          : 0;
        const converted = convertCustomStopSpeed(
          baseVal,
          maxStopSpeed,
          modeConfig.id
        );
        el.textContent = `基準 ${formatScaledSpeed(baseVal)} → 換算 ${formatScaledSpeed(converted)} km/h`;
      });
    }

    function syncRoadModeControls() {
      const activeMode = normalizeRoadMode(settings.roadMode);
      settings.roadMode = activeMode;
      if (roadNormalButton) {
        roadNormalButton.setAttribute(
          'aria-pressed',
          activeMode === ROAD_MODES.NORMAL ? 'true' : 'false'
        );
      }
      if (roadHighwayButton) {
        roadHighwayButton.setAttribute(
          'aria-pressed',
          activeMode === ROAD_MODES.HIGHWAY ? 'true' : 'false'
        );
      }
      buildHorizonScales(activeMode);
      buildOnboardingGauge(activeMode);
      updateCustomStopConversionLabels();
      if (chimeThresholdLabel) {
        chimeThresholdLabel.textContent = String(getRoadModePeakKmh(activeMode));
      }
    }

    function syncThemeControls() {
      themeButtons.forEach((btn) => {
        const isActive = btn.dataset.theme === settings.colorTheme;
        btn.setAttribute('aria-checked', isActive ? 'true' : 'false');
      });

      if (themePreviewCustom) {
        themePreviewCustom.style.background = buildThemeGradient(
          COLOR_THEMES.CUSTOM,
          settings.colorStops,
          settings.roadMode,
          getRoadModePeakKmh(settings.roadMode)
        );
      }

      if (colorStopsSection) {
        colorStopsSection.classList.toggle(
          'hidden',
          settings.colorTheme !== COLOR_THEMES.CUSTOM
        );
      }
    }

    function renderColorStops() {
      colorStopsList.textContent = '';

      settings.colorStops.forEach((stop, index) => {
        const item = document.createElement('div');
        item.className = 'stop-item';

        const row = document.createElement('div');
        row.className = 'stop-row';

        const swatch = document.createElement('span');
        swatch.className = 'stop-swatch';
        swatch.style.backgroundColor = formatHsl(
          stop.hue,
          COLOR_SATURATION,
          COLOR_LIGHTNESS
        );

        const speedInput = document.createElement('input');
        speedInput.type = 'number';
        speedInput.className = 'stop-input';
        speedInput.min = '0';
        speedInput.max = '300';
        speedInput.step = '1';
        speedInput.value = String(stop.speed);
        speedInput.setAttribute('aria-label', `停止点 ${index + 1} の基準値`);

        const speedUnit = document.createElement('span');
        speedUnit.className = 'stop-unit';
        speedUnit.textContent = '基準';

        const hueInput = document.createElement('input');
        hueInput.type = 'number';
        hueInput.className = 'stop-input';
        hueInput.min = '0';
        hueInput.max = '360';
        hueInput.step = '1';
        hueInput.value = String(stop.hue);
        hueInput.setAttribute('aria-label', `停止点 ${index + 1} の色相 (0-360)`);

        const hueUnit = document.createElement('span');
        hueUnit.className = 'stop-unit';
        hueUnit.textContent = '°';

        const removeBtn = document.createElement('button');
        removeBtn.type = 'button';
        removeBtn.className = 'stop-remove';
        removeBtn.textContent = '×';
        removeBtn.disabled = settings.colorStops.length <= 2;
        removeBtn.setAttribute('aria-label', `停止点 ${index + 1} を削除`);

        const convertedLabel = document.createElement('span');
        convertedLabel.className = 'stop-converted';

        speedInput.addEventListener('input', () => {
          if (speedInput.value.trim() === '') {
            resetSettingsAutoHideTimer();
            return;
          }
          const parsed = Number(speedInput.value);
          if (Number.isFinite(parsed) && parsed >= 0) {
            settings.colorStops[index].speed = parsed;
            saveSettings(settings);
            updateCustomStopConversionLabels();
            syncThemeControls();
            updateOnboardingPreview(state.onboardingSpeed);
            refreshDisplay();
          }
          resetSettingsAutoHideTimer();
        });

        hueInput.addEventListener('input', () => {
          if (hueInput.value.trim() === '') {
            resetSettingsAutoHideTimer();
            return;
          }
          const parsed = Number(hueInput.value);
          if (Number.isFinite(parsed)) {
            const clampedHue = clamp(parsed, 0, 360);
            settings.colorStops[index].hue = clampedHue;
            swatch.style.backgroundColor = formatHsl(
              clampedHue,
              COLOR_SATURATION,
              COLOR_LIGHTNESS
            );
            saveSettings(settings);
            syncThemeControls();
            updateOnboardingPreview(state.onboardingSpeed);
            refreshDisplay();
          }
          resetSettingsAutoHideTimer();
        });

        removeBtn.addEventListener('click', () => {
          if (settings.colorStops.length <= 2) return;
          settings.colorStops.splice(index, 1);
          saveSettings(settings);
          renderColorStops();
          syncThemeControls();
          updateOnboardingPreview(state.onboardingSpeed);
          refreshDisplay();
          resetSettingsAutoHideTimer();
        });

        row.append(swatch, speedInput, speedUnit, hueInput, hueUnit, removeBtn);
        item.append(row, convertedLabel);
        colorStopsList.appendChild(item);
      });

      updateCustomStopConversionLabels();
    }

    function syncSynthControls() {
      const mode = normalizeSynthMode(settings.synthMode);
      synthModeButtons.forEach((btn) => {
        btn.setAttribute(
          'aria-pressed',
          btn.dataset.synthMode === mode ? 'true' : 'false'
        );
      });
      synthPresetButtons.forEach((btn) => {
        btn.setAttribute(
          'aria-pressed',
          btn.dataset.synthPreset === normalizeSynthPreset(settings.synthPreset)
            ? 'true'
            : 'false'
        );
      });
      if (synthOptions) {
        synthOptions.classList.toggle('hidden', mode === SYNTH_MODES.OFF);
      }
      if (synthReverseToggle) {
        synthReverseToggle.checked = Boolean(settings.synthReverse);
      }
      if (synthFilterHint) {
        synthFilterHint.textContent = settings.synthReverse
          ? '近づくと閉じる'
          : '近づくと開く';
      }
      if (synthLfoHint) {
        synthLfoHint.textContent = settings.synthReverse
          ? '近づくと遅く'
          : '近づくと速く';
      }
      if (synthVolumeSlider) {
        synthVolumeSlider.value = String(settings.synthVolume);
      }
      if (synthVolumeValue) {
        synthVolumeValue.textContent = `${Math.round(settings.synthVolume * 100)}%`;
      }
    }

    function syncSettingsControls() {
      syncRoadModeControls();
      applyDimmer();
      showSpeedToggle.checked = settings.showSpeed;
      if (showHorizonToggle) {
        showHorizonToggle.checked = settings.showHorizon;
      }
      if (chimeToggle) {
        chimeToggle.checked = settings.chimeEnabled;
      }
      syncSynthControls();
      demoModeToggle.checked = state.demoMode;
      demoBar.classList.toggle('hidden', !state.demoMode);
      colorScreen.classList.toggle('is-demo-active', state.demoMode);
      demoSlider.value = String(state.demoSpeed);
      demoSpeedLabel.textContent = `${Math.round(state.demoSpeed)} km/h`;
      syncThemeControls();
      renderColorStops();
    }

    /* ---------- Settings Auto-Hide ---------- */

    function clearSettingsAutoHideTimer() {
      if (state.settingsHideTimerId !== null) {
        window.clearTimeout(state.settingsHideTimerId);
        state.settingsHideTimerId = null;
      }
    }

    function hideSettingsPanel() {
      settingsPanel.classList.add('hidden');
      clearSettingsAutoHideTimer();
    }

    function resetSettingsAutoHideTimer() {
      clearSettingsAutoHideTimer();
      if (!settingsPanel.classList.contains('hidden')) {
        state.settingsHideTimerId = window.setTimeout(() => {
          hideSettingsPanel();
        }, SETTINGS_AUTO_HIDE_MS);
      }
    }

    function showSettingsPanel() {
      settings.colorStops = normalizeColorStops(settings.colorStops);
      syncRoadModeControls();
      syncThemeControls();
      renderColorStops();
      settingsPanel.classList.remove('hidden');
      resetSettingsAutoHideTimer();
    }

    function toggleSettingsPanel() {
      if (!state.started) return;
      if (settingsPanel.classList.contains('hidden')) {
        showSettingsPanel();
      } else {
        hideSettingsPanel();
      }
    }

    /* ---------- Wake Lock & Fullscreen ---------- */

    async function acquireWakeLock() {
      if (!state.started || !('wakeLock' in navigator)) {
        return;
      }
      if (document.visibilityState !== 'visible') {
        return;
      }
      try {
        if (state.wakeLockSentinel) {
          return;
        }
        const sentinel = await navigator.wakeLock.request('screen');
        state.wakeLockSentinel = sentinel;
        sentinel.addEventListener('release', () => {
          if (state.wakeLockSentinel === sentinel) {
            state.wakeLockSentinel = null;
          }
        });
      } catch {
        // Wake Lock may fail on unsupported devices or low battery; continue safely
      }
    }

    function releaseWakeLock() {
      const sentinel = state.wakeLockSentinel;
      state.wakeLockSentinel = null;
      if (sentinel && typeof sentinel.release === 'function') {
        try {
          const result = sentinel.release();
          if (result && typeof result.catch === 'function') {
            result.catch(() => {});
          }
        } catch {
          // Ignore wake lock release errors
        }
      }
    }

    function requestFullscreenSafe() {
      const root = document.documentElement;
      if (!root || document.fullscreenElement) {
        return;
      }
      const req = root.requestFullscreen || root.webkitRequestFullscreen;
      if (typeof req === 'function') {
        try {
          const result = req.call(root);
          if (result && typeof result.catch === 'function') {
            result.catch(() => {});
          }
        } catch {
          // Ignore fullscreen failure and continue
        }
      }
    }

    /* ---------- Geolocation ---------- */

    function handlePositionSuccess(position) {
      const coords = position.coords;
      const timestamp = position.timestamp || Date.now();
      const rawSpeedKmh = deriveSpeedKmh(coords, timestamp, state.lastFix);

      state.lastFix = {
        latitude: coords.latitude,
        longitude: coords.longitude,
        timestamp,
      };

      if (rawSpeedKmh !== null) {
        state.gpsStatus = 'active';
        state.lastGpsUpdateMs = Date.now();
        state.smoothedSpeedKmh = applyEma(
          state.smoothedSpeedKmh,
          rawSpeedKmh,
          EMA_ALPHA
        );
        if (!state.demoMode) {
          refreshDisplay();
        }
      }
    }

    function handlePositionError(error) {
      if (error && error.code === 1) {
        state.gpsStatus = 'denied';
        state.smoothedSpeedKmh = null;
        state.lastGpsUpdateMs = 0;
        if (!state.demoMode) {
          refreshDisplay();
        }
      } else if (state.gpsStatus !== 'active') {
        state.gpsStatus = 'waiting';
        if (!state.demoMode) {
          refreshDisplay();
        }
      }
    }

    function startGeolocation() {
      if (!('geolocation' in navigator)) {
        state.gpsStatus = 'unsupported';
        refreshDisplay();
        return;
      }

      if (state.watchId !== null) {
        navigator.geolocation.clearWatch(state.watchId);
      }

      state.watchId = navigator.geolocation.watchPosition(
        handlePositionSuccess,
        handlePositionError,
        {
          enableHighAccuracy: true,
          maximumAge: 0,
        }
      );
    }

    function checkGpsStaleness() {
      if (state.demoMode) {
        return;
      }
      if (
        state.gpsStatus === 'active' &&
        Date.now() - state.lastGpsUpdateMs >= GPS_STALE_MS
      ) {
        state.gpsStatus = 'waiting';
        state.smoothedSpeedKmh = null;
        state.lastFix = null;
        refreshDisplay();
      }
    }

    /* ---------- Event Listeners ---------- */

    startButton.addEventListener('click', startSession);

    if (startDemoButton) {
      startDemoButton.addEventListener('click', startDemoSession);
    }

    if (onboardingStartButton) {
      onboardingStartButton.addEventListener('click', startSession);
    }

    if (onboardingDemoButton) {
      onboardingDemoButton.addEventListener('click', startDemoSession);
    }

    if (onboardingSlider) {
      onboardingSlider.addEventListener('input', () => {
        updateOnboardingPreview(onboardingSlider.value);
      });
    }

    if (showOnboardingButton) {
      showOnboardingButton.addEventListener('click', () => {
        showOnboardingScreen({ allowBack: true, focusTarget: onboardingSlider });
      });
    }

    if (onboardingBackButton) {
      onboardingBackButton.addEventListener('click', () => {
        showStartScreen({ restoreFocus: true });
      });
    }

    document.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape') return;
      if (
        !state.started &&
        onboardingScreen &&
        !onboardingScreen.classList.contains('hidden') &&
        (state.onboardingDone ||
          (onboardingBackButton && !onboardingBackButton.classList.contains('hidden')))
      ) {
        event.preventDefault();
        showStartScreen({ restoreFocus: true });
        return;
      }
      if (state.started && !settingsPanel.classList.contains('hidden')) {
        event.preventDefault();
        hideSettingsPanel();
      }
    });

    colorScreen.addEventListener('click', () => {
      toggleSettingsPanel();
    });

    // Prevent taps on UI overlays from toggling the settings panel
    settingsPanel.addEventListener('click', (event) => {
      event.stopPropagation();
      resetSettingsAutoHideTimer();
    });

    ['pointerdown', 'input', 'change', 'keydown', 'focusin', 'scroll'].forEach(
      (eventName) => {
        settingsPanel.addEventListener(eventName, () => {
          resetSettingsAutoHideTimer();
        });
      }
    );

    demoBar.addEventListener('click', (event) => {
      event.stopPropagation();
    });

    if (demoExitButton) {
      demoExitButton.addEventListener('click', (event) => {
        event.stopPropagation();
        exitDemoMode();
      });
    }

    settingsClose.addEventListener('click', (event) => {
      event.stopPropagation();
      hideSettingsPanel();
    });

    roadModeButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextMode = btn.dataset.roadMode;
        if (
          nextMode !== ROAD_MODES.NORMAL &&
          nextMode !== ROAD_MODES.HIGHWAY
        ) {
          return;
        }
        settings.roadMode = nextMode;
        // Never chime just because the threshold moved
        state.chimeArmed = false;
        saveSettings(settings);
        syncRoadModeControls();
        syncThemeControls();
        updateOnboardingPreview(state.onboardingSpeed);
        refreshDisplay();
        resetSettingsAutoHideTimer();
      });
    });

    dimmerSlider.addEventListener('input', () => {
      settings.dimmer = clamp(Number(dimmerSlider.value), 0, MAX_DIMMER);
      applyDimmer();
      saveSettings(settings);
      resetSettingsAutoHideTimer();
    });

    showSpeedToggle.addEventListener('change', () => {
      settings.showSpeed = showSpeedToggle.checked;
      saveSettings(settings);
      refreshDisplay();
      resetSettingsAutoHideTimer();
    });

    if (showHorizonToggle) {
      showHorizonToggle.addEventListener('change', () => {
        settings.showHorizon = showHorizonToggle.checked;
        saveSettings(settings);
        refreshDisplay();
        resetSettingsAutoHideTimer();
      });
    }

    if (chimeToggle) {
      chimeToggle.addEventListener('change', () => {
        settings.chimeEnabled = chimeToggle.checked;
        if (settings.chimeEnabled) {
          chimePlayer.unlock();
        }
        saveSettings(settings);
        resetSettingsAutoHideTimer();
      });
    }

    synthModeButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        settings.synthMode = normalizeSynthMode(btn.dataset.synthMode);
        if (settings.synthMode !== SYNTH_MODES.OFF) {
          chimePlayer.unlock();
        }
        saveSettings(settings);
        syncSynthControls();
        refreshDisplay();
        resetSettingsAutoHideTimer();
      });
    });

    synthPresetButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        settings.synthPreset = normalizeSynthPreset(btn.dataset.synthPreset);
        saveSettings(settings);
        syncSynthControls();
        refreshDisplay();
        resetSettingsAutoHideTimer();
      });
    });

    if (synthReverseToggle) {
      synthReverseToggle.addEventListener('change', () => {
        settings.synthReverse = synthReverseToggle.checked;
        saveSettings(settings);
        syncSynthControls();
        refreshDisplay();
        resetSettingsAutoHideTimer();
      });
    }

    if (synthVolumeSlider) {
      synthVolumeSlider.addEventListener('input', () => {
        settings.synthVolume = clamp(Number(synthVolumeSlider.value), 0, 1);
        saveSettings(settings);
        syncSynthControls();
        refreshDisplay();
        resetSettingsAutoHideTimer();
      });
    }

    if (chimeTestButton) {
      chimeTestButton.addEventListener('click', () => {
        chimePlayer.play();
        resetSettingsAutoHideTimer();
      });
    }

    themeButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextTheme = btn.dataset.theme;
        if (
          nextTheme !== COLOR_THEMES.ASTRA &&
          nextTheme !== COLOR_THEMES.CLASSIC &&
          nextTheme !== COLOR_THEMES.CUSTOM
        ) {
          return;
        }
        settings.colorTheme = nextTheme;
        saveSettings(settings);
        syncThemeControls();
        updateOnboardingPreview(state.onboardingSpeed);
        refreshDisplay();
        resetSettingsAutoHideTimer();
      });
    });

    demoModeToggle.addEventListener('change', () => {
      if (!demoModeToggle.checked) {
        exitDemoMode();
        resetSettingsAutoHideTimer();
        return;
      }
      state.demoMode = true;
      demoBar.classList.remove('hidden');
      colorScreen.classList.add('is-demo-active');
      refreshDisplay();
      updateDemoBarClearance();
      resetSettingsAutoHideTimer();
    });

    demoSlider.addEventListener('input', () => {
      state.demoSpeed = clamp(Number(demoSlider.value), 0, DEMO_MAX_SPEED_KMH);
      demoSpeedLabel.textContent = `${Math.round(state.demoSpeed)} km/h`;
      if (state.demoMode) {
        refreshDisplay();
      }
    });

    addStopButton.addEventListener('click', () => {
      const sorted = normalizeColorStops(settings.colorStops);
      const last = sorted[sorted.length - 1];
      settings.colorStops = [
        ...sorted,
        {
          speed: last.speed + 10,
          hue: last.hue,
        },
      ];
      saveSettings(settings);
      renderColorStops();
      syncThemeControls();
      updateOnboardingPreview(state.onboardingSpeed);
      refreshDisplay();
      resetSettingsAutoHideTimer();
    });

    resetSettingsButton.addEventListener('click', () => {
      settings.roadMode = DEFAULT_SETTINGS.roadMode;
      settings.dimmer = DEFAULT_SETTINGS.dimmer;
      settings.showSpeed = DEFAULT_SETTINGS.showSpeed;
      settings.showHorizon = DEFAULT_SETTINGS.showHorizon;
      settings.chimeEnabled = DEFAULT_SETTINGS.chimeEnabled;
      settings.synthMode = DEFAULT_SETTINGS.synthMode;
      settings.synthReverse = DEFAULT_SETTINGS.synthReverse;
      settings.synthPreset = DEFAULT_SETTINGS.synthPreset;
      settings.synthVolume = DEFAULT_SETTINGS.synthVolume;
      settings.colorTheme = DEFAULT_SETTINGS.colorTheme;
      settings.colorStops = cloneDefaultStops();
      state.demoSpeed = 0;
      saveSettings(settings);

      if (state.demoOnly) {
        syncSettingsControls();
        updateOnboardingPreview(state.onboardingSpeed);
        exitDemoMode();
        return;
      }

      state.demoMode = false;
      syncSettingsControls();
      updateOnboardingPreview(state.onboardingSpeed);
      updateDemoBarClearance();
      checkGpsStaleness();
      refreshDisplay();
      resetSettingsAutoHideTimer();
    });

    window.addEventListener('resize', () => {
      updateDemoBarClearance();
      levelAnimator.refreshOverlap();
    });

    window.addEventListener('orientationchange', () => {
      updateDemoBarClearance();
      levelAnimator.refreshOverlap();
    });

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && state.started) {
        acquireWakeLock();
        refreshDisplay();
      } else if (document.visibilityState !== 'visible') {
        // Stay silent while the app is in the background
        synthEngine.teardown();
        state.synthOn = false;
      }
    });

    /* ---------- Service Worker Registration ---------- */

    if ('serviceWorker' in navigator) {
      window.addEventListener('load', () => {
        navigator.serviceWorker.register('./sw.js').catch(() => {});
      });
    }

    buildHorizonScales(settings.roadMode, { force: true });
    buildOnboardingGauge(settings.roadMode, { force: true });
    updateOnboardingPreview(ONBOARDING_INITIAL_SPEED);
    if (state.onboardingDone) {
      showStartScreen();
    } else {
      showOnboardingScreen({ allowBack: false });
    }

    syncSettingsControls();
    refreshDisplay();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initApp);
  } else {
    initApp();
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    SPEED_BAR_MAX_KMH,
    DEMO_MAX_SPEED_KMH,
    BASE_COLOR_PEAK_KMH,
    ROAD_MODES,
    DEFAULT_ROAD_MODE,
    ROAD_MODE_CONFIG,
    COLOR_THEMES,
    DEFAULT_COLOR_THEME,
    ASTRA_COLOR_STOPS,
    DEFAULT_COLOR_STOPS,
    normalizeRoadMode,
    getRoadModeConfig,
    getRoadModeColorStartKmh,
    getRoadModePeakKmh,
    getRoadModeMaxKmh,
    getRoadModeMajorTicks,
    getRoadModeScaleTicks,
    scaleStopsToRange,
    scaleStopsToPeak,
    convertCustomStopSpeed,
    getRoadModeColorStops,
    normalizeColorStops,
    hasCustomColorStops,
    normalizeColorTheme,
    computeHueForSpeed,
    computeRgbForSpeed,
    speedToColor,
    resolveSpeedColor,
    speedToLevelRatio,
    formatHsl,
    formatRgb,
    formatRgba,
    interpolateHsl,
    interpolateRgb,
    hslToRgb,
    rgbToHsl,
    haversineDistanceMeters,
    deriveSpeedKmh,
    applyEma,
  };
}
