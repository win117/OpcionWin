# Guía de instalación de WinOpciones (AppRESTOpciones), paso a paso

Esta guía es para alguien que **nunca ha instalado un proyecto de programación**. Si sigues los pasos en orden, al final tendrás la aplicación funcionando en tu computadora, con tus propias cuentas y tus propias claves.

- ⏱️ **Tiempo:** de 60 a 90 minutos la primera vez.
- 💸 **Costo:** $0. Todas las cuentas que vas a crear son gratuitas.
- 💻 **Sistema:** la guía usa **Windows 10/11**. Al final hay notas para Mac y Linux.
- ⚠️ **Dinero simulado:** la aplicación solo opera en cuentas *paper* (de práctica). Operar con dinero real está bloqueado en el código. Es una herramienta educativa, no asesoría financiera.

![Lo que vas a hacer, en 5 bloques](img/diag-mapa.png)

## Índice

- [Antes de empezar](#antes-de-empezar)
- [Parte A: Instalar los programas (pasos 1 a 9)](#parte-a-instalar-los-programas)
- [Parte B: Crear tu cuenta de Alpaca (pasos 10 a 16)](#parte-b-crear-tu-cuenta-de-alpaca-paper)
- [Parte C: Crear tu base de datos (pasos 17 a 35)](#parte-c-crear-tu-base-de-datos)
- [Parte D: Descargar el proyecto (pasos 36 a 40)](#parte-d-descargar-el-proyecto)
- [Parte E: Poner tus claves (pasos 41 a 47)](#parte-e-poner-tus-claves)
- [Parte F: Encender y usar la aplicación (pasos 48 a 56)](#parte-f-encender-y-usar-la-aplicación)
- [El día a día: apagar, volver a encender y actualizar](#el-día-a-día)
- [Problemas frecuentes](#problemas-frecuentes)
- [Extras opcionales](#extras-opcionales)

---

## Antes de empezar

### ¿Qué piezas tiene la aplicación?

![Cómo se conectan las piezas](img/diag-arquitectura.png)

- **El servidor** corre en tu computadora. Es el programa que vas a descargar de GitHub.
- **La base de datos** guarda tu información (análisis, perfiles, órdenes). Puedes usar **MongoDB Atlas**, **Supabase** o las dos. Basta con **una**.
- **Alpaca** da los precios, las opciones y la cuenta de práctica donde se envían las órdenes.
- **SEC y el Tesoro de EE. UU.** dan datos públicos. No necesitan cuenta; solo pides tu correo como identificación.

### Lista de lo que vas a necesitar

| Qué | Para qué | ¿Obligatorio? | Dónde |
|---|---|---|---|
| Git | Descargar el proyecto | Sí (o usar el ZIP) | https://git-scm.com/downloads/win |
| Node.js 22 o mayor | Correr el servidor | **Sí** | https://nodejs.org/es/download |
| Cuenta de Alpaca (paper) | Precios y órdenes simuladas | **Sí** | https://app.alpaca.markets/signup |
| MongoDB Atlas **o** Supabase | Guardar tus datos | **Sí, al menos una** | https://www.mongodb.com/cloud/atlas/register · https://supabase.com/dashboard/sign-up |
| Visual Studio Code | Editar archivos con comodidad | No (sirve el Bloc de notas) | https://code.visualstudio.com/ |
| Cuenta de Webull (sandbox) | Segundo broker de práctica | No | https://developer.webull.com |

### Un consejo antes de arrancar

Abre un archivo nuevo en el **Bloc de notas** y llámalo `mis-claves.txt`. Ahí vas a pegar, por un momento, cada clave que consigas. **No lo compartas con nadie y no lo subas a internet.** Al final las vas a copiar al archivo `.env` del proyecto.

---

## Parte A: Instalar los programas

### Paso 1. Abre PowerShell por primera vez

PowerShell es la "terminal" de Windows: una ventana donde escribes comandos.

1. Pulsa la tecla **Windows** de tu teclado.
2. Escribe `PowerShell`.
3. Haz clic en **Windows PowerShell**.

Se abre una ventana azul o negra con un texto como `PS C:\Users\tu-nombre>`. Ahí vas a escribir los comandos de esta guía. Para ejecutar un comando, **escríbelo (o pégalo con clic derecho) y pulsa Enter**.

> 💡 Puedes cerrar esta ventana por ahora. Después de instalar cada programa hay que **cerrar y volver a abrir** PowerShell para que lo reconozca.

### Paso 2. Descarga Git

1. Entra a https://git-scm.com/downloads/win
2. Haz clic en **"Click here to download"** (descarga la versión de 64 bits para Windows).

### Paso 3. Instala Git

1. Abre el archivo que se descargó (`Git-…-64-bit.exe`).
2. Si Windows pregunta "¿Quieres permitir que esta aplicación haga cambios?", elige **Sí**.
3. Pulsa **Next** en todas las pantallas sin cambiar nada y al final **Install**.
4. Cuando termine, pulsa **Finish**.

### Paso 4. Descarga Node.js

1. Entra a https://nodejs.org/es/download
2. Elige la versión **LTS** (la recomendada; debe ser **22 o mayor**).
3. Descarga el **instalador de Windows (.msi)** de 64 bits.

### Paso 5. Instala Node.js

1. Abre el archivo `node-v…-x64.msi`.
2. Pulsa **Next**, acepta la licencia y sigue con **Next**.
3. En la pantalla **"Tools for Native Modules"** puedes dejar la casilla **sin marcar**: este proyecto no la necesita.
4. Pulsa **Install** y luego **Finish**.

### Paso 6. (Opcional) Instala Visual Studio Code

Es un editor de texto pensado para código. Hace más fácil editar el archivo de claves.

1. Entra a https://code.visualstudio.com/ y pulsa **Download for Windows**.
2. Instálalo con las opciones por defecto. Marca la casilla **"Agregar a PATH"** si aparece.

### Paso 7. Comprueba que todo quedó instalado

Abre una ventana **nueva** de PowerShell (Paso 1) y escribe estos tres comandos, uno por uno:

```powershell
git --version
node -v
npm -v
```

Debes ver tres números de versión, como en la imagen. Lo importante es que `node -v` diga **v22** o un número mayor.

![Versiones de Git, Node y npm](img/term-versiones.png)

### Paso 8. Si `npm` dice "la ejecución de scripts está deshabilitada"

Windows bloquea algunos scripts por seguridad. Si al escribir `npm -v` ves un error en rojo que dice **"No se puede cargar el archivo … npm.ps1"**, escribe:

```powershell
Set-ExecutionPolicy -Scope CurrentUser RemoteSigned
```

Responde **S** (Sí) y pulsa Enter. Vuelve a escribir `npm -v`: ahora debe mostrar el número.

![Arreglar la política de ejecución](img/term-politica.png)

> Si no te apareció el error, salta este paso.

### Paso 9. Elige una carpeta para tus proyectos

Te recomendamos usar tu carpeta **Documentos**. **Evita** carpetas sincronizadas con OneDrive o Google Drive: la sincronización puede bloquear archivos mientras el proyecto trabaja.

---

## Parte B: Crear tu cuenta de Alpaca (paper)

Alpaca es un broker estadounidense. Su cuenta **paper** es gratuita, trae dinero simulado (normalmente USD 100,000) y no pide datos bancarios.

### Paso 10. Regístrate

1. Entra a https://app.alpaca.markets/signup
2. Escribe tu correo y una contraseña, y pulsa **Sign up** / **Create account**.

### Paso 11. Confirma tu correo

Abre tu correo, busca el mensaje de Alpaca y pulsa el enlace de verificación. Revisa la carpeta de **spam** si no llega en unos minutos.

### Paso 12. Entra al panel y elige la cuenta paper

1. Inicia sesión en https://app.alpaca.markets
2. Si te ofrece abrir una cuenta real (*Live*), **no es necesario**: puedes saltarlo.
3. Arriba a la izquierda hay un selector de cuenta. Asegúrate de que diga **Paper** (o "Paper Trading"). La dirección de la página debe contener `/paper/`.

### Paso 13. Genera tus claves de API

1. En el panel de la cuenta **Paper**, busca a la derecha la tarjeta **API Keys** (o en el menú, **API Keys**).
2. Pulsa **Generate New Keys** (o **Regenerate**).

### Paso 14. Copia las dos claves de inmediato

Aparecen dos valores:

- **API Key ID**: empieza con **`PK`**. ✅ Es la clave paper.
- **Secret Key**: un texto largo. **Solo se muestra una vez.**

Cópialos a tu `mis-claves.txt` así:

```
ALPACA_KEY_ID=PK...........
ALPACA_SECRET_KEY=...........
```

> ⚠️ Si tu clave empieza con **`AK`**, es de una cuenta **real**: la app la rechaza. Vuelve al Paso 12 y cambia a **Paper**.
> Si cerraste la ventana sin copiar el secreto, genera claves nuevas (las anteriores dejan de servir).

### Paso 15. (Normalmente no hace falta) Revisa que tu cuenta paper permita opciones

Las cuentas paper nuevas ya permiten opciones. Si más adelante una orden de opciones es rechazada, entra en la configuración de la cuenta paper de Alpaca (**Account → Configure** / **Settings**) y busca **Options Trading Level**: elige el nivel más alto disponible.

### Paso 16. Prepara tu identificación para la SEC

La SEC (la comisión de valores de EE. UU.) da datos públicos de empresas **sin cuenta**, pero pide que cada programa se identifique con un nombre y un correo. Agrega a `mis-claves.txt`:

```
SEC_USER_AGENT=AppRESTOpciones tu-correo@ejemplo.com
```

(cambia `tu-correo@ejemplo.com` por tu correo real).

---

## Parte C: Crear tu base de datos

Elige **una** de las dos opciones. Si tienes dudas, empieza por **MongoDB Atlas** (Opción 1): es la que aparece seleccionada por defecto en la pantalla de inicio de sesión. Puedes configurar ambas; los datos de una no aparecen en la otra.

### Opción 1: MongoDB Atlas (pasos 17 a 26)

#### Paso 17. Regístrate en MongoDB Atlas

1. Entra a https://www.mongodb.com/cloud/atlas/register
2. Regístrate con tu correo o con tu cuenta de Google.
3. Confirma tu correo si te lo pide.
4. Responde (o salta) el breve cuestionario de bienvenida.

#### Paso 18. Crea un clúster gratuito

1. Pulsa **Create** / **Build a Database** / **Create a cluster**.
2. Elige el plan **Free** (también llamado **M0**). **No elijas** planes de pago.
3. Proveedor: cualquiera (por ejemplo AWS). Región: la más cercana a ti.
4. Deja el nombre como `Cluster0` y pulsa **Create Deployment**.

Espera de 1 a 3 minutos a que el clúster esté listo.

#### Paso 19. Crea el usuario de la base de datos

Atlas abre una ventana **"Connect to Cluster0"** (si no, pulsa el botón **Connect** junto a tu clúster).

1. En **"Create a database user"**, escribe un **usuario** (por ejemplo `opciones`) y una **contraseña**.
2. 💡 Usa en la contraseña **solo letras y números** (sin `@`, `:`, `/`, `#`, `%`). Esos símbolos rompen la dirección de conexión.
3. Copia el usuario y la contraseña a `mis-claves.txt`.
4. Pulsa **Create Database User**.

#### Paso 20. Permite que tu computadora se conecte

En la misma ventana aparece **"Add a connection IP address"**. Atlas suele agregar tu dirección actual automáticamente. Si te ofrece **Add Your Current IP Address**, púlsalo.

> Tu dirección IP de casa puede cambiar con los días. Si un día la app no conecta, ve al menú izquierdo **Security → Network Access → Add IP Address → Add Current IP Address**. También puedes elegir **Allow access from anywhere** (`0.0.0.0/0`): es más cómodo, pero entonces tu única protección es la contraseña del Paso 19.

#### Paso 21. Elige el método de conexión

Pulsa **Choose a connection method** y luego **Drivers**.

#### Paso 22. Copia la dirección de conexión

Verás una dirección parecida a esta:

```
mongodb+srv://opciones:<db_password>@cluster0.abcde.mongodb.net/?retryWrites=true&w=majority&appName=Cluster0
```

Cópiala completa a `mis-claves.txt`.

#### Paso 23. Pon tu contraseña en la dirección

Reemplaza **`<db_password>`** (incluyendo los signos `<` y `>`) por la contraseña del Paso 19. Ejemplo con la contraseña `MiClave123`:

```
mongodb+srv://opciones:MiClave123@cluster0.abcde.mongodb.net/?retryWrites=true&w=majority&appName=Cluster0
```

#### Paso 24. Deja lista la línea para el `.env`

En `mis-claves.txt` escribe:

```
CONNECTION_STRING=mongodb+srv://opciones:MiClave123@cluster0.abcde.mongodb.net/?retryWrites=true&w=majority&appName=Cluster0
DATABASE=db_opciones
```

`DATABASE` es el nombre de la base dentro del clúster. Puede ser cualquiera; Atlas la crea sola la primera vez.

#### Paso 25. No hace falta crear tablas ni colecciones

El servidor crea solo las colecciones y los índices la primera vez que los usa. (Si quieres crearlos de antemano, después del Paso 40 puedes ejecutar `npm run setup:mongodb`.)

#### Paso 26. ¿Prefieres MongoDB instalado en tu computadora?

Es opcional. Si instalas **MongoDB Community Server** (https://www.mongodb.com/try/download/community) con las opciones por defecto, usa:

```
CONNECTION_STRING=mongodb://127.0.0.1:27017
DATABASE=db_opciones
```

### Opción 2: Supabase (pasos 27 a 35)

#### Paso 27. Regístrate en Supabase

1. Entra a https://supabase.com/dashboard/sign-up
2. Lo más fácil es **Continue with GitHub** (si tienes cuenta) o registrarte con tu correo y confirmarlo.

#### Paso 28. Crea una organización

Si te lo pide, escribe un nombre (por ejemplo tu nombre), elige el plan **Free** y pulsa **Create organization**.

#### Paso 29. Crea un proyecto

1. Pulsa **New project**.
2. **Name:** `winopciones` (o el que quieras).
3. **Database Password:** pulsa **Generate a password** y cópiala a `mis-claves.txt` (esta app no la usa directamente, pero guárdala).
4. **Region:** la más cercana a ti.
5. Pulsa **Create new project** y espera 1 o 2 minutos.

#### Paso 30. Abre el editor SQL

En el menú de la izquierda pulsa **SQL Editor** (icono `>_`) y luego **+ New query** (o "New SQL snippet").

#### Paso 31. Copia el esquema de tablas del proyecto

Este paso necesita el proyecto descargado. Si todavía no lo tienes, haz primero la **Parte D** y vuelve aquí.

1. Abre la carpeta del proyecto, luego la carpeta `database`.
2. Abre el archivo `schema.sql` con el Bloc de notas (clic derecho → **Abrir con** → **Bloc de notas**).
3. Selecciona todo (**Ctrl + A**) y copia (**Ctrl + C**).

> También puedes verlo en GitHub: https://github.com/win117/OpcionWin/blob/main/database/schema.sql (botón **Copy raw file**).

#### Paso 32. Ejecuta el esquema

1. Pega el texto en el editor de Supabase (**Ctrl + V**).
2. Pulsa **Run** (o **Ctrl + Enter**).
3. Debe decir **"Success. No rows returned"**. Si Supabase pregunta si quieres ejecutar una consulta "destructiva" o con RLS, confirma.

Esto crea las tablas privadas que usa la app.

#### Paso 33. Copia la dirección del proyecto (Project URL)

Pulsa el botón **Connect** en la parte de arriba del proyecto, o ve a **Project Settings** (engrane) → **Data API**. Copia la **Project URL**, que se ve así:

```
SUPABASE_URL=https://abcdefghijkl.supabase.co
```

#### Paso 34. Copia la clave secreta

1. Ve a **Project Settings** → **API Keys**.
2. En la sección **Secret keys**, revela y copia la clave que empieza con **`sb_secret_`**. Si no hay ninguna, pulsa **Create new API keys** / **New secret key**.
3. En `mis-claves.txt`:

```
SUPABASE_SECRET_KEY=sb_secret_...........
```

> ⚠️ **No uses** la clave *publishable* (`sb_publishable_…`) ni la *anon*: con ellas la app no puede leer las tablas. Si tu proyecto solo muestra claves "legacy", sirve la **`service_role`**.

#### Paso 35. Proyecto en pausa

En el plan gratuito, Supabase **pausa** los proyectos que no se usan durante una semana. Si un día la app dice que no puede conectar con Supabase, entra a tu proyecto y pulsa **Restore project**.

---

## Parte D: Descargar el proyecto

### Paso 36. Abre PowerShell en tu carpeta Documentos

Abre PowerShell (Paso 1) y escribe:

```powershell
cd $HOME\Documents
```

### Paso 37. Clona (descarga) el proyecto de GitHub

```powershell
git clone https://github.com/win117/OpcionWin.git
```

Esto crea la carpeta `OpcionWin` con todo el código.

> **Sin Git:** entra a https://github.com/win117/OpcionWin, pulsa el botón verde **Code → Download ZIP**, descomprime el archivo en Documentos y renombra la carpeta a `OpcionWin`. (Con el ZIP, para actualizar tendrás que repetir la descarga.)

### Paso 38. Entra a la carpeta del proyecto

```powershell
cd OpcionWin
dir
```

Debes ver carpetas como `src`, `web`, `database`, `scripts` y el archivo `package.json`.

![Clonar el proyecto](img/term-clonar.png)

> 💡 **Truco para el futuro:** abre la carpeta `OpcionWin` en el Explorador de archivos, haz clic en la barra de direcciones, escribe `powershell` y pulsa Enter. Se abre PowerShell ya dentro de la carpeta.

### Paso 39. Instala las dependencias del servidor

```powershell
npm ci
```

Descarga las librerías que necesita el servidor. Tarda de 30 segundos a unos minutos. Los avisos amarillos `npm warn` son normales; solo preocúpate si ves **`npm error`**.

### Paso 40. Instala las dependencias de la página web

```powershell
npm --prefix web ci
```

![Instalar dependencias](img/term-instalar.png)

---

## Parte E: Poner tus claves

Las claves van en un archivo llamado **`.env`** en la carpeta del proyecto. Ese archivo **nunca se sube a GitHub** (el proyecto lo tiene excluido), así que tus claves se quedan solo en tu computadora.

### Paso 41. Crea tu archivo `.env` a partir del ejemplo

En PowerShell, dentro de `OpcionWin`:

```powershell
Copy-Item .env.example .env
```

### Paso 42. Abre el archivo `.env`

```powershell
notepad .env
```

(o `code .env` si instalaste Visual Studio Code).

![Copiar y abrir el .env](img/term-env.png)

### Paso 43. Llena la base de datos

Busca las líneas `CONNECTION_STRING=` y `DATABASE=` y pon lo que preparaste en el Paso 24 (MongoDB). Si usas Supabase, llena `SUPABASE_URL=` y `SUPABASE_SECRET_KEY=` (pasos 33 y 34). Si usas las dos, llena las cuatro líneas.

### Paso 44. Llena Alpaca y la SEC

Busca y llena:

- `ALPACA_KEY_ID=` → la clave que empieza con `PK` (Paso 14).
- `ALPACA_SECRET_KEY=` → el secreto (Paso 14).
- `SEC_USER_AGENT=` → `AppRESTOpciones tu-correo@ejemplo.com` (Paso 16).

### Paso 45. Revisa y guarda

Tu archivo debe verse parecido a esto (con **tus** valores):

![Ejemplo de .env lleno](img/env-ejemplo.png)

Reglas importantes:

- **Sin espacios** antes ni después del `=`.
- **Sin comillas**.
- Una variable por línea.
- Las demás líneas déjalas como vienen.

Guarda con **Ctrl + S** y cierra el editor.

> Si guardas con el Bloc de notas, asegúrate de que el archivo se llame exactamente `.env` y no `.env.txt`. Para comprobarlo, escribe `dir .env*` en PowerShell: deben aparecer `.env` y `.env.example`.

### Paso 46. Crea tu usuario de la aplicación

La aplicación **no tiene registro público**: los usuarios se crean desde la terminal. Escribe:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts/create-user.ps1
```

1. Escribe el **correo** con el que vas a iniciar sesión y pulsa Enter.
2. Escribe una **contraseña de al menos 12 caracteres** y pulsa Enter. Mientras la escribes **no se ve nada**: es normal.

Debe decir **"Usuario creado"**.

![Crear el usuario](img/term-usuario.png)

> El usuario se guarda en `private/users.json` (también excluido de GitHub), con la contraseña cifrada. Puedes crear más usuarios repitiendo este paso.

### Paso 47. ¿Olvidaste tu contraseña?

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts/reset-password.ps1
```

---

## Parte F: Encender y usar la aplicación

### Paso 48. Enciende la aplicación con `npm run dev`

Este es **el único comando** que necesitas para encenderla. En PowerShell, dentro de `OpcionWin`:

```powershell
npm run dev
```

Hace dos cosas, solo:

1. **Compila la página web** (unos segundos; verás `✓ built in …`).
2. **Enciende el servidor** en el puerto 3020, que sirve la API y la página. Si cambias algo en la carpeta `src`, se reinicia solo.

### Paso 49. Espera el mensaje de "API disponible"

Cuando veas **`API disponible en http://localhost:3020/api/v1`**, la aplicación está encendida.

![Encender con npm run dev](img/term-arrancar.png)

> ⚠️ **No cierres esta ventana** mientras uses la aplicación: si la cierras, se apaga.

### Paso 50. Comprueba que el servidor responde

Abre tu navegador (Chrome, Edge o Firefox) y entra a:

http://localhost:3020/health

Debe mostrar `{"status":"ok"}`.

![Comprobación de salud](img/app-health.png)

### Paso 51. Comprueba tus conexiones

Entra a:

http://localhost:3020/health/listo

Verás algo como:

```json
{"estado":"listo","dependencias":{"mongodb":{"estado":"ok"},"supabase":{"estado":"ok"}},
 "proveedores":{"alpaca":{"configurado":true},"sec":{"configurado":true}, ...}}
```

- La base que configuraste debe decir **`"estado":"ok"`**. (La que no configuraste dirá `caido`: es normal.)
- `alpaca` y `sec` deben decir **`"configurado":true`**.

Si algo no cuadra, revisa [Problemas frecuentes](#problemas-frecuentes).

### Paso 52. Abre la aplicación

Entra a:

http://localhost:3020

Verás la pantalla de inicio de sesión.

![Pantalla de inicio de sesión](img/app-login.png)

### Paso 53. Inicia sesión

1. Escribe el correo y la contraseña del Paso 46.
2. En **"Dónde guardar tus datos"**, elige la base que configuraste: **MongoDB** o **Supabase**.
3. Pulsa **Ingresar**.

![Inicio de sesión lleno](img/app-login-lleno.png)

### Paso 54. Conoce la pantalla de Inicio

Arriba ves los fondos de referencia (SPY, QQQ, IWM, DIA) y abajo **"Las 5 mejores por estrategia"**: un ranking para Long Call, Long Put e Iron Condor calculado con los cinco cores de análisis.

![Pantalla de inicio](img/app-inicio.png)

> La **primera vez** el ranking puede tardar varios minutos en aparecer: el servidor lo calcula en segundo plano. A la derecha de la barra superior ves si el mercado está **abierto** o **cerrado** y el broker seleccionado (**Alpaca paper**).

### Paso 55. Analiza tu primera empresa

1. Pulsa **Análisis** en el menú de arriba (o usa el buscador **"Símbolo o nombre"**).
2. Escribe un símbolo, por ejemplo `AAPL`, y elígelo de la lista.
3. La app trae los datos (gráfica, fundamentales, noticias, cadena de opciones). Cuando termine, pulsa **Analizar** para ver qué estrategia encaja mejor y por qué.

![Buscar empresa](img/app-analisis.png)

![Análisis de una empresa](img/app-analisis-aapl.png)

### Paso 56. Revisa tu conexión con el broker

En **Configuración → Conexiones de broker** verás la conexión **Alpaca paper**: la app la crea sola con las claves de tu `.env`. Pulsa **Verificar** para comprobarla. En **Posiciones** y **Órdenes** ves tu cuenta simulada.

![Conexiones de broker](img/app-conexiones.png)

🎉 **¡Listo! La aplicación ya está funcionando con tus cuentas.**

---

## El día a día

### Apagar la aplicación

En la ventana de PowerShell donde corre el servidor, pulsa **Ctrl + C**. Si pregunta "¿Desea terminar el trabajo por lotes?", responde **S**.

### Volver a encenderla otro día

1. Abre PowerShell dentro de la carpeta `OpcionWin` (truco del Paso 38).
2. Escribe `npm run dev`.
3. Abre http://localhost:3020

No hace falta repetir la instalación: `npm run dev` vuelve a compilar la página cada vez que lo ejecutas.

### Actualizar a la versión más nueva del proyecto

Cuando haya cambios en GitHub:

```powershell
git pull
npm ci
npm --prefix web ci
npm run dev
```

![Actualizar](img/term-actualizar.png)

Tu `.env` y tus usuarios **no se pierden** al actualizar.

---

## Problemas frecuentes

| Lo que ves | Qué significa | Qué hacer |
|---|---|---|
| `git` / `node` / `npm` **no se reconoce como nombre de un cmdlet** | El programa no está instalado o PowerShell se abrió antes de instalarlo | Cierra y vuelve a abrir PowerShell. Si sigue, reinstala (pasos 2 a 5). |
| `npm.ps1 … la ejecución de scripts está deshabilitada` | Política de seguridad de Windows | Paso 8. |
| `npm warn EBADENGINE` / `Unsupported engine` | Tu Node.js es menor que 22 | Instala la versión LTS más nueva (Paso 4). |
| `npm error` al hacer `npm ci` | Descarga interrumpida o carpeta bloqueada | Revisa tu internet; mueve el proyecto fuera de OneDrive (Paso 9) y repite. |
| `No se pudo iniciar el servidor: EADDRINUSE` | Ya hay algo usando el puerto 3020 (quizá otra ventana con el servidor) | Cierra la otra ventana, o cambia `PORT=3020` por `PORT=3030` en `.env` y abre http://localhost:3030 |
| La página dice **Cannot GET /** o sale en blanco | No se compiló la página web | Revisa que hiciste el Paso 40 (`npm --prefix web ci`) y vuelve a ejecutar `npm run dev`. |
| Al iniciar sesión: **Credenciales inválidas** | Correo o contraseña incorrectos | Revisa mayúsculas; usa `reset-password.ps1` (Paso 47). |
| Al iniciar sesión: **Configura usuarios con scripts/create-user.cjs…** | No hay usuarios creados | Paso 46. |
| Al iniciar sesión: **MongoDB no está disponible** | La dirección de Atlas está mal o tu IP no tiene permiso | Revisa `CONNECTION_STRING` (pasos 22 a 24) y **Network Access** (Paso 20). |
| `querySrv ECONNREFUSED` o `ENOTFOUND _mongodb._tcp…` en la terminal | Tu red no resuelve direcciones `mongodb+srv` | En `.env` pon `DNS_SERVERS=8.8.8.8,1.1.1.1`, guarda y reinicia el servidor. |
| **Falta configurar Supabase** | `SUPABASE_URL` o `SUPABASE_SECRET_KEY` vacíos | Pasos 33 y 34. |
| **Supabase no pudo completar la operación. Verifica esquema y permisos** | No ejecutaste `schema.sql` o usaste la clave equivocada | Pasos 30 a 32 y usa la clave `sb_secret_…` (Paso 34). |
| **No se pudo conectar con Supabase** | Proyecto pausado o URL mal escrita | Paso 35; revisa que la URL empiece con `https://`. |
| Alpaca aparece en rojo / errores 401 o 403 | Claves equivocadas o de cuenta real | Usa claves **paper** (`PK…`), sin espacios. Genera unas nuevas si dudas (Paso 13). |
| **Solo se permite Alpaca paper** | Intentaste usar una conexión real | Es intencional: la app solo opera con dinero simulado. |
| El ranking de Inicio está vacío | Se está calculando por primera vez | Espera unos minutos con el servidor encendido. |
| Las órdenes no se ejecutan | El mercado de EE. UU. está cerrado | Se ejecutan de lunes a viernes de 9:30 a 16:00, hora de Nueva York. |
| Cambié el `.env` y no pasa nada | El servidor lee el `.env` solo al arrancar | Apaga (**Ctrl + C**) y vuelve a ejecutar `npm run dev`. |

---

## Extras opcionales

### Webull (segundo broker de práctica)

1. Crea una cuenta de desarrollador en https://developer.webull.com y una aplicación para el entorno de **pruebas (sandbox)**.
2. Copia **App Key** y **App Secret** y, si los tienes, el número de la cuenta de pruebas.
3. En `.env` llena `WEBULL_APP_KEY=`, `WEBULL_APP_SECRET=` y `WEBULL_ACCOUNT_ID=` (este último puede quedar vacío si solo tienes una cuenta). Deja `WEBULL_ENTORNO=paper`.
4. Reinicia el servidor. Webull aparecerá en el selector de broker de la barra superior.

Sin estas claves, Webull simplemente aparece como "no configurado" y todo lo demás funciona.

### Publicarlo en internet (Render)

Para tener la app en una dirección `https://…onrender.com` accesible desde cualquier lugar, sigue [docs/despliegue-render.md](../despliegue-render.md).

### Si vas a modificar la página web

`npm run dev` ya reinicia el servidor cuando cambias algo en `src`. Para ver al instante los cambios de la **página** (carpeta `web`), abre una segunda ventana de PowerShell, deja la primera con `npm run dev` y escribe:

```powershell
npm run dev:web   # página con recarga instantánea en http://localhost:5173
```

### Modo producción

Para correrlo como en un servidor real (es lo que hace Render): `npm run build:all` y luego `npm start`.

Para comprobar todo antes de subir cambios: `npm run verificar`.

### Documentación de la API

Con el servidor encendido: http://localhost:3020/api/v1/api-docs (Swagger).

### Mac y Linux

Los pasos son los mismos, con estas diferencias:

- Usa la app **Terminal** en vez de PowerShell. Instala Git y Node.js 22+ desde https://nodejs.org (en Mac también puedes usar `brew install git node`).
- En vez de `Copy-Item .env.example .env` usa `cp .env.example .env`, y para editarlo `nano .env` (guardar: **Ctrl + O**, Enter; salir: **Ctrl + X**).
- Para crear el usuario (Paso 46):

  ```bash
  read -s -p "Contraseña (mínimo 12 caracteres): " BOOTSTRAP_PASSWORD; echo
  BOOTSTRAP_PASSWORD="$BOOTSTRAP_PASSWORD" node scripts/create-user.cjs tu-correo@ejemplo.com
  unset BOOTSTRAP_PASSWORD
  ```

### Seguridad: tres reglas

1. **Nunca** subas ni compartas tu `.env`, la carpeta `private/` ni `mis-claves.txt`. Cuando termines, puedes borrar `mis-claves.txt`.
2. Si una clave se publica por error, **regénérala** de inmediato: Alpaca → API Keys; Atlas → Database Access; Supabase → Project Settings → API Keys.
3. Esta aplicación es **educativa**: el puntaje mide qué tan alineados están los factores, no la probabilidad de ganar.
