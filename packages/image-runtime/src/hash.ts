/** SHA-256 of decoded preview RGBA pixels and dimensions, independent of filename. */
export async function imageHash(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
) {
  const bytes = new Uint8Array(8 + pixels.byteLength);
  const header = new DataView(bytes.buffer);
  header.setUint32(0, width);
  header.setUint32(4, height);
  bytes.set(pixels, 8);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (value) =>
    value.toString(16).padStart(2, "0"),
  ).join("");
}
