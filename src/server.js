// Punto de entrada: carga la configuración, conecta la base de datos y abre el puerto.

async function start() {
  let config;
  let connectDB;
  let app;

  // La configuración se valida al importarla. Se importa aquí, y no al inicio del archivo,
  // para poder mostrar solo el mensaje cuando falta una variable, sin la traza de Node.
  try {
    ({ config, connectDB } = await import('./config/index.js'));
    ({ default: app } = await import('./app.js'));
  } catch (error) {
    if (error?.name !== 'ConfigError') throw error;
    console.error(error.message);
    process.exit(1);
  }

  try {
    await connectDB();
    console.log('Conexión a MongoDB establecida');
  } catch (error) {
    console.error(`No fue posible conectar a MongoDB: ${error.message}`);
    console.error('Revisa que MONGODB_URI apunte a una base de datos accesible.');
    process.exit(1);
  }

  // Express 5 llama a este callback también cuando listen falla (por ejemplo, puerto ocupado)
  app.listen(config.port, (error) => {
    if (error) {
      console.error(`No fue posible escuchar en el puerto ${config.port}: ${error.message}`);
      process.exit(1);
    }
    console.log(`ShipNow API escuchando en http://localhost:${config.port} (${config.nodeEnv})`);
  });
}

start();
