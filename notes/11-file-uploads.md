# 11 — File Uploads (multer)

Files travel in **multipart/form-data** bodies — a format `express.json()`
can't parse. Phase 11 adds `multer` (the standard Express multipart
middleware), wires it into a task-attachments endpoint, and documents the
storage strategy. One per-phase file; sections appended per task.

## 1. `multer` setup + attachments on tasks

**Dependency choice (per .clinerules):** `multer` — the de-facto Express
multipart middleware — over **`busboy`**, the raw stream parser multer is
built on (far more work for the same result).

**The middleware** (`middleware/upload.js`):

```js
const storage = multer.diskStorage({
  destination(req, file, cb) { cb(null, path.resolve("uploads")); },
  filename(req, file, cb) {
    // NEVER trust the client's filename — build a safe one:
    const ext = path.extname(file.originalname).toLowerCase().slice(0, 10);
    const safe = path.basename(file.originalname, ext)
      .replace(/[^a-z0-9_-]/gi, "_").slice(0, 40);
    cb(null, `${Date.now()}-${safe}${ext}`);
  },
});

function fileFilter(req, file, cb) {
  const allowed = /^(image\/(jpeg|png|gif|webp)|application\/pdf|text\/plain)$/;
  if (allowed.test(file.mimetype)) return cb(null, true);
  const err = new Error("Only images ... are allowed");
  err.status = 400; // <- CRITICAL: without this, the centralized handler
  cb(err);          //    maps the plain Error to 500 instead of 400
}

const upload = multer({ storage, fileFilter, limits: { fileSize: 5 * 1024 * 1024 } });
```

**The route** (protect → validate id → upload → controller):

```js
router.post("/:id/attachments",
  validateTaskId, handleValidationErrors,
  upload.single("attachment"),   // "attachment" = the form field name
  addTaskAttachment
);
```

**The handler** stores only METADATA on the task (never the bytes — those
live on disk, referenced by `filename`):

```js
task.attachments.push({
  filename: req.file.filename,       // server-generated name on disk
  originalName: req.file.originalname, // for display
  mimetype: req.file.mimetype,
  size: req.file.size,
  uploadedBy: req.user._id,
});
await task.save();
```

**Storage strategy (the "mention only" box):** we use **local disk** —
simple, zero extra setup, right for learning. Production alternatives:
**cloud object storage** (S3, GCS, Atlas-compatible GridFS) — files never
touch the API server's disk (which is ephemeral on hosts like Render),
and uploads stream directly from the browser to the bucket. Swap
`diskStorage` for `memoryStorage` + an S3 SDK call when that day comes.

**Also:** `uploads/` added to `.gitignore` (user content never commits),
and the error handler now recognizes `MulterError` (e.g. over-limit
uploads) as a 400.

### Gotchas (all three hit us live)

1. **A filter rejection without `status` = 500, not 400.** multer's
   fileFilter errors are plain Errors; our centralized handler maps
   unknown errors to 500 ("server broke") when it's the client's fault.
   Always set `err.status = 400` in the filter (or handle
   `err.name === "MulterError"` in the error handler — we did both).
2. **Never trust client filenames.** `../../etc/passwd` or `evil.exe` as
   a "filename" would escape the uploads folder or land malware. The
   storage config generates its own safe name instead.
3. **Untyped Blobs arrive with `mimetype: ""`** — the filter rejects them
   (400) BEFORE the controller's membership check runs. Test accordingly:
   a "stranger can't upload" test needs an ALLOWED type, or you're
   testing the filter, not the authz.
