// A picture of the phone's screen and the place a task means in it. The phone sends pictures scaled
// down (at most 1080 wide), and a task that points at something points at it in the picture: on
// a Pixel Fold every such tap landed at half its place, on whatever was there.

export interface Size {
  width: number;
  height: number;
}

/** A JPEG's size from its frame header; undefined when it isn't one that can be read. */
export function jpegSize(b: Uint8Array): Size | undefined {
  if (b[0] !== 0xff || b[1] !== 0xd8) return undefined;
  let i = 2;
  while (i + 9 < b.length) {
    if (b[i] !== 0xff) return undefined;
    const m = b[i + 1]!;
    if (m === 0xff) {
      i++; // fill byte
      continue;
    }
    // Start of frame, except the three markers in that range that are something else (DHT, JPG, DAC).
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { height: (b[i + 5]! << 8) | b[i + 6]!, width: (b[i + 7]! << 8) | b[i + 8]! };
    i += 2 + ((b[i + 2]! << 8) | b[i + 3]!);
  }
  return undefined;
}

/** The screen's place for a place in the picture; throws, in words for the task, when there is none. */
export function placeOnScreen(p: { x: number; y: number }, pic: Size, screen: Size): { x: number; y: number } {
  if (p.x < 0 || p.y < 0 || p.x > pic.width || p.y > pic.height) throw new Error(`${p.x},${p.y} is outside the last picture (${pic.width}×${pic.height}): x and y are that picture's pixels.`);
  // The phone's size may be told upright while it lies on its side.
  const turned = pic.width > pic.height !== screen.width > screen.height;
  const upright = turned ? { width: screen.height, height: screen.width } : screen;
  const [sx, sy] = [upright.width / pic.width, upright.height / pic.height];
  if (Math.abs(sx / sy - 1) > 0.03) throw new Error("The screen changed its shape since the last picture (folded, or turned): phone_look with picture:true again, then tap.");
  return { x: Math.round(p.x * sx), y: Math.round(p.y * sy) };
}
