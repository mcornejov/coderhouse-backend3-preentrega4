import mongoose from 'mongoose';
import { expect } from 'chai';

/** Vacía todas las colecciones de la base de pruebas (en memoria). */
export async function clearDatabase() {
  const colecciones = Object.values(mongoose.connection.collections);
  await Promise.all(colecciones.map((coleccion) => coleccion.deleteMany({})));
}

/** Identificador con formato válido que no corresponde a ningún documento. */
export const UNKNOWN_ID = '665f4d0a8f9a1b001234abcd';

export const validProduct = (cambios = {}) => ({
  name: 'Caja mediana',
  description: 'Caja de cartón de 40 x 30 x 30 cm',
  price: 1500,
  stock: 10,
  ...cambios,
});

export const validUser = (cambios = {}) => ({
  firstName: 'Camila',
  lastName: 'Torres',
  email: 'camila.torres@test.com',
  password: 'clave-segura-123',
  ...cambios,
});

export const validOrder = (customer, cambios = {}) => ({
  customer,
  items: [
    { name: 'Caja mediana', quantity: 2, price: 1500 },
    { name: 'Sobre acolchado', quantity: 1, price: 990 },
  ],
  deliveryAddress: 'Av. Providencia 1234, Santiago',
  ...cambios,
});

/**
 * Comprueba que una respuesta tenga el formato único de error de la API.
 * @param {import('supertest').Response} response
 * @param {number} statusCode
 * @param {string} code código del diccionario de errores
 */
export function expectError(response, statusCode, code) {
  expect(response.status).to.equal(statusCode);
  expect(response.body).to.have.all.keys('status', 'error', 'message');
  expect(response.body.status).to.equal('error');
  expect(response.body.error).to.equal(code);
  expect(response.body.message).to.be.a('string').that.is.not.empty;
}
