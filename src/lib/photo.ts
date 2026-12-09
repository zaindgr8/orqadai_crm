const HOST = "https://reelly-backend.s3.amazonaws.com/";

/** Catalogue photos can be huge PNGs (a brochure came to 52 MB), so brochures use resized JPEGs. */
export function photoUrl(src: string, width: 900 | 1600 = 1600) {
  return src.startsWith(HOST) ? `/api/photo?w=${width}&src=${encodeURIComponent(src.slice(HOST.length))}` : src;
}
export const photoSource = (path: string) => `${HOST}${path}`;
