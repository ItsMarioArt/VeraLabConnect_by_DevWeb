# VeraLab Connect: manual del laboratorio (ADMIN)

Este manual es para el personal del laboratorio con cuenta de **administrador (ADMIN)**. Un
ADMIN hace todo lo que hace un consultorio (ver el [manual del consultorio](manual-consultorio.md))
y además:

- ve los pedidos de **todos** los consultorios y los avanza de estado;
- asigna el precio de venta y el costo de producción;
- da de alta consultorios y usuarios, y restablece contraseñas;
- configura los tipos de trabajo y las categorías de dinero;
- registra gastos e ingresos, y consulta el resumen financiero.

El primer ADMIN lo crea el equipo técnico al instalar el sistema; los demás los das de alta tú
en **Usuarios**.

## Contenido

1. [Pedidos de todos los consultorios](#1-pedidos-de-todos-los-consultorios)
2. [Precio, costo y avance de un pedido](#2-precio-costo-y-avance-de-un-pedido)
3. [Consultorios](#3-consultorios)
4. [Usuarios y contraseñas](#4-usuarios-y-contraseñas)
5. [Catálogos](#5-catálogos)
6. [Movimientos: gastos e ingresos](#6-movimientos-gastos-e-ingresos)
7. [Resumen financiero](#7-resumen-financiero)
8. [Reglas que conviene tener presentes](#8-reglas-que-conviene-tener-presentes)

## 1. Pedidos de todos los consultorios

![Pedidos de todos los consultorios](img/a01-pedidos.png)

- La lista muestra la columna **Consultorio**, y un filtro extra para ver solo uno.
- Cada pedido nuevo te llega como aviso en la campana, y también cada pedido que un consultorio
  cancela, con su motivo.
- También puedes crear un pedido **a nombre de un consultorio** (por ejemplo, si lo piden por
  teléfono): en **Nuevo pedido** aparece primero el campo **Consultorio**.

## 2. Precio, costo y avance de un pedido

En el detalle de un pedido, el ADMIN ve el panel **Laboratorio**.

![Detalle de un pedido visto por el laboratorio](img/a02-detalle.png)

![Panel de precios y estado](img/a03-precios-y-estado.png)

**Precios**

- **Precio de venta:** lo que se cobra al consultorio. El consultorio lo ve.
- **Costo de producción:** lo que le cuesta al laboratorio. **El consultorio nunca lo ve.**
- Escribe los montos con punto decimal (por ejemplo `2450.50`) y presiona **Guardar precios**.

**Estados**

En **Mover a** eliges la siguiente etapa y la confirmas. Puedes escribir un comentario para el
consultorio; le llega como aviso.

- El avance solo va hacia adelante: Recibido → En diseño → En fabricación → Terminado → Entregado.
  Se pueden saltar etapas intermedias, pero **Entregado solo se alcanza desde Terminado**.
- **Registrar entrega** (pasar a Entregado) exige precio y costo mayores que cero, y registra
  automáticamente en Movimientos el **ingreso** (precio de venta) y el **costo de producción**.
- Después de entregar, los precios del pedido ya no se cambian. Si hubo un error, corrígelo en
  Movimientos (ver la sección 6).
- Un pedido solo se cancela mientras está en Recibido.

## 3. Consultorios

![Consultorios](img/a04-consultorios.png)

- **Agregar consultorio:** nombre, responsable, teléfono, correo de contacto y dirección.
- **Editar:** cambia sus datos.
- **Dar de baja:** sus usuarios ya no pueden entrar y sus sesiones abiertas se cierran al
  instante. Sus pedidos se conservan. **Reactivar** lo devuelve.

## 4. Usuarios y contraseñas

![Usuarios](img/a05-usuarios.png)

**Agregar usuario**

1. Presiona **Agregar usuario** y elige el **tipo de cuenta**:
   - *Consultorio:* crea y sigue sus propios pedidos. Elige a qué consultorio pertenece.
   - *Laboratorio:* administra todo, incluidas las finanzas.
2. Escribe nombre y correo, y confirma.
3. El sistema muestra una **contraseña temporal**. Cópiala y compártela con la persona por un
   medio privado. **Solo se muestra esta vez.**

![Contraseña temporal de un usuario nuevo](img/a05b-contrasena-temporal.png)

Al entrar, la persona tendrá que crear su propia contraseña.

**Restablecer contraseña** (si alguien la olvidó o su cuenta quedó bloqueada): genera una
nueva contraseña temporal, desbloquea la cuenta y cierra todas sus sesiones.

**Dar de baja** impide que la persona entre; su historial se conserva. No puedes darte de baja
a ti mismo, ni dar de baja al último ADMIN activo.

## 5. Catálogos

![Catálogos](img/a06-catalogos.png)

**Tipos de prótesis**

- **Agregar:** escribe el nombre del nuevo tipo de trabajo.
- **Configurar:** decide si el tipo **pide color** y qué **materiales** se ofrecen, uno por
  renglón y en el orden en que aparecerán. Si dejas la lista vacía, el pedido no pide material.
  Los pedidos ya enviados conservan su color y su material.

  ![Configurar un tipo de prótesis](img/a07-configurar-tipo.png)

- **Desactivar:** el tipo deja de aparecer al crear pedidos; los pedidos que ya lo usan no
  cambian.

**Categorías de movimiento**

Clasifican los gastos e ingresos (renta, materiales, sueldos…). Las marcadas como **Sistema**
las usa la entrega de pedidos y no se pueden cambiar.

## 6. Movimientos: gastos e ingresos

![Movimientos](img/a08-movimientos.png)

Aquí está todo el dinero: el ingreso y el costo de cada pedido entregado, más los gastos e
ingresos que registres. Usa **Desde** y **Hasta** para elegir el periodo.

**Registrar un gasto o un ingreso**

1. Presiona **Registrar movimiento**.
2. Elige **Gasto** o **Ingreso**, la categoría, la fecha, el monto y un concepto claro.
3. Confirma con **Registrar movimiento**.

![Registrar un movimiento](img/a09-registrar-movimiento.png)

**Corregir un error: anular y registrar el correcto**

Ningún movimiento se borra ni se edita. Para corregir:

1. Presiona **Anular** en el movimiento equivocado y escribe el motivo.
2. Si quieres, marca **Registrar el monto correcto** y escribe el monto bueno: se crea el
   reemplazo en el mismo paso.

![Anular un movimiento](img/a10-anular-movimiento.png)

El original queda marcado como anulado y deja de contar en el resumen. Con **Mostrar anulados**
los ves en la lista.

## 7. Resumen financiero

![Resumen financiero](img/a11-resumen.png)

- Elige el periodo con **Este mes**, **Últimos 6 meses**, **Este año** o con las fechas.
- **Utilidad** = ingresos − costos de producción − gastos. Si es negativa, aparece en rojo como
  pérdida.
- **Por mes:** barras de ingresos, costos y gastos. **Ver como tabla** muestra las cifras exactas.
- **Ingresos por consultorio**, **Pedidos por estado** (todos, sin importar el periodo) y
  **Por categoría**.
- El resumen solo suma movimientos vigentes: lo anulado no cuenta.

## 8. Reglas que conviene tener presentes

- **Entregas:** de lunes a viernes, sin feriados oficiales, a partir del cuarto día hábil
  después del pedido, y hasta **20 pedidos por día**. El calendario ya bloquea lo que no se
  puede elegir.
- **Archivos por pedido:** hasta 5 fotos, 1 video y 3 archivos más (radiografías, escaneos,
  PDF o ZIP). Fotos y archivos hasta 25 MB; video hasta 200 MB.
- **Privacidad:** cada consultorio solo ve sus pedidos y nunca ve el costo de producción.
- **Seguridad:** 3 intentos fallidos bloquean la cuenta 15 minutos; la sesión se cierra tras
  2 horas sin actividad. No compartas tu cuenta: cada cambio queda registrado con el nombre de
  quien lo hizo.
