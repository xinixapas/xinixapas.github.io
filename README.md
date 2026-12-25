# XiniXapas
Museo digital de chapas. Sitio estático en español preparado para GitHub Pages.

## Desarrollo
Abrir `index.html` o ejecutar `python3 -m http.server 8000` desde esta carpeta. No requiere compilación. El catálogo inicial vive en collection.json / collection.js; las imágenes provienen de los tres vídeos, con recortes circulares. Todas las identificaciones son provisionales y los países se refieren al origen de la marca, no a la fabricación específica. No se asignaron años cuando no se conocían.

## Publicación
Subir el contenido de esta carpeta a un repositorio público XiniXapas, rama main. En Settings > Pages, elegir Deploy from a branch, main, / (root). Los recortes y el catálogo inicial serán públicos. La exposición pública permanece estática: los cambios privados se guardan por usuario.

## Sincronización privada
1. Crear un proyecto en Supabase (elige una cuenta con proyectos gratuitos disponibles si lo deseas).
2. Ejecutar supabase-schema.sql en SQL Editor.
3. En Authentication, crear/invitar al propietario y desactivar el registro libre si no quieres permitir cuentas nuevas.
4. Copiar URL del proyecto y clave pública (publishable o anon) a config.js. Nunca usar service_role ni una clave secreta.
5. Iniciar sesión desde Cuenta. Se carga/crea un catálogo privado por usuario; otros dispositivos con la misma cuenta ven los cambios al iniciar sesión. No es actualización en tiempo real; los conflictos de revisión se notifican y permiten exportar cambios. Los cambios anónimos son locales y no se suben automáticamente, para evitar mezclar catálogos.
6. Comprobar con dos cuentas que una no puede acceder al catálogo de la otra. Las políticas RLS restringen el acceso a auth.uid().

La versión pública no incluye credenciales. La integración con Supabase requiere configuración y prueba en un proyecto activo.

## Recursos de imágenes
Para el despliegue, los recortes WebP independientes están empaquetados en archivos JavaScript de datos (assets/caps-*.js) y se resuelven por ruta sin alterar el catálogo.

## Disposición de los expositores
La vista Organizar por > Expositor reproduce una cuadrícula de 14 columnas por 11/8/8 filas. Las posiciones se guardan en tray, row y col; los huecos visibles se respetan. Reorganizar permite arrastrar piezas o seleccionar una pieza y una casilla de destino. Una casilla ocupada intercambia posiciones. Se guarda localmente y, al iniciar sesión, en el catálogo privado del usuario. La imagen inicial y la identidad de cada pieza no cambian al moverla.

## Fotografías de referencia

La galería muestra una foto de referencia solo en coincidencias exactas de diseño; la ficha y los expositores conservan la fotografía propia. Las fotos externas están en `assets/references/`, con créditos y licencias detallados en `references.js`: Guinness (5snake5, CC0 1.0) y Heineken (Jürgen Howaldt, CC BY-SA 4.0). Ambas fueron recortadas y convertidas a WebP; la adaptación Heineken se distribuye bajo CC BY-SA 4.0.

Los giros visuales de los originales se definen en `orientations.js` y pueden ajustarse desde la ficha sin resamplear la imagen.

## Administración en Supabase

XiniXapas usa un catálogo compartido con acceso público de lectura y modificaciones autorizadas exclusivamente a través de la tabla de administradores. La web está configurada con la URL del proyecto y la clave publicable, nunca con una clave secreta. No admite registro público. El administrador inicia sesión con correo y contraseña. Los cambios se guardan en la base de datos, las nuevas fotos en Storage y los cambios de revisión detectan conflictos entre dispositivos. Las fotografías originales digitalizadas permanecen en GitHub y las referencias conservan sus créditos. El esquema está documentado en `supabase-schema.sql`; se instaló en el proyecto XiniXapas existente.
