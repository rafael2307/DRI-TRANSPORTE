# Trámites y documentos · RDI Administrativo (Fase 1)

Página responsiva para radicar, validar, aprobar, imprimir y enviar por correo los trámites de los vehículos
(Taxi urbano, Intermunicipal y Especial). Abre directo desde `index.html`, sin servidor.

## Qué hace
- **Catálogo configurable** de trámites (Paz y salvo FR-GH-18, Renovación de tarjeta de operación, Traspaso) con
  autoridad y norma por modalidad. Los requisitos se agregan o quitan en la pestaña *Requisitos*.
- **Partes**: propietario, o vendedor y comprador en el traspaso, con datos verificados.
- **Semáforo de vigencias**: verde, amarillo (vence en 30 días o menos), rojo (vencido; bloquea el trámite).
  SOAT y revisión técnico-mecánica exigen la fecha de consulta en el RUNT y su soporte (consulta manual, fase 1).
- **Aprobación**: solo Rafael Martínez (dueño) o Diana Celedón (administrativo), con PIN. Pueden aprobar,
  devolver con motivo o rechazar.
- **Documentos**: Paz y salvo FR-GH-18 con consecutivo automático (desde 1041), o constancia del trámite, con código
  de verificación y QR. Se imprimen o se envían por correo en PDF.
- **Trazabilidad**: quién atendió, quién lo realizó, quién firmó y autorizó (fecha), salida (fecha, recibo de pago,
  valor, forma de pago, a quién se entregó) y envíos por correo. Todo queda además en la *Bitácora*.

## Correo
Flujo listo para importar: `n8n/enviar_documento.workflow.json`. El webhook valida la clave, el correo y que el
adjunto sea un PDF de máximo 8 MB, y solo acepta llamadas desde `rdi-administrativo.pages.dev`.

1. En n8n: *Import from file* → elegir el JSON.
2. En el nodo **Validar solicitud**, cambiar `CAMBIAR_ESTA_CLAVE` por una clave larga. Mientras no se cambie, el flujo
   rechaza todo.
3. En **Enviar correo**, elegir la credencial "Correo RDI Administrativo" (necesita la contraseña de aplicación de Google).
4. Activar el flujo y copiar la *Production URL* del webhook.
5. En la página: *Ajustes → Envío de correos*, pegar la URL y la misma clave (solo el dueño).

La página envía por POST, con la cabecera `X-RDI-Clave`:
`{ para, asunto, texto, archivo: { nombre, tipo, base64 }, tramite, placa, codigo, enviadoPor }`.
Sin webhook, descarga el PDF y abre el programa de correo para adjuntarlo a mano.

## Limitaciones de la fase 1
- Los datos se guardan en el navegador (localStorage e IndexedDB). Para compartirlos entre equipos hay que
  integrarlo al portal rdi-administrativo y a su servidor. Use *Ajustes → Copia de seguridad*.
- PIN inicial de prueba `0000`; cada usuario debe cambiarlo.
- Los requisitos precargados son una base: confírmelos con los formatos de Tránsito y del Ministerio de Transporte.

## Prueba automática
```bash
NODE_PATH=$(npm root -g) node rdi-administrativo/tramites/pruebas/prueba_flujo.js [carpeta_capturas]
```
Si no hay acceso a cdnjs, defina `LIBS_LOCALES` con una carpeta `node_modules` que tenga `html2pdf.js@0.10.1` y
`qrcodejs@1.0.0`.
