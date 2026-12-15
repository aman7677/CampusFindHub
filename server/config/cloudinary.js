const { v2: cloudinary } = require('cloudinary');

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
  secure: true,
});

const assertCloudinaryConfigured = () => {
  const missing = ['CLOUDINARY_CLOUD_NAME', 'CLOUDINARY_API_KEY', 'CLOUDINARY_API_SECRET']
    .filter((name) => !process.env[name]);

  if (missing.length) {
    throw new Error(`Cloudinary is not configured. Missing: ${missing.join(', ')}`);
  }
};

const uploadBuffer = (buffer, options = {}) => new Promise((resolve, reject) => {
  const stream = cloudinary.uploader.upload_stream(
    { folder: 'campusfindhub/items', resource_type: 'image', ...options },
    (error, result) => (error ? reject(error) : resolve(result))
  );
  stream.end(buffer);
});

const deleteImage = async (publicId) => {
  if (!publicId) return;
  assertCloudinaryConfigured();
  await cloudinary.uploader.destroy(publicId, { resource_type: 'image', invalidate: true });
};

module.exports = { cloudinary, assertCloudinaryConfigured, uploadBuffer, deleteImage };
