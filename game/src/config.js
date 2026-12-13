// Lantern Labyrinth tuning. Three difficulties; each cleared gate leads to a
// larger labyrinth with one more sentry, so a run keeps escalating.
export const DIFFICULTIES = [
  {
    id: 'stroll',
    label: 'Lantern Stroll',
    blurb: '13 × 9 · 1 sentry · gentle',
    cols: 13,
    rows: 9,
    shards: 3,
    sentries: 1,
    sentrySpeed: 1.55, // cells per second
    braid: 0.16,
    parSeconds: 75,
  },
  {
    id: 'quest',
    label: 'Shard Quest',
    blurb: '19 × 13 · 2 sentries · the real hunt',
    cols: 19,
    rows: 13,
    shards: 3,
    sentries: 2,
    sentrySpeed: 1.95,
    braid: 0.12,
    parSeconds: 130,
  },
  {
    id: 'abyss',
    label: 'Abyss Descent',
    blurb: '25 × 17 · 3 sentries · for the swift',
    cols: 25,
    rows: 17,
    shards: 4,
    sentries: 3,
    sentrySpeed: 2.35,
    braid: 0.09,
    parSeconds: 200,
  },
];

export const PLAYER_SPEED = 6.2; // cells per second, smooth between cells
export const LANTERN_RADIUS = 2.6; // cells of full reveal around the keeper
export const CAUGHT_TIME_PENALTY = 10; // seconds added when a sentry tags you
export const HINT_COST = 25; // score points per hint pulse
export const SHARD_POINTS = 150;
export const GATE_POINTS = 500;

export function levelSpec(difficulty, level) {
  // Level 1 is the chosen difficulty; later levels grow by two columns and
  // add a sentry every other gate, capped so cells stay readable.
  const grow = Math.min(level - 1, 4);
  return {
    cols: difficulty.cols + grow * 2,
    rows: difficulty.rows + grow,
    shards: difficulty.shards,
    sentries: difficulty.sentries + Math.floor((level - 1) / 2),
    sentrySpeed: difficulty.sentrySpeed + (level - 1) * 0.12,
    braid: difficulty.braid,
    parSeconds: difficulty.parSeconds + (level - 1) * 35,
  };
}
