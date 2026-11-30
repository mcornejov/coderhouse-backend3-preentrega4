import express from 'express';
import { config } from './config/index.js';
import { buildApiRouter } from './routes/index.js';
import { notFoundHandler } from './middlewares/notFound.middleware.js';
import { createErrorHandler } from './middlewares/error.middleware.js';
import { ENVIRONMENTS, JSON_BODY_LIMIT, RESPONSE_STATUS } from './constants/index.js';

// La aplicación se arma aquí y se exporta sin escuchar en ningún puerto:
// el arranque está en server.js y las pruebas pueden importarla directamente.
const app = express();

app.disable('x-powered-by');
app.use(express.json({ limit: JSON_BODY_LIMIT }));

app.get('/', (req, res) => {
  res.json({ status: RESPONSE_STATUS.SUCCESS, message: 'Bienvenido a ShipNow API' });
});

// Los datos de prueba son una herramienta de desarrollo: en producción sus rutas no se montan
app.use('/api', buildApiRouter({ mocksEnabled: config.nodeEnv !== ENVIRONMENTS.PRODUCTION }));

app.use(notFoundHandler);
// El detalle técnico de un error solo se agrega a la respuesta en desarrollo
app.use(createErrorHandler({ exposeDetails: config.nodeEnv === ENVIRONMENTS.DEVELOPMENT }));

export default app;
