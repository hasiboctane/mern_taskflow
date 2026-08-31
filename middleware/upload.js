// middleware/upload.js — multer configuration for file uploads (Phase 11).
//
// multipart/form-data requests carry FILE parts as binary streams — unlike
// JSON bodies, express.json() can't parse them. multer is the standard
// Express middleware that consumes those streams and hands you the file
// (on req.file) and the text fields (merged into req.body).
//
// Why SETUP is its own module: the storage/filter config is shared by every
// upload route, so one module owns it ("config in one place" again). Routes
// just `import { upload } from "../middleware/upload.js"`.

import multer from "multer";
import path from "node:path";

// --- storage: write files to disk in uploads/ ------------------------------
// diskStorage gives us control over WHERE files land and WHAT they're named.
// (The alternative — memoryStorage — keeps bytes in RAM; useful when you're
// streaming straight to a cloud bucket, but unnecessary when saving locally.)
const storage = multer.diskStorage({
  destination(req, file, cb) {
    // Uploads folder lives at project root (uploaded files are gitignored).
    cb(null, path.resolve("uploads"));
  },
  filename(req, file, cb) {
    // NEVER trust the client's filename (it can contain path separators /
    // be a disguised executable). Build our own safe name: milliseconds
    // (uniqueness) + a sanitized original extension.
    const ext = path.extname(file.originalname).toLowerCase().slice(0, 10);
    const safe = path.basename(file.originalname, ext)
      .replace(/[^a-z0-9_-]/gi, "_")
      .slice(0, 40);
    cb(null, `${Date.now()}-${safe}${ext}`);
  },
});

// --- file filter: whitelist safe, common types -----------------------------
// A filter prevents junk/executables landing on disk in the first place.
// IMPORTANT: the rejection error needs an explicit `status = 400` — a plain
// Error has none, and our centralized handler would otherwise map it to 500
// ("server broke") when it's really the CLIENT's mistake.
function fileFilter(req, file, cb) {
  const allowed = /^(image\/(jpeg|png|gif|webp)|application\/pdf|text\/plain)$/;
  if (allowed.test(file.mimetype)) return cb(null, true);
  const err = new Error("Only images (jpg/png/gif/webp), PDFs, and plain text files are allowed");
  err.status = 400; // read by errorStatus() in middleware/error-handler.js
  cb(err);
}

// --- the configured middleware (with saner limits for a learning project) ---
const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: 5 * 1024 * 1024, // 5 MB cap
  },
});

export { upload };