
const express = require("express");
const multer = require("multer");
const { v2: cloudinary } = require("cloudinary");
const { requireAuth } = require("../middleware/auth");

const router = express.Router();

// Cloudinary configuration
cloudinary.config({
  secure: true,
});

// Store uploads in memory before sending to Cloudinary
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 3 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowed = [
      "image/jpeg",
      "image/png",
      "image/webp",
      "image/gif",
    ];

    if (!allowed.includes(file.mimetype)) {
      return cb(
        new Error("Only JPG, PNG, WEBP or GIF images are allowed")
      );
    }

    cb(null, true);
  },
});

// Upload image to Cloudinary
const uploadToCloudinary = (buffer) => {
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder: "rally",
        resource_type: "image",
      },
      (error, result) => {
        if (error) return reject(error);
        resolve(result);
      }
    );

    stream.end(buffer);
  });
};

// POST /api/uploads
router.post("/", requireAuth, (req, res) => {
  upload.single("image")(req, res, async (err) => {
    if (err) {
      const msg =
        err.code === "LIMIT_FILE_SIZE"
          ? "Image must be 3 MB or smaller"
          : err.message;

      return res.status(400).json({ error: msg });
    }

    if (!req.file) {
      return res.status(400).json({
        error: "Choose an image first",
      });
    }

    try {
      const result = await uploadToCloudinary(req.file.buffer);

      return res.status(201).json({
        url: result.secure_url,
      });
    } catch (error) {
      console.error("Cloudinary upload error:", error);

      return res.status(500).json({
        error: "Image upload failed. Please try again.",
      });
    }
  });
});

module.exports = router;
