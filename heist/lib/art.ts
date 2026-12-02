/*
 * Still frame map.
 *
 * Every mission gets one picture, the way a mission list reads in a game: a
 * frame, a title, a reward. The images are event art in /public/art, self-hosted
 * for the same reason the fonts are - the venue network is not something a
 * participant's phone should have to win against.
 *
 * Frames are chosen by keyword first (a job about a getaway reads with the
 * garage), then by a stable rotation, so no two missions on the same board show
 * the same still.
 */

export const ART = {
  /** City wides, used as page grounds behind a scrim. */
  nightCity: "/art/skyline-night.jpg",
  sunsetCity: "/art/skyline-sunset.jpg",
  campus: "/art/campus.jpg",
  districts: "/art/districts-montage.jpg",

  /** Crew and safehouse. */
  safehouse: "/art/safehouse.jpg",
  crewPalms: "/art/crew-palms.jpg",
  crewTable: "/art/crew-table.jpg",
  crewNight: "/art/crew-night.jpg",
  retroCrew: "/art/retro-crew.jpg",
  assemble: "/art/assemble-crew.jpg",
  coverWalk: "/art/cover-walk.jpg",
  faces: { lucia: "/art/face-lucia.jpg", jason: "/art/face-jason.jpg" },

  /** Job frames. */
  garage: "/art/customs-garage.jpg",
  supercar: "/art/market-supercar.jpg",
  club: "/art/neon-club-front.jpg",
  bikeBar: "/art/bike-bar.jpg",
  billiard: "/art/billiard-negotiation.jpg",
  booth: "/art/booth-recording.jpg",
  radio: "/art/radio-mural.jpg",
  standoff: "/art/standoff.jpg",
  evidence: "/art/evidence-robbery.jpg",
  gym: "/art/hustle-gym.jpg",
  keys: "/art/the-keys.jpg",
  custody: "/art/in-custody.jpg",
  arrest: "/art/police-arrest.jpg",
  final: "/art/final-transmission.jpg",

  /** Marks and texture. */
  seal: "/art/leonida-seal.png",
  mark: "/art/vi-mark.png",
  grain: "/art/grain.png",
} as const;

/**
 * A frame for a mission. `title` decides it when the job says what it is about;
 * otherwise `index` rotates through a short, deliberately ordered set so a board
 * of five jobs never repeats a picture.
 */
const KEYWORDS: [RegExp, string][] = [
  [/push.?up|gym|strength|head.?on/i, ART.gym],
  [/memory|recall|grid|pattern/i, ART.campus],
  [/blindfold|draw|sketch/i, ART.billiard],
  [/charade|act|mime|guess/i, ART.club],
  [/relay|race|round the|prize/i, ART.supercar],
  [/getaway|drive|car|vehicle|garage|key/i, ART.garage],
  [/json|payload|parse|syntax|breach/i, ART.booth],
  [/signal|radio|transmi|dispatch|base64|encode|decode/i, ART.radio],
  [/ledger|cash|vault|money|bounty|score/i, ART.evidence],
  [/standoff|stand.?off|duel|xor|bitwise/i, ART.standoff],
  [/endgame|final|payday|last/i, ART.final],
];

const ROTATION = [
  ART.garage,
  ART.booth,
  ART.radio,
  ART.evidence,
  ART.standoff,
  ART.keys,
  ART.bikeBar,
  ART.billiard,
  ART.club,
  ART.gym,
];

export function missionFrame(title: string, index = 0): string {
  for (const [pattern, frame] of KEYWORDS) {
    if (pattern.test(title)) return frame;
  }
  return ROTATION[index % ROTATION.length];
}
