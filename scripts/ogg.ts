/** Cada página de un Ogg lleva su suma de control. */
const TABLE = Uint32Array.from({ length: 256 }, (_, i) => {
  let r = i << 24;
  for (let k = 0; k < 8; k++) r = r & 0x80000000 ? (r << 1) ^ 0x04c11db7 : r << 1;
  return r >>> 0;
});
export const sum = (b: Buffer): number => {
  let c = 0;
  for (const v of b) c = ((c << 8) ^ TABLE[(c >>> 24) ^ v]!) >>> 0;
  return c;
};
