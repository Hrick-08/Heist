import localFont from "next/font/local";

/*
 * Self-hosted from the @fontsource packages, so builds and page loads never
 * depend on Google Fonts being reachable - the venue Wi-Fi is not a dependency.
 *
 * Anton is the mission-title face: heavy, condensed, all caps, the shape a
 * mission list is read in. Barlow Semi Condensed carries everything else, and
 * it is narrow enough to keep HUD numbers and case lists on one line on a phone.
 */
export const display = localFont({
  src: [
    {
      path: "../node_modules/@fontsource/anton/files/anton-latin-400-normal.woff2",
      weight: "400",
      style: "normal",
    },
  ],
  variable: "--font-pl-display",
  display: "swap",
});

export const body = localFont({
  src: [
    { path: "../node_modules/@fontsource/barlow-semi-condensed/files/barlow-semi-condensed-latin-400-normal.woff2", weight: "400", style: "normal" },
    { path: "../node_modules/@fontsource/barlow-semi-condensed/files/barlow-semi-condensed-latin-500-normal.woff2", weight: "500", style: "normal" },
    { path: "../node_modules/@fontsource/barlow-semi-condensed/files/barlow-semi-condensed-latin-600-normal.woff2", weight: "600", style: "normal" },
    { path: "../node_modules/@fontsource/barlow-semi-condensed/files/barlow-semi-condensed-latin-700-normal.woff2", weight: "700", style: "normal" },
  ],
  variable: "--font-pl-body",
  display: "swap",
});

export const fontVars = `${display.variable} ${body.variable}`;
