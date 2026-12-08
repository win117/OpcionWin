import app from './app';
import config from './config/config';
import { closeMongo } from './config/database.config';
import { colaGlobal } from './jobs/cola';
import { crearApagado } from './modulos/salud';
if(!Number.isSafeInteger(config.PORT)||config.PORT<1||config.PORT>65535) throw new Error('PORT inválido.');
const server=app.listen(config.PORT,config.HOST,()=>{
  console.log('API disponible en http://'+config.HOST+':'+config.PORT+config.API_URL);
  // Ranking y volatilidad del universo, en segundo plano. UNIVERSO_AUTOMATICO=false lo apaga (p. ej. en local mientras
  // Render usa la misma clave de Alpaca): el mapa y las fichas siguen funcionando a demanda.
  if(String(process.env.UNIVERSO_AUTOMATICO||'').trim().toLowerCase()==='false'){
    console.log('Universo automático desactivado (UNIVERSO_AUTOMATICO=false): se muestra el último ranking guardado.');
    app.locals.universo.recuperar().catch(()=>{});
  }
  else app.locals.universo.iniciar();
});
server.on('error',error=>{console.error('No se pudo iniciar el servidor:',error.code);process.exitCode=1;});
// Apagado ordenado con drenado de la cola (src/modulos/salud/apagado.js, openspec: salud-servicio).
const apagar=crearApagado({
  server, cola:colaGlobal, cerrarBase:closeMongo, avisar:m=>console.log(m),
  alApagar:[()=>app.locals.universo.detener(),()=>app.locals.cerrarConexiones()], // universo y seguimientos de órdenes abiertos
});
function shutdown(){ apagar().then(codigo=>{process.exitCode=codigo;}); }
process.on('SIGINT',shutdown);
process.on('SIGTERM',shutdown);
