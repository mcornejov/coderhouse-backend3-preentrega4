import { RESPONSE_STATUS } from '../constants/index.js';
import { AppError, ERRORS } from '../errors/index.js';

// Errores que el lector de JSON de Express atribuye al cliente, según su status HTTP
const CLIENT_ERRORS_BY_STATUS = new Map([
  [ERRORS.PAYLOAD_TOO_LARGE.statusCode, ERRORS.PAYLOAD_TOO_LARGE],
  [ERRORS.UNSUPPORTED_MEDIA_TYPE.statusCode, ERRORS.UNSUPPORTED_MEDIA_TYPE],
]);
const JSON_SYNTAX_ERROR_TYPE = 'entity.parse.failed';
// Los errores del driver de MongoDB y de la conexión se llaman Mongo… (MongoServerError,
// MongoNetworkError, MongooseServerSelectionError, …)
const DATABASE_ERROR_NAME = /^Mongo/;
const SERVER_ERROR_STATUS = 500;

/**
 * Busca en el diccionario el error que corresponde a una falla que no es un AppError.
 * @param {unknown} error
 * @returns {import('../errors/dictionary.js').ErrorDefinition}
 */
function definitionFor(error) {
  // Express lanza URIError cuando la ruta trae un %XX que no se puede decodificar
  if (error instanceof URIError) return ERRORS.BAD_REQUEST;
  if (error?.type === JSON_SYNTAX_ERROR_TYPE) return ERRORS.INVALID_JSON;

  // El lector de JSON marca con `expose` y un status 4xx los problemas de la petición:
  // cuerpo demasiado grande, codificación no soportada, cuerpo comprimido ilegible, etc.
  const status = error?.status;
  if (error?.expose === true && status >= 400 && status < SERVER_ERROR_STATUS) {
    return CLIENT_ERRORS_BY_STATUS.get(status) ?? ERRORS.BAD_REQUEST;
  }

  if (typeof error?.name === 'string' && DATABASE_ERROR_NAME.test(error.name)) {
    return ERRORS.DATABASE_ERROR;
  }
  return ERRORS.INTERNAL_SERVER_ERROR;
}

/**
 * Crea el middleware global de errores: el único lugar de la API que arma respuestas de error.
 *
 * - Un AppError responde con su código, status y mensaje.
 * - Un problema de la petición detectado por Express responde con su entrada del diccionario.
 * - Cualquier otra falla responde un 500 con mensaje genérico, sin detalles internos.
 * Todo error de servidor (5xx) queda registrado en la consola.
 *
 * @param {{ exposeDetails?: boolean }} [options]
 *   `exposeDetails`: agrega la propiedad `details` a la respuesta. Pensado solo para desarrollo.
 * @returns {import('express').ErrorRequestHandler}
 */
export function createErrorHandler({ exposeDetails = false } = {}) {
  // Express reconoce un middleware de errores por sus cuatro parámetros
  return function errorHandler(error, req, res, next) {
    // Si la respuesta ya comenzó a enviarse no se puede cambiar: se delega en Express
    if (res.headersSent) {
      next(error);
      return;
    }

    const esAppError = error instanceof AppError;
    // Un AppError ya trae el código y el status de su entrada del diccionario
    const { code, statusCode } = esAppError ? error : definitionFor(error);

    if (statusCode >= SERVER_ERROR_STATUS) {
      console.error(`[error] ${req.method} ${req.originalUrl}:`, error);
    }

    const body = {
      status: RESPONSE_STATUS.ERROR,
      error: code,
      // El mensaje de una falla inesperada puede traer datos internos: se responde el del diccionario
      message: esAppError ? error.message : ERRORS[code].message,
    };

    if (exposeDetails) {
      const details = esAppError ? (error.details ?? error.cause?.message) : error?.message;
      if (details !== undefined) body.details = details;
    }

    res.status(statusCode).json(body);
  };
}
