# Quién me sigue

Un script para ver, desde Instagram web, la relación entre las cuentas que seguís y las que te siguen:

- **No te siguen:** las seguís y no te siguen.
- **Se siguen:** el seguimiento es mutuo.
- **No seguís:** te siguen y vos no.

En cada grupo podés buscar, filtrar solo las cuentas verificadas y descargar la lista en CSV.

## Cómo usarlo

1. Abrí [instagram.com](https://www.instagram.com) en una computadora, con tu sesión iniciada.
2. Abrí las herramientas de desarrollo: `F12`, o `Cmd + Option + I` en Mac.
3. Entrá en la pestaña **Console** (Consola).
4. Copiá todo el contenido de [`script.js`](script.js), pegalo y apretá `Enter`.
5. Esperá sin cerrar la pestaña. El panel aparece a la derecha.

La próxima vez, el panel abre directamente el último escaneo. Usá **Escanear de nuevo** para actualizarlo.

Para sacarlo, usá el botón **Cerrar** o recargá la página.

## Antes de pegar código en la consola

El navegador e Instagram muestran una advertencia, y tienen razón: el código que pegás ahí puede actuar con tu cuenta. Pegá solo código que puedas leer o que alguien de confianza haya revisado.

Por eso este script está publicado sin ofuscar. Podés comprobar que:

- solo hace pedidos de lectura a `instagram.com`;
- no pide ni lee tu contraseña;
- no sigue ni deja de seguir a nadie;
- no envía tus datos a otro servidor.

El último escaneo queda guardado solo en tu navegador. En una computadora compartida, usá **Borrar guardado** al terminar.

## Riesgos y límites

- No es una herramienta oficial. Usa direcciones internas de Instagram, que pueden cambiar y hacer que deje de funcionar.
- Las condiciones de Instagram restringen la recolección automatizada de datos. Usarlo puede derivar en un bloqueo temporal u otra medida sobre tu cuenta.
- Si falla la conexión o Instagram pide frenar, reintenta hasta 3 veces, esperando cada vez más. Después se detiene.
- Hace pausas entre pedidos. No las acortes ni lo corras varias veces seguidas.
- Si Instagram entrega una lista incompleta, el panel lo avisa y puede haber errores.

La alternativa oficial es descargar tu información desde el Centro de cuentas de Meta, que incluye seguidores y seguidos.

## Licencia

[MIT](LICENSE). Proyecto independiente, sin relación con Instagram ni Meta.

Los reintentos y el guardado del último escaneo están inspirados en [InstagramUnfollowers](https://github.com/davidarroyo1234/InstagramUnfollowers). El código de este proyecto se escribió por separado.
