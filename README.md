# ShipNow API · Pre-entrega 3

**ShipNow** es una API REST para una plataforma de logística, desarrollada desde cero con Node.js,
Express y MongoDB para el curso Programación Backend III de Coderhouse.

Esta entrega incorpora el **manejo centralizado de errores**: errores personalizados del dominio, un
diccionario con el código, el status HTTP y el mensaje de cada uno, y un middleware global que es el
único punto de la API que responde errores. Para que esos errores representen casos reales, suma la
creación de pedidos, el cambio de estado y la asignación de repartidores.

Se construye sobre la [pre-entrega 2](https://github.com/mcornejov/coderhouse-backend3-preentrega2)
(módulo de mocks, pedidos y entregas) y la
[pre-entrega 1](https://github.com/mcornejov/coderhouse-backend3-preentrega1) (capas, configuración
de entorno y constantes).

## Contenido

- [Cómo correr el proyecto](#cómo-correr-el-proyecto)
- [Manejo de errores](#manejo-de-errores)
- [Cómo probar los casos inválidos](#cómo-probar-los-casos-inválidos)
- [Datos de prueba (mocks)](#datos-de-prueba-mocks)
- [Arquitectura por capas](#arquitectura-por-capas)
- [Constantes del dominio](#constantes-del-dominio)
- [Endpoints](#endpoints)
- [Tests](#tests)

## Cómo correr el proyecto

Requisitos: Node.js 20.19 o superior y una base MongoDB (local o Atlas). Si no tienes MongoDB
instalado, puedes levantar uno en un contenedor:
`docker run -d --name shipnow-mongo -p 27017:27017 docker.io/library/mongo:8`.

```bash
git clone https://github.com/mcornejov/coderhouse-backend3-preentrega3.git
cd coderhouse-backend3-preentrega3

pnpm install          # también funciona con: npm install
cp .env.example .env  # y ajusta los valores si hace falta
pnpm start            # o: npm start
```

El servidor queda en `http://localhost:8080` (o el puerto definido en `PORT`). `pnpm dev` lo reinicia
al guardar cambios y `pnpm test` ejecuta los tests.

### Variables de entorno

Las tres son obligatorias. [`.env.example`](.env.example) trae valores de uso local, sin credenciales.

| Variable | Descripción | Ejemplo |
|---|---|---|
| `PORT` | Puerto del servidor HTTP (entero entre 1 y 65535) | `8080` |
| `MONGODB_URI` | Cadena de conexión a MongoDB (`mongodb://` o `mongodb+srv://`) | `mongodb://127.0.0.1:27017/shipnow` |
| `NODE_ENV` | `development`, `test` o `production` | `development` |

[`src/config/env.config.js`](src/config/env.config.js) es el único archivo que lee `process.env`: carga
`.env`, valida las variables y exporta un objeto `config` congelado. Si falta una variable o tiene un
valor inválido, la aplicación informa qué corregir, no arranca y termina con código de salida 1.

## Manejo de errores

### Estructura de la respuesta

Todo error de la API, sea cual sea la ruta, responde un JSON con las mismas tres propiedades y el
status HTTP que corresponde:

```json
{ "status": "error", "error": "ORDER_NOT_FOUND", "message": "No se encontró el pedido solicitado" }
```

| Propiedad | Contenido |
|---|---|
| `status` | Siempre `"error"` (las respuestas correctas llevan `"success"`) |
| `error` | Código estable del diccionario, pensado para que el cliente decida qué hacer |
| `message` | Explicación legible. En un error inesperado es un texto genérico, sin datos internos |
| `details` | **Solo con `NODE_ENV=development`** y solo si hay algo que agregar: la lista de problemas de una validación o el mensaje técnico original. En `production` y `test` nunca se envía |

### Cómo está armada la capa

| Pieza | Archivo | Qué hace |
|---|---|---|
| Diccionario | [`src/errors/dictionary.js`](src/errors/dictionary.js) | Define cada error conocido: código, status HTTP y mensaje por defecto. Está congelado |
| Error personalizado | [`src/errors/app.error.js`](src/errors/app.error.js) | `AppError` se crea a partir de una entrada del diccionario; admite un mensaje más específico, la causa original y detalles |
| Middleware global | [`src/middlewares/error.middleware.js`](src/middlewares/error.middleware.js) | Convierte cualquier error en la respuesta de arriba. Es el único archivo que arma respuestas de error |
| Ruta inexistente | [`src/middlewares/notFound.middleware.js`](src/middlewares/notFound.middleware.js) | Lanza `ROUTE_NOT_FOUND` para que también pase por el middleware global |

El recorrido de un error, por capas:

```text
Service o Repository        →  throw new AppError(ERRORS.ORDER_NOT_FOUND)
Controller (sin try/catch)  →  Express 5 reenvía la promesa rechazada
Middleware global           →  404 { status, error, message }
```

Los **services** detectan los datos inválidos y las reglas de negocio que no se cumplen, sin conocer
`req`, `res` ni códigos HTTP. Los **repositories** traducen lo que solo la base puede detectar (un
email o una entrega repetidos por el índice único). Los **controllers** no necesitan `try/catch` ni
`next(error)`: en Express 5, la promesa rechazada de un handler `async` llega sola al middleware de
errores (equivale al `catch (error) { next(error) }`). El **middleware** clasifica lo que no es un
`AppError`: un problema de la petición detectado por Express es un 4xx; una falla de MongoDB,
`DATABASE_ERROR`; cualquier otra, `INTERNAL_SERVER_ERROR`. Todo 5xx queda registrado en la consola
del servidor con su traza, que nunca llega al cliente.

[`tests/architecture.test.js`](tests/architecture.test.js) lee el código y falla si una ruta, un
controller, un service o un repository responde por su cuenta, si un controller atrapa errores, si
un código de error se escribe como texto fuera del diccionario o si el diccionario tiene un error
que nadie usa.

### Diccionario de errores

| Código | Status | Cuándo ocurre |
|---|---|---|
| `VALIDATION_ERROR` | 400 | Falta un dato obligatorio o tiene un valor inválido |
| `INVALID_ID` | 400 | El identificador de la ruta no tiene formato de id |
| `INVALID_JSON` | 400 | El cuerpo no es un JSON válido |
| `BAD_REQUEST` | 400 | La petición no se puede leer (URL mal codificada, cuerpo ilegible) |
| `PAYLOAD_TOO_LARGE` | 413 | El cuerpo supera los 100 KB |
| `UNSUPPORTED_MEDIA_TYPE` | 415 | El cuerpo viene en una codificación no soportada |
| `ROUTE_NOT_FOUND` | 404 | La ruta no existe |
| `PRODUCT_NOT_FOUND` | 404 | El producto no existe o fue eliminado |
| `USER_NOT_FOUND` | 404 | El usuario no existe (también el cliente de un pedido o el repartidor de una entrega) |
| `USER_ALREADY_EXISTS` | 409 | Ya hay un usuario con ese email |
| `INVALID_USER_ROLE` | 400 | El rol enviado no existe, o el usuario no tiene el rol que la operación exige (cliente de un pedido: `user`; quien toma una entrega: `driver`) |
| `USER_HAS_RELATED_DATA` | 409 | Se quiere eliminar o cambiar de rol a un usuario con pedidos o entregas, cualquiera sea su estado |
| `ORDER_NOT_FOUND` | 404 | El pedido no existe |
| `ORDER_ITEMS_REQUIRED` | 400 | El pedido no trae items |
| `INVALID_ORDER_STATUS` | 400 | El estado indicado no existe (por ejemplo, `on_the_way`) |
| `INVALID_STATUS_TRANSITION` | 409 | El estado existe, pero el pedido no puede pasar a él desde su estado actual |
| `ORDER_ALREADY_DELIVERED` | 409 | Se quiere modificar un pedido ya entregado |
| `ORDER_ALREADY_CANCELLED` | 409 | Se quiere modificar un pedido cancelado |
| `DELIVERY_NOT_FOUND` | 404 | La entrega no existe |
| `INVALID_DELIVERY_STATUS` | 400 | El estado indicado para filtrar entregas no existe |
| `DELIVERY_ALREADY_ASSIGNED` | 409 | El pedido ya tiene un repartidor asignado |
| `DRIVER_NOT_AVAILABLE` | 409 | El repartidor está ocupado con otra entrega |
| `INVALID_MOCK_AMOUNT` | 400 | La cantidad de datos de prueba no es válida |
| `MOCK_GENERATION_ERROR` | 500 | La base de datos falló durante una carga de datos de prueba |
| `DATABASE_ERROR` | 500 | La base de datos falló en cualquier otra operación |
| `INTERNAL_SERVER_ERROR` | 500 | Falla inesperada |

## Cómo probar los casos inválidos

Los comandos suponen el servidor levantado con `pnpm start`, `NODE_ENV=development` y una **base de
datos vacía**; conviene ejecutarlos en orden. Agregar `-i` a `curl` muestra además el status HTTP.

**1. Ruta inexistente y JSON mal formado**

```bash
curl http://localhost:8080/api/noexiste
curl -X POST http://localhost:8080/api/users -H "Content-Type: application/json" -d '{"firstName": '
```

```json
{"status":"error","error":"ROUTE_NOT_FOUND","message":"La ruta solicitada no existe"}
{"status":"error","error":"INVALID_JSON","message":"El cuerpo de la petición no es un JSON válido","details":"Unexpected end of JSON input"}
```

**2. Módulo de mocks: cantidades inválidas** (todas responden `400 INVALID_MOCK_AMOUNT` y no insertan nada)

```bash
curl "http://localhost:8080/api/mocks/users?qty=-5"        # valor negativo
curl "http://localhost:8080/api/mocks/users?qty=abc"       # no es un número
curl -X POST "http://localhost:8080/api/mocks/seed"        # falta qty
curl -X POST "http://localhost:8080/api/mocks/seed?qty=500" # supera el máximo de 100
curl -X POST http://localhost:8080/api/mocks/generateData \
  -H "Content-Type: application/json" -d '{"users": 5, "orders": 2, "deliveries": 9}'
```

```json
{"status":"error","error":"INVALID_MOCK_AMOUNT","message":"qty debe ser un número entero entre 1 y 100"}
{"status":"error","error":"INVALID_MOCK_AMOUNT","message":"deliveries no puede superar a orders: cada entrega se crea para un pedido de la misma carga"}
```

Las cuatro primeras devuelven el primer mensaje y la última, el segundo. `GET /api/users` sigue vacío.

**3. Cargar usuarios y guardar dos identificadores**

```bash
curl -X POST "http://localhost:8080/api/mocks/seed?qty=10"   # 7 clientes y 3 repartidores
curl "http://localhost:8080/api/users?role=user"
curl "http://localhost:8080/api/users?role=driver"
```

Copia el `_id` de un cliente y el de un repartidor (reemplaza los valores de ejemplo):

```bash
CLIENTE=665f4d0a8f9a1b0012340001
REPARTIDOR=665f4d0a8f9a1b0012340002
```

**4. Pedidos con datos inválidos**

```bash
# Cliente inexistente → 404 USER_NOT_FOUND
curl -X POST http://localhost:8080/api/orders -H "Content-Type: application/json" \
  -d '{"customer":"665f4d0a8f9a1b001234abcd","items":[{"name":"Caja","quantity":1,"price":1000}],"deliveryAddress":"Av. Providencia 1234"}'

# Sin items → 400 ORDER_ITEMS_REQUIRED
curl -X POST http://localhost:8080/api/orders -H "Content-Type: application/json" \
  -d "{\"customer\":\"$CLIENTE\",\"items\":[],\"deliveryAddress\":\"Av. Providencia 1234\"}"

# Sin dirección y con cantidad 0 → 400 VALIDATION_ERROR (details lista cada problema)
curl -X POST http://localhost:8080/api/orders -H "Content-Type: application/json" \
  -d "{\"customer\":\"$CLIENTE\",\"items\":[{\"name\":\"Caja\",\"quantity\":0,\"price\":1000}]}"
```

**5. Estados y asignación de repartidor**

```bash
# Crea un pedido válido (201)
curl -X POST http://localhost:8080/api/orders -H "Content-Type: application/json" \
  -d "{\"customer\":\"$CLIENTE\",\"items\":[{\"name\":\"Caja\",\"quantity\":2,\"price\":1000}],\"deliveryAddress\":\"Av. Providencia 1234\"}"
```

Guarda el `_id` del pedido creado en `PEDIDO` y sigue:

```bash
PEDIDO=665f4d0a8f9a1b0012340003

estado() { curl -X PATCH "http://localhost:8080/api/orders/$PEDIDO/status" \
  -H "Content-Type: application/json" -d "{\"status\":\"$1\"}"; echo; }
asignar() { curl -X POST http://localhost:8080/api/deliveries \
  -H "Content-Type: application/json" -d "{\"order\":\"$PEDIDO\",\"driver\":\"$REPARTIDOR\"}"; echo; }

estado on_the_way   # 400 INVALID_ORDER_STATUS: el estado no existe
estado delivered    # 409 INVALID_STATUS_TRANSITION: un pedido created solo puede cancelarse
asignar             # 201: entrega assigned, pedido assigned, repartidor no disponible
asignar             # 409 DELIVERY_ALREADY_ASSIGNED
estado picked_up; estado in_transit; estado delivered   # 200 cada uno; el repartidor queda libre
estado cancelled    # 409 ORDER_ALREADY_DELIVERED
curl -X DELETE "http://localhost:8080/api/users/$CLIENTE"   # 409 USER_HAS_RELATED_DATA
curl http://localhost:8080/api/orders/abc                   # 400 INVALID_ID
```

Para ver `409 DRIVER_NOT_AVAILABLE`, crea dos pedidos más y asigna el mismo repartidor a ambos
(`PEDIDO=...; asignar` con cada uno): el segundo intento se rechaza mientras el primer pedido no se
entregue o se cancele.

**6. Falla de la base durante una carga**

Con el servidor en marcha, detén MongoDB (por ejemplo, `docker stop shipnow-mongo`) y repite una carga
y una consulta. Cada una tarda unos 5 segundos, el tiempo que el driver espera a la base:

```bash
curl -X POST "http://localhost:8080/api/mocks/seed?qty=3"
curl http://localhost:8080/api/users
```

```json
{"status":"error","error":"MOCK_GENERATION_ERROR","message":"No fue posible guardar los datos de prueba","details":"connect ECONNREFUSED 127.0.0.1:27017"}
{"status":"error","error":"DATABASE_ERROR","message":"No fue posible completar la operación en la base de datos","details":"connect ECONNREFUSED 127.0.0.1:27017"}
```

Ambas responden 500 y la traza completa queda en la consola del servidor. Con
`NODE_ENV=production` la respuesta no trae `details`.

## Datos de prueba (mocks)

El router `/api/mocks` es una herramienta de desarrollo para poblar la base y revisar la forma de los
datos. Con `NODE_ENV=production` no se monta y sus rutas responden `404 ROUTE_NOT_FOUND`.

| Método | Ruta | Qué hace | ¿Guarda en MongoDB? | Respuestas |
|---|---|---|---|---|
| `GET` | `/api/mocks/users?qty=N` | Devuelve N usuarios falsos (clientes y repartidores) | No | 200, 400 |
| `GET` | `/api/mocks/drivers?qty=N` | Devuelve N repartidores falsos | No | 200, 400 |
| `GET` | `/api/mocks/orders?qty=N` | Devuelve N pedidos falsos | No | 200, 400 |
| `GET` | `/api/mocks/deliveries?qty=N` | Devuelve N entregas falsas | No | 200, 400 |
| `POST` | `/api/mocks/seed?qty=N` | Inserta N usuarios falsos | **Sí** | 201, 400, 500 |
| `POST` | `/api/mocks/generateData` | Inserta usuarios, pedidos y entregas relacionados | **Sí** | 201, 400, 500 |

`qty` es un entero entre 1 y 100. En los `GET` es opcional (por defecto 50); en `POST /seed` es
obligatorio. `GET /api/mocks/mockingusers` y `GET /api/mocks/mockingorders` equivalen a `/users` y
`/orders`: son los nombres de ruta usados en el material del curso.

```bash
curl -X POST http://localhost:8080/api/mocks/generateData \
  -H "Content-Type: application/json" \
  -d '{"users": 10, "orders": 20, "deliveries": 5}'
```

Responde `201` con un resumen por colección: `[{ "insertados": 10, "coleccion": "users" }, ...]`.

Cerca del 30 % de los usuarios son repartidores (`role: driver`) y el resto clientes (`role: user`).
Cada pedido se asocia a un cliente y cada entrega a un pedido distinto de la misma carga; mientras
queden repartidores disponibles, la entrega se asigna a uno y el resto queda `pending`.

`MocksService` valida todo antes de insertar y responde `400 INVALID_MOCK_AMOUNT` si una cantidad
falta, no es un entero dentro del rango (negativa, texto, decimal, mayor que 100), si las tres son 0,
si `deliveries` supera a `orders` o si se piden pedidos sin que existan clientes. Una falla de la base
en cualquier paso de la carga se informa como `500 MOCK_GENERATION_ERROR`. La carga no usa
transacciones: ante una falla a mitad de camino pueden quedar guardados los pasos anteriores.

## Arquitectura por capas

```text
Petición HTTP → Router → Controller → Service → Repository → Model → MongoDB
```

| Capa | Carpeta | Responsabilidad |
|---|---|---|
| Router | `src/routes/` | Asocia cada path y verbo con un método del controller. No valida ni consulta |
| Controller | `src/controllers/` | Toma `params`, `query` y `body`, llama al service y responde. No conoce Mongoose |
| Service | `src/services/` | Valida los datos y aplica las reglas de negocio. No recibe `req` ni `res` |
| Repository | `src/repositories/` | Consulta y guarda. Es la única capa que usa los modelos y devuelve objetos planos |
| Model | `src/models/` | Define el esquema del documento. No contiene lógica |

Además: `src/config/` (entorno y conexión), `src/constants/` (valores del dominio), `src/mocks/`
(generadores de datos falsos), `src/errors/` (diccionario y `AppError`), `src/middlewares/`
(respuesta de errores) y `src/utils/`.

Cada capa recibe por constructor la capa de la que depende, lo que permite probar un service con
repositories simulados, sin base de datos. [`tests/architecture.test.js`](tests/architecture.test.js)
lee el código fuente y falla si un controller importa un repository o un modelo, si un service usa
`req`/`res`, si un router contiene lógica o si aparece `process.env` fuera de la configuración.

### Por qué separé esta lógica entre Service y Repository

El criterio: **el service responde "qué se puede hacer y con qué datos"; el repository responde "cómo
se busca y cómo se guarda"**.

| Decisión | Dónde quedó | Por qué |
|---|---|---|
| A qué estados puede pasar un pedido y qué ocurre con su entrega y su repartidor | Service (`OrdersService`) | Es el ciclo de vida del negocio, definido en `ORDER_TRANSITIONS` |
| Reservar un repartidor, o cambiar un estado solo si no cambió entretanto | Repository | Depende de una operación atómica de la base; así dos peticiones simultáneas no toman al mismo repartidor |
| Traducir un valor repetido en un índice único a `USER_ALREADY_EXISTS` o `DELIVERY_ALREADY_ASSIGNED` | Repository | El resto del proyecto no conoce códigos de MongoDB |

Las decisiones de productos, usuarios y mocks están en los README de las pre-entregas anteriores.

Asignar un repartidor o cambiar un estado toca varios documentos (pedido, entrega, repartidor) sin
transacciones: cada paso es atómico y, si uno falla, el service deshace los anteriores.

## Constantes del dominio

[`src/constants/index.js`](src/constants/index.js) define los valores fijos con `Object.freeze`;
`src/utils/constants.js` los reexporta.

| Constante | Valores |
|---|---|
| `USER_ROLES` | `admin`, `user`, `driver`, `store` |
| `ORDER_STATUS` | `created`, `assigned`, `picked_up`, `in_transit`, `delivered`, `cancelled` |
| `DELIVERY_STATUS` | `pending`, `assigned`, `in_transit`, `delivered`, `cancelled` |
| `ORDER_TRANSITIONS` | `created` → `cancelled`; `assigned` → `picked_up` o `cancelled`; `picked_up` → `in_transit`; `in_transit` → `delivered` |

También están `PRODUCT_STATUS`, `DELIVERY_PRIORITY` (`low`, `normal`, `high`), `ORDER_LIMITS` y
`MOCK_LIMITS`. Un pedido pasa de `created` a `assigned` solo al asignarle un repartidor
(`POST /api/deliveries`).

Un test recorre `src/` y falla si un rol, un estado o una prioridad se asigna o se compara con un
texto escrito a mano.

## Endpoints

| Método | Ruta | Descripción | Respuestas |
|---|---|---|---|
| `GET` | `/api/products` | Lista productos. Por defecto solo los disponibles; `?status=out_of_stock` o `?status=all` cambia el filtro | 200, 400 |
| `GET` | `/api/products/:pid` | Devuelve un producto | 200, 400, 404 |
| `POST` | `/api/products` | Crea un producto (`name`, `price`, `stock`, `description`) | 201, 400 |
| `PUT` | `/api/products/:pid` | Actualiza los campos enviados | 200, 400, 404 |
| `DELETE` | `/api/products/:pid` | Elimina un producto (borrado lógico) | 200, 400, 404 |
| `GET` | `/api/users` | Lista usuarios; `?role=driver` filtra por rol | 200, 400 |
| `GET` | `/api/users/:uid` | Devuelve un usuario | 200, 400, 404 |
| `POST` | `/api/users` | Registra un usuario (`firstName`, `lastName`, `email`, `password`, `role`) | 201, 400, 409 |
| `PUT` | `/api/users/:uid` | Actualiza `firstName`, `lastName` o `role` | 200, 400, 404, 409 |
| `DELETE` | `/api/users/:uid` | Elimina un usuario que no tenga pedidos ni entregas | 200, 400, 404, 409 |
| `GET` | `/api/orders` | Lista pedidos con el resumen de su cliente; `?status=created` filtra por estado | 200, 400 |
| `GET` | `/api/orders/:oid` | Devuelve un pedido | 200, 400, 404 |
| `POST` | `/api/orders` | Crea un pedido (`customer`, `items[{ name, quantity, price }]`, `deliveryAddress`, `priority` opcional). El total se calcula, redondeado a dos decimales, y el estado inicial es `created` | 201, 400, 404 |
| `PATCH` | `/api/orders/:oid/status` | Cambia el estado (`{ "status" }`). Actualiza la entrega del pedido y, si termina, libera al repartidor | 200, 400, 404, 409 |
| `GET` | `/api/deliveries` | Lista entregas con el resumen de su pedido y repartidor; `?status=pending` filtra | 200, 400 |
| `GET` | `/api/deliveries/:did` | Devuelve una entrega | 200, 400, 404 |
| `POST` | `/api/deliveries` | Asigna un repartidor disponible a un pedido `created` (`{ "order", "driver" }`) | 201, 400, 404, 409 |

Las rutas de `/api/mocks` están en [Datos de prueba](#datos-de-prueba-mocks). Las respuestas correctas
tienen la forma `{ "status": "success", "payload": ... }` (la bienvenida de `GET /` lleva `message`). Todos los listados devuelven como máximo
100 elementos, del más nuevo al más antiguo, sin paginación. No hay autenticación: todos los
endpoints son de acceso libre.

## Tests

```bash
pnpm test                            # o: npm test
pnpm exec mocha tests/errors.test.js # un solo archivo (con npm: npx mocha ...)
```

No hace falta tener MongoDB instalado ni un archivo `.env`: la suite levanta una base en memoria con
`mongodb-memory-server` (la primera ejecución descarga el binario de MongoDB) y define sus propias
variables de entorno, así que nunca toca la base de desarrollo.

Del manejo de errores: [`tests/errors.test.js`](tests/errors.test.js) prueba el diccionario,
`AppError` y el middleware sin levantar la aplicación; [`tests/orders.api.test.js`](tests/orders.api.test.js),
los errores de pedidos, entregas y usuarios contra la base, con asignaciones simultáneas;
`tests/mocks.api.test.js`, las cantidades inválidas y la falla de la carga por HTTP;
`tests/mocks.service.test.js`, lo mismo con repositories simulados; y `tests/app.test.js`, la ruta
inexistente y los cuerpos ilegibles. El resto de los archivos cubre configuración, productos,
usuarios, generadores de mocks y las reglas de dependencia entre capas.
