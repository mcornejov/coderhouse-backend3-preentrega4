import mongoose from 'mongoose';
import { config } from './env.config.js';

const SERVER_SELECTION_TIMEOUT_MS = 5000;

/**
 * Abre la conexión a MongoDB con la URI validada en la configuración.
 * @returns {Promise<void>}
 */
export async function connectDB() {
  await mongoose.connect(config.mongoUri, {
    serverSelectionTimeoutMS: SERVER_SELECTION_TIMEOUT_MS,
  });
}

/**
 * Cierra la conexión a MongoDB.
 * @returns {Promise<void>}
 */
export async function disconnectDB() {
  await mongoose.disconnect();
}
