import multer from "multer";
import { mkdirSync } from "node:fs";
import { randomUUID } from "node:crypto";

const extensionByMimeType = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "image/gif": ".gif",
};

// One factory, two folders. The filename is a random UUID, never the
// client's filename, so uploads cannot overwrite each other or escape the folder.
function makeUploader(folder) {
  return multer({
    storage: multer.diskStorage({
      destination(req, file, cb) {
        mkdirSync(folder, { recursive: true });
        cb(null, folder);
      },
      filename(req, file, cb) {
        cb(null, `${randomUUID()}${extensionByMimeType[file.mimetype]}`);
      },
    }),
    fileFilter(req, file, cb) {
      if (extensionByMimeType[file.mimetype]) return cb(null, true);

      const error = new Error("Only JPEG, PNG, WebP, and GIF images are allowed.");
      error.status = 400;
      return cb(error);
    },
    limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  });
}

export const uploadAvatar = makeUploader("photos/profiles/avatars").single("avatar");
export const uploadCover = makeUploader("photos/profiles/covers").single("coverPhoto");
