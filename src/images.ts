import type { ImageMetadata } from "astro";
const files = import.meta.glob<{ default: ImageMetadata }>("./assets/img/*.{avif,webp}", { eager: true });

/** All prepared sizes of one picture, ready for <source> and <img>. */
export function picture(name: string) {
  const set = (ext: string) =>
    Object.entries(files)
      .map(([file, m]) => ({ hit: file.match(new RegExp(`/${name}-(\\d+)\\.${ext}$`)), m: m.default }))
      .filter((f) => f.hit)
      .sort((a, b) => a.m.width - b.m.width)
      .map((f) => f.m);
  const webp = set("webp");
  const avif = set("avif");
  if (!webp.length) throw new Error(`No image: ${name}`);
  const srcset = (l: ImageMetadata[]) => l.map((m) => `${m.src} ${m.width}w`).join(", ");
  const largest = webp[webp.length - 1];
  return {
    avif: srcset(avif),
    webp: srcset(webp),
    src: webp[Math.min(1, webp.length - 1)].src,
    width: largest.width,
    height: largest.height,
  };
}
