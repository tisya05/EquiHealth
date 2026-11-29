import { Dimensions } from 'react-native';

const { width, height } = Dimensions.get('window');
const BASE_WIDTH = 390;
const BASE_HEIGHT = 844;

export const scale = (size) => Math.round(size * Math.min(width / BASE_WIDTH, height / BASE_HEIGHT));

export const scaledFont = (base, textScale = 1) => Math.round(scale(base) * textScale);

// Text colors meet WCAG AA (4.5:1) on white. `green` and `blue` are for fills and icons;
// use `greenText` / `blueText` when the accent color is used for text.
export const colors = {
  background: '#FFFFFF',
  surface: '#F4F7F9',
  border: '#E1E7EC',
  borderStrong: '#C9D3DB',

  text: '#14212B',
  textMuted: '#55636F',
  placeholder: '#8A96A1',

  blue: '#1E6BC6',
  blueText: '#1A5EAE',
  blueSoft: '#EAF2FB',

  green: '#2E9A5B',
  greenText: '#1E7A45',
  greenSoft: '#E8F6EE',

  warning: '#9A5B00',
  warningSoft: '#FFF5E2',

  onAccent: '#FFFFFF'
};

// Atkinson Hyperlegible Next: designed by the Braille Institute for low-vision readability.
// Devanagari (Hindi) glyphs fall back to the system font automatically.
export const fonts = {
  regular: 'AtkinsonHyperlegibleNext_400Regular',
  medium: 'AtkinsonHyperlegibleNext_500Medium',
  semibold: 'AtkinsonHyperlegibleNext_600SemiBold',
  bold: 'AtkinsonHyperlegibleNext_700Bold'
};

export const radius = {
  sm: scale(10),
  md: scale(14),
  lg: scale(18),
  pill: 999
};

export const spacing = {
  xs: scale(4),
  sm: scale(8),
  md: scale(12),
  lg: scale(16),
  xl: scale(24)
};

// Base type ramp (unscaled). Sized for older readers: body text is 17pt with
// ~1.45 line height, and nothing the user must read is smaller than 15pt.
const typeRamp = {
  title: { font: 'bold', size: 28, line: 36, color: 'text' },
  heading: { font: 'semibold', size: 20, line: 27, color: 'text' },
  body: { font: 'regular', size: 17, line: 25, color: 'text' },
  bodyStrong: { font: 'semibold', size: 17, line: 25, color: 'text' },
  muted: { font: 'regular', size: 16, line: 23, color: 'textMuted' },
  label: { font: 'medium', size: 15, line: 21, color: 'textMuted' }
};

// Build the type styles for a given user text scale (Settings -> Text size).
// Screens should get these via `useType()` from components/ui so the
// setting applies everywhere; `type` below is the unscaled default.
export const makeType = (textScale = 1) =>
  Object.fromEntries(
    Object.entries(typeRamp).map(([k, v]) => [
      k,
      {
        fontFamily: fonts[v.font],
        fontSize: scaledFont(v.size, textScale),
        lineHeight: scaledFont(v.line, textScale),
        color: colors[v.color]
      }
    ])
  );

export const type = makeType(1);
