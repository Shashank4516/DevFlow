/** The outlines every bot is made of, as svg paths in a 48 × 48 box. */
export const MID = 24;
export type Radius = (angle: number) => number;

/** Draws an outline from its radius at each angle (0 is up), as one smooth closed path. */
export const outline = (radius: Radius, x = MID, y = MID) => {
  const steps = 180;
  const points = Array.from({ length: steps }, (_, i) => {
    const a = (i / steps) * Math.PI * 2;
    return `${(x + radius(a) * Math.sin(a)).toFixed(2)} ${(y - radius(a) * Math.cos(a)).toFixed(2)}`;
  });
  return `M${points.join("L")}Z`;
};

/** A polygon with soft corners; a higher `sharpness` gives straighter sides. */
export const polygon = (sides: number, size: number, sharpness: number, turn = 0): Radius => a => {
  let sum = 0;
  for (let i = 0; i < sides; i += 1) {
    sum += Math.max(0, Math.cos(a - turn - ((i + 0.5) / sides) * Math.PI * 2)) ** sharpness;
  }
  return size / sum ** (1 / sharpness);
};
/** A square with round sides. */
export const squircle = (size: number, squareness: number): Radius => a =>
  size / (Math.abs(Math.sin(a)) ** squareness + Math.abs(Math.cos(a)) ** squareness) ** (1 / squareness);
export const petals = (count: number, size: number, depth: number, turn = 0): Radius => a =>
  size + depth * Math.cos(count * (a - turn));
