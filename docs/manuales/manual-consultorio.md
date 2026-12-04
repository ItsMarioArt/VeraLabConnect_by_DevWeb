# VeraLab Connect: manual del consultorio

VeraLab Connect es la página donde tu consultorio envía pedidos de prótesis al laboratorio
VeraLab y sigue su avance hasta la entrega. Solo ves los pedidos de tu consultorio.

Para entrar necesitas una cuenta que te da el laboratorio; no hay registro abierto.

## Contenido

1. [Entrar por primera vez](#1-entrar-por-primera-vez)
2. [Tus pedidos](#2-tus-pedidos)
3. [Enviar un pedido nuevo](#3-enviar-un-pedido-nuevo)
4. [Seguir un pedido](#4-seguir-un-pedido)
5. [Avisos](#5-avisos)
6. [Editar o cancelar un pedido](#6-editar-o-cancelar-un-pedido)
7. [Tu cuenta y tu contraseña](#7-tu-cuenta-y-tu-contraseña)
8. [Preguntas frecuentes](#8-preguntas-frecuentes)

## 1. Entrar por primera vez

El laboratorio te dará tu correo y una **contraseña temporal**.

1. Abre la dirección de VeraLab Connect que te dio el laboratorio.
2. Escribe tu correo y la contraseña temporal, y presiona **Entrar**.

![Pantalla para iniciar sesión](img/c01-acceso.png)

3. La primera vez, el sistema te pide crear tu propia contraseña. Escribe la temporal, después
   tu nueva contraseña dos veces, y presiona **Guardar contraseña**.

![Crear tu contraseña](img/c02-crear-contrasena.png)

Tu contraseña debe tener al menos 10 caracteres. Una frase fácil de recordar funciona bien,
por ejemplo «sonrisa segura de martes». No puede ser igual a la temporal ni contener tu correo.

## 2. Tus pedidos

Al entrar verás la lista de pedidos de tu consultorio, del más reciente al más antiguo.

![Lista de pedidos del consultorio](img/c03-pedidos.png)

- **Folio:** el número del pedido, por ejemplo VL-00016. Úsalo si llamas al laboratorio.
- **Avance:** cinco dientes que se van coloreando, de azul claro a azul marino, conforme el
  trabajo avanza: Recibido, En diseño, En fabricación, Terminado y Entregado.
- **Filtrar:** elige un estado en la lista de la izquierda o escribe el nombre del paciente en
  **Buscar por paciente**.

La lista se actualiza sola cada 15 segundos; no necesitas recargar la página.

## 3. Enviar un pedido nuevo

Presiona **Nuevo pedido** y llena el formulario.

![Formulario de pedido nuevo](img/c04-nuevo-pedido.png)

1. **Tipo de trabajo:** corona, puente, carilla, prótesis total, etc.
2. **Paciente:** el nombre o la referencia que use tu consultorio.
3. **Piezas:** toca en el dibujo los dientes del trabajo, en numeración FDI (11 a 48). Los
   elegidos se ponen en azul marino; tócalos otra vez para quitarlos. Debajo verás la lista,
   por ejemplo «Elegidos: 11, 21».
   - Si es una **prótesis total**, elige *Prótesis total superior*, *inferior* o *superior e
     inferior*. En ese caso no se eligen dientes.

   ![Opciones de prótesis total](img/c05-protesis-total.png)

4. **Color:** uno de los 16 tonos de la guía VITA (A1 a D4). Solo aparece en los trabajos que
   llevan color.
5. **Material:** las opciones cambian según el tipo de trabajo.
6. **Entrega solicitada:** elige el día en el calendario. Solo puedes elegir los días con fondo
   azul claro:
   - De lunes a viernes; nunca sábado ni domingo.
   - A partir del **cuarto día hábil** después de enviar el pedido. Por ejemplo, si lo envías el
     lunes, la primera fecha posible es el viernes.
   - Los **feriados oficiales** aparecen en rojo y no se pueden elegir; debajo del mes se
     indica cuál es.
   - Los días **tachados** ya tienen todas sus entregas ocupadas (el laboratorio entrega hasta
     20 pedidos por día). Elige otro.
7. **Indicaciones:** todo lo que el laboratorio deba saber (margen, forma, observaciones).
8. **Archivos de referencia** (opcional): fotos, un video, radiografías o escaneos.
   - Puedes adjuntar hasta **5 fotos**, **1 video** y **3 archivos más** (PDF, radiografías
     DICOM, escaneos STL, PLY u OBJ, o un ZIP).
   - Cada archivo puede pesar hasta 25 MB; el video, hasta 200 MB.
   - En cada archivo puedes escribir un **comentario** sobre lo que el laboratorio debe ver.
   - Si te equivocaste de archivo, presiona **Quitar** antes de enviar.

   ![Archivos elegidos con su comentario](img/c06-archivos.png)

9. Presiona **Enviar pedido**. Si adjuntaste archivos, el botón muestra cuál se está subiendo;
   espera a que termine antes de cerrar la página.

Al terminar verás el pedido con un mensaje verde. Si algún archivo no se pudo subir, el
mensaje te dice cuál: el pedido sí quedó enviado y puedes adjuntarlo de nuevo en **Archivos**.

## 4. Seguir un pedido

Toca cualquier pedido de la lista para ver su detalle.

![Detalle de un pedido](img/c07-detalle.png)

- Arriba, la **guía de avance** con la fecha de cada etapa.
- **Datos del trabajo:** piezas, color, material, fecha de entrega y precio (cuando el
  laboratorio lo asigna).
- **Historial:** cada cambio de estado, cuándo y quién lo hizo.
- **Archivos:** los que se adjuntaron, con su comentario. **Descargar** guarda una copia en tu
  equipo. Mientras el pedido no esté entregado o cancelado puedes **adjuntar más**, dentro de
  los mismos límites (5 fotos, 1 video y 3 archivos más en total).

## 5. Avisos

La campana junto a VeraLab Connect muestra un número cuando el laboratorio cambia el estado de
alguno de tus pedidos.

![Avisos del consultorio](img/c08-avisos.png)

Toca la campana para leerlos. **Marcar todos como leídos** quita el número.

## 6. Editar o cancelar un pedido

Solo se puede editar o cancelar mientras el pedido está en **Recibido**. Cuando el laboratorio
empieza el diseño ya no se puede; en ese caso llama al laboratorio.

- **Editar pedido:** abre el mismo formulario con los datos actuales.
- **Cancelar pedido:** pide un motivo y se confirma con **Cancelar pedido**. Si cambias de
  opinión, presiona **Conservar pedido**.

![Cancelar un pedido](img/c09-cancelar.png)

Un pedido cancelado no se puede reactivar; si lo necesitas otra vez, envía uno nuevo.

## 7. Tu cuenta y tu contraseña

- **Cambiar contraseña:** en la parte de abajo del menú.
- **Cerrar sesión:** también abajo del menú. Ciérrala siempre en computadoras compartidas.
- La sesión se cierra sola después de **2 horas sin actividad**, y de todos modos a las
  12 horas.
- Si escribes mal la contraseña **3 veces seguidas**, la cuenta se bloquea **15 minutos**.
- **¿Olvidaste tu contraseña?** Pide al laboratorio que la restablezca: te dará una nueva
  contraseña temporal.

## 8. Preguntas frecuentes

**No puedo elegir la fecha que necesito.**
Puede ser fin de semana, feriado, uno de los tres días hábiles bloqueados después del pedido o
un día que ya está lleno. Elige el siguiente día disponible o habla con el laboratorio.

**El sistema dice «Elige los dientes del trabajo o marca prótesis total».**
Toca al menos un diente en el dibujo, o elige una de las opciones de prótesis total.

**No me deja agregar un archivo.**
Revisa el tipo y el tamaño, y que el pedido no tenga ya 5 fotos, 1 video o 3 archivos más. El
mensaje amarillo dice el motivo de cada archivo que no se agregó.

**No veo el precio de mi pedido.**
Lo asigna el laboratorio; aparece en cuanto lo registra.

**Dice «No se pudo iniciar sesión».**
Revisa el correo y la contraseña. Si fallaste tres veces, espera 15 minutos. Por seguridad, el
mensaje es el mismo para cualquier error.
