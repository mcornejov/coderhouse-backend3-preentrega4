// Punto de entrada de la configuración: el resto del proyecto importa desde aquí.
export { config, loadConfig, ConfigError } from './env.config.js';
export { connectDB, disconnectDB } from './db.config.js';
