const multer = require('multer');

const allowedMimeTypes = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_FILE_SIZE = 5 * 1024 * 1024;
const MAX_FILES = 5;

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_FILE_SIZE, files: MAX_FILES },
  fileFilter: (req, file, callback) => {
    if (!allowedMimeTypes.has(file.mimetype)) {
      return callback(new Error('Only JPG, JPEG, PNG, and WEBP images are allowed.'));
    }
    callback(null, true);
  },
});

const handleUploadError = (error, req, res, next) => {
  if (!error) return next();
  if (error.code === 'LIMIT_FILE_SIZE') {
    return res.status(400).json({ message: 'Each image must be 5 MB or smaller.' });
  }
  if (error.code === 'LIMIT_FILE_COUNT') {
    return res.status(400).json({ message: `You can upload up to ${MAX_FILES} images.` });
  }
  return res.status(400).json({ message: error.message || 'Invalid image upload.' });
};

module.exports = { uploadImages: upload.array('images', MAX_FILES), handleUploadError, MAX_FILES };
