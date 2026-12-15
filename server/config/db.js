// config/db.js
// Handles MongoDB connection using Mongoose

const mongoose = require('mongoose');

const connectDB = async () => {
  const mongoUri = process.env.MONGO_URI;

  if (!mongoUri) {
    console.error('❌ MongoDB Connection Error: MONGO_URI is not set in server/.env');
    return false;
  }

  try {
    const conn = await mongoose.connect(mongoUri, {
      serverSelectionTimeoutMS: 5000,
    });
    console.log(`✅ MongoDB Connected: ${conn.connection.host}`);
    console.log(`📦 Database: ${conn.connection.name}`);
    return true;
  } catch (error) {
    console.error(`❌ MongoDB Connection Error: ${error.message}`);
    if (error.code === 'ENOTFOUND' || error.message.includes('querySrv')) {
      console.error(
        '   Check MONGO_URI in server/.env: the MongoDB Atlas hostname cannot be resolved.'
      );
    }

    // Do not terminate the API process. This keeps the frontend available and
    // lets nodemon recover after the env/configuration is corrected.
    return false;
  }
};

module.exports = connectDB;
