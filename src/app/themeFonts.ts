import { Anybody, Chakra_Petch, Cinzel, Figtree, Fraunces, Spectral } from "next/font/google";

/*
 * The colour themes' fonts (see themes.css). None is preloaded: a browser only downloads a
 * font once a rule that uses it applies, so these cost nothing under the default theme and
 * a theme fetches just its own. Their CSS variables are set on <html>, where the theme
 * rules read them.
 */

/** The body face shared by every mana theme (Black uses it for titles too). */
const figtree = Figtree({ variable: "--font-figtree", subsets: ["latin"], preload: false });

/** White: inscriptional capitals. */
const cinzel = Cinzel({ variable: "--font-cinzel", subsets: ["latin"], preload: false });

/** Blue: a scholar's serif, italic for the wordmark. */
const spectral = Spectral({
  variable: "--font-spectral",
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  style: ["normal", "italic"],
  preload: false
});

/** Red: wide and heavy. */
const anybody = Anybody({
  variable: "--font-anybody",
  subsets: ["latin"],
  style: ["normal", "italic"],
  axes: ["wdth"],
  preload: false
});

/** Green: soft and slightly wonky. */
const fraunces = Fraunces({
  variable: "--font-fraunces",
  subsets: ["latin"],
  axes: ["SOFT", "WONK", "opsz"],
  preload: false
});

/** Artifact: engineered. */
const chakraPetch = Chakra_Petch({
  variable: "--font-chakra",
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  preload: false
});

/** The class names that define every theme font's CSS variable. */
export const themeFontVariables = [figtree, cinzel, spectral, anybody, fraunces, chakraPetch]
  .map((font) => font.variable)
  .join(" ");
