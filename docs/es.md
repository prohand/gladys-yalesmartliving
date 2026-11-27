# Yale Smart Living

Esta integración conecta Gladys con una alarma **Yale Smart Living** (centrales
Sync Smart Home Alarm y Smart Home Alarm gestionadas con la app _Yale Smart
Living_): armarla o desarmarla, seguir sus contactos de puerta, y cerrar o abrir
las cerraduras inteligentes Yale asociadas a la central.

Requiere **Gladys 5.3 o posterior**.

## Lo que necesita

- La central de alarma, instalada y en línea: la integración la lee a través de
  la nube de Yale, exactamente como la app. No hay conexión local.
- El correo y la contraseña de una cuenta Yale Smart Living.
- Para abrir una cerradura desde Gladys: un código PIN de esa cerradura.

> **Consejo:** en la app Yale, invite a un segundo usuario solo para Gladys. Así
> su propia contraseña nunca tiene que escribirse en Gladys, y puede retirar ese
> acceso en cualquier momento desde la app.

## Instalación

1. Instale la integración desde la tienda de Gladys.
2. En su pestaña **Configuración**, indique:
   - **Correo de la cuenta Yale** y **Contraseña de la cuenta Yale**;
   - **Zona de la alarma**: deje `1` salvo que su central tenga varias zonas;
   - **Código PIN de las cerraduras**: solo si quiere _abrir_ puertas desde Gladys;
   - **Intervalo de actualización**: frecuencia de lectura de la nube, 60 s por defecto.
3. Pulse **Probar la conexión**: la respuesta da el modo actual de la alarma y
   cuántos dispositivos se han encontrado.
4. Abra la pestaña **Descubrimiento** y añada los dispositivos que quiera.

## Los dispositivos

| Dispositivo en Gladys | Funciones                                                            |
| --------------------- | -------------------------------------------------------------------- |
| Yale alarm            | Modo de alarma (lista), batería de la central baja, sabotaje         |
| Contacto de puerta    | Sensor de apertura (abierta / cerrada)                               |
| Cerradura inteligente | Cerrojo (cerrado / abierto, controlable), puerta (abierta / cerrada) |
| Temperatura           | Temperatura (°C), para los accesorios que la indican                 |

Los detectores de movimiento, teclados, sirenas y llaveros no se publican: la
nube no da un estado utilizable para ellos mientras la alarma está desarmada.

### El modo de la alarma

La función **Alarm mode** tiene tres valores:

| Valor    | Significado             |
| -------- | ----------------------- |
| `disarm` | Desarmada               |
| `home`   | Armada parcial (noche)  |
| `arm`    | Armada total (ausencia) |

Cámbielo desde el dispositivo, una escena o el widget. Gladys muestra el nuevo
modo al momento y vuelve a leer la nube diez segundos después para confirmarlo.

### Cerraduras inteligentes

- **Cerrar** no necesita nada más: la puerta debe estar cerrada.
- **Abrir** necesita el **Código PIN de las cerraduras** de la configuración.
  Sin él, Gladys se niega a abrir y nunca consulta la nube.
- Con la puerta abierta, la cerradura no puede indicar su cerrojo: solo se
  actualiza la función **Puerta**.

## Escenas (Gladys 5.1+)

### Disparadores

| Disparador                             | Filtros                           | Variables                         |
| -------------------------------------- | --------------------------------- | --------------------------------- |
| Cambia el modo de la alarma Yale       | nuevo modo, cambiado desde        | `mode`, `previous_mode`, `origin` |
| Una puerta Yale se abre o se cierra    | puerta, estado                    | `device_name`, `state`            |
| Una cerradura Yale se cierra o se abre | cerradura, estado, cambiado desde | `device_name`, `state`, `origin`  |
| La central Yale indica un fallo        | fallo                             | `fault`                           |

El filtro **cambiado desde** distingue una orden dada por Gladys (`gladys`) de
todo lo demás (`yale`: la app, un teclado, un llavero, una llave). Una escena
que da una orden en respuesta a un cambio debe filtrar por `yale`: así nunca
podrá activarse a sí misma.

Un cambio se ve en la siguiente lectura de la nube, es decir hasta un intervalo
de actualización más tarde.

### Acciones

| Acción                            | Salidas                                |
| --------------------------------- | -------------------------------------- |
| Cambiar el modo de la alarma Yale | `done`, `mode`                         |
| Cerrar una cerradura Yale         | `done`                                 |
| Abrir una cerradura Yale          | `done`                                 |
| Leer la alarma Yale ahora         | `mode`, `open_doors`, `unlocked_locks` |

Una acción rechazada por la central no detiene la escena: su salida `done` vale
`false`. Añada una condición sobre ella si el resto de la escena depende de ella.

Ejemplo: _cuando sale la última persona, armar la alarma, salvo si hay una
puerta abierta_: añada **Leer la alarma Yale ahora**, una condición
`open_doors` igual a `0`, y luego **Cambiar el modo de la alarma Yale** a
_Armar total_.

## Widget del panel

El widget **Alarma Yale** muestra el modo de la alarma, la conexión con la nube,
el estado de la central y hasta siete puertas y cerraduras.

También puede mostrar los botones **Armar (total)**, **Armar (parcial)** y
**Desarmar**. Están **desactivados por defecto**: cualquiera que vea el panel
podría desarmar la alarma. Actívelos en los ajustes del widget solo para un
panel de confianza. Cada botón pide una confirmación.

## Solución de problemas

| Mensaje o síntoma                             | Qué hacer                                                                                                                                            |
| --------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| «Yale ha rechazado el correo o la contraseña» | Compruébelos iniciando sesión en la app Yale Smart Living. Tras un rechazo, Gladys espera 5 minutos antes de reintentar, para no bloquear la cuenta. |
| «No se puede acceder a la nube de Yale»       | La central o la nube de Yale está desconectada. Gladys lo reintenta en cada intervalo.                                                               |
| Sin modo de alarma                            | Compruebe el número de **Zona de la alarma**.                                                                                                        |
| Falta un dispositivo                          | Solo se publican contactos de puerta, cerraduras y sensores de temperatura. Pulse **Probar la conexión** para ver lo que lista la central.           |
| No se consigue abrir                          | Indique el **Código PIN de las cerraduras** y compruébelo en la cerradura.                                                                           |

## Privacidad y seguridad

- La contraseña y el código PIN los guarda Gladys como secretos. Nunca se
  escriben en los registros.
- La integración solo habla con la nube de Yale (`mob.yalehomesystem.co.uk`),
  por HTTPS.
- Esta integración no está hecha ni respaldada por Yale ni por ASSA ABLOY.
  Utiliza el mismo servicio en la nube que la app Yale Smart Living.
