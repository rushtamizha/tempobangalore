/**
 * Space Grotesk advance widths in 1/1000 em, with the ss01 set the documents use, generated from the font files in
 * @expo-google-fonts/space-grotesk 0.4.1. react-pdf can't wrap a word that has no spaces (an email address or a
 * document number) without printing a hyphen, so the template measures such words before layout: columns get room
 * for them, and a word too wide for its box is set smaller. Kerning is left out, which overstates widths by about 1%.
 */
export type Weight = 400 | 500 | 600;

/** Printable ASCII, from the space (32) to the tilde (126). */
const ASCII: Record<Weight, number[]> = {
  400: [257,253,425,628,613,772,604,251,379,377,520,620,251,455,253,370,641,418,603,604,625,599,612,564,623,612,253,253,620,620,620,580,1026,630,661,642,663,563,540,660,656,244,594,610,546,865,664,669,601,669,631,613,588,666,619,875,638,610,577,335,370,335,620,620,280,663,644,598,644,592,442,642,613,245,247,538,245,860,613,618,644,644,377,527,460,612,539,801,593,612,521,432,240,432,620],
  500: [255,276,470,632,609,765,598,273,389,383,530,620,273,443,276,379,645,435,598,606,630,599,615,559,611,615,276,276,620,620,620,579,1020,632,663,643,665,559,537,661,656,254,602,618,544,874,667,673,603,673,632,609,588,669,619,887,641,617,577,347,379,347,620,620,288,661,641,592,641,584,439,640,615,256,258,551,256,857,615,615,641,641,387,525,458,614,544,792,593,614,519,449,249,449,620],
  600: [255,287,492,634,608,761,594,284,393,387,535,620,284,438,287,384,646,444,596,607,633,600,617,556,606,617,287,287,620,620,620,579,1017,633,663,643,665,556,535,661,656,259,606,622,543,878,668,674,603,674,632,608,588,671,618,892,642,621,576,352,384,352,620,620,292,661,639,589,639,581,437,639,615,261,263,558,261,855,615,613,639,639,391,525,457,615,546,788,592,615,519,458,253,458,620],
};
/** The other characters the documents print. A no-break space is as wide as a space. */
const OTHER: Record<string, [number, number, number]> = {
  "₹": [655, 638, 630], "·": [187, 203, 210], "→": [800, 800, 800], "−": [620, 620, 620], "×": [620, 620, 620], "–": [607, 595, 590], "—": [911, 899, 894], "’": [251, 273, 284], "‘": [251, 273, 284], "“": [425, 470, 492], "”": [425, 470, 492], "…": [679, 739, 769], "©": [704, 712, 716], "é": [592, 584, 581],
};
const TABULAR_DIGIT = 620;
const FALLBACK = 620;

/** Width in points of one line of Space Grotesk text. tabular: digits set with tnum, as amounts are. */
export function textWidth(text: string, size: number, weight: Weight = 400, tabular = false): number {
  const i = weight === 400 ? 0 : weight === 500 ? 1 : 2;
  let units = 0;
  for (const ch of text) {
    const code = ch === "\u00a0" ? 32 : ch.codePointAt(0)!;
    if (tabular && code >= 48 && code <= 57) units += TABULAR_DIGIT;
    else if (code >= 32 && code <= 126) units += ASCII[weight][code - 32] ?? FALLBACK;
    else units += OTHER[ch]?.[i] ?? FALLBACK;
  }
  return (units * size) / 1000;
}

/** Width of the widest word: the narrowest box the text can wrap into without a word running out of it. */
export const longestWord = (text: string, size: number, weight: Weight = 400) =>
  Math.max(0, ...text.split(/ +/).map((word) => textWidth(word, size, weight)));

/** The lines a greedy wrap at spaces makes. react-pdf's own wrap agrees for the short values this is used on. */
export function wrapLines(text: string, width: number, size: number, weight: Weight = 400): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(" ")) {
    const next = line ? `${line} ${word}` : word;
    if (line && textWidth(next, size, weight) > width) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}
