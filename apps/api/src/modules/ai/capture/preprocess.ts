import { constants, inflateSync } from "node:zlib";
import sharp from "sharp";

export const MAX_IMAGE_EDGE = 2000;
export const JPEG_QUALITY = 85;
export const MAX_PDF_PAGES = 10;

export type PreparedImage = {
  data: Buffer;
  mimeType: "image/jpeg";
  width: number;
  height: number;
  originalBytes: number;
  bytes: number;
};

/** A file the pipeline cannot read. Not worth retrying: the input itself is the problem. */
export class CaptureInputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CaptureInputError";
  }
}

/**
 * Normalises a photo or screenshot before it is sent to a model: turned
 * upright from its EXIF orientation, metadata (location, device) dropped,
 * HEIC/PNG/WebP/GIF converted to JPEG on a white background, the long edge
 * at most 2000px, quality 85. Smaller, cheaper and the same for every input.
 */
export async function prepareImage(buffer: Buffer): Promise<PreparedImage> {
  try {
    // sharp writes no metadata unless asked to, so EXIF/GPS never leave the server.
    const { data, info } = await sharp(buffer, {
      failOn: "none",
      animated: false,
    })
      .rotate()
      .resize({
        width: MAX_IMAGE_EDGE,
        height: MAX_IMAGE_EDGE,
        fit: "inside",
        withoutEnlargement: true,
      })
      .flatten({ background: "#ffffff" })
      .jpeg({ quality: JPEG_QUALITY, mozjpeg: true })
      .toBuffer({ resolveWithObject: true });
    return {
      data,
      mimeType: "image/jpeg",
      width: info.width,
      height: info.height,
      originalBytes: buffer.length,
      bytes: data.length,
    };
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    if (/heif|heic|compression format/i.test(detail)) {
      throw new CaptureInputError(
        "This HEIC photo could not be converted. Upload a screenshot or a JPEG instead (on iPhone: Settings → Camera → Formats → Most Compatible).",
      );
    }
    throw new CaptureInputError("This image could not be read. Upload a PNG, JPEG or WebP screenshot or photo.");
  }
}

/** Unpacked object streams larger than this together are not a normal document. */
const MAX_UNPACKED_BYTES = 64 * 1024 * 1024;

/** The text of every object in the PDF, in file order, those packed in compressed object streams included; `whole` is false when some could not be read. */
function pdfObjects(buffer: Buffer): { objects: string[]; whole: boolean } {
  const text = buffer.toString("latin1");
  const objects: string[] = [];
  let whole = true;
  let room = MAX_UNPACKED_BYTES;
  let opened: number | null = null;
  for (const match of text.matchAll(/\d\s+obj\b|endobj|stream\r?\n/g)) {
    if (/^\d/.test(match[0])) {
      opened = match.index + match[0].length;
      continue;
    }
    if (opened === null) continue;
    const body = text.slice(opened, match.index);
    opened = null;
    if (!/\/Type\s*\/ObjStm(?![a-zA-Z])/.test(body)) {
      objects.push(body);
      continue;
    }
    const start = match.index + match[0].length;
    const end = text.indexOf("endstream", start);
    const first = Number(/\/First\s+(\d+)/.exec(body)?.[1]);
    if (match[0] === "endobj" || end < 0 || room <= 0 || !first) {
      whole = false;
      continue;
    }
    try {
      const unpacked = inflateSync(buffer.subarray(start, end), { finishFlush: constants.Z_SYNC_FLUSH, maxOutputLength: room }).toString("latin1");
      room -= unpacked.length;
      // It opens with "number offset" pairs, then the objects themselves.
      const offsets = (unpacked.slice(0, first).match(/\d+/g) ?? []).filter((_, i) => i % 2 === 1).map(Number);
      let read = 0;
      offsets.forEach((offset, i) => {
        // The offsets always go up; one that goes back would have the same bytes read over and over.
        if (offset < read) return;
        read = Math.max(offset, offsets[i + 1] ?? unpacked.length);
        objects.push(unpacked.slice(first + offset, first + read));
      });
    } catch (error) {
      whole = false;
      // Too big: do not unpack the next one either. Otherwise encrypted, damaged or packed another way: its objects stay unknown.
      if ((error as NodeJS.ErrnoException).code === "ERR_BUFFER_TOO_LARGE") room = 0;
    }
  }
  return { objects, whole };
}

/**
 * The page count from the PDF structure; null when it cannot be told. The root
 * of the page tree states it. A file saved again keeps its old objects, so the
 * last root counts; without one, the page objects themselves are counted when
 * all of them can be seen.
 */
export function countPdfPages(buffer: Buffer): number | null {
  if (!looksLikePdf(buffer)) return null;
  const { objects, whole } = pdfObjects(buffer);
  const roots = objects.filter((object) => /\/Type\s*\/Pages(?![a-zA-Z])/.test(object) && !/\/Parent(?![a-zA-Z])/.test(object));
  const stated = Number(/\/Count\s+(\d+)(?!\d|\s+\d+\s+R)/.exec(roots.at(-1) ?? "")?.[1] ?? 0);
  const pages = stated || (whole ? objects.filter((object) => /\/Type\s*\/Page(?![a-zA-Z])/.test(object)).length : 0);
  return pages > 0 ? pages : null;
}

export function looksLikePdf(buffer: Buffer): boolean {
  return buffer.subarray(0, 5).toString("latin1") === "%PDF-";
}
