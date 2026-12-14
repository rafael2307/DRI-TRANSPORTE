# PUNTO DE RETOME

ACTUALIZADO 2026-12-14 - Integración de Gemini ("duet") y actualización de dependencias

**Proyecto:** DRI-TRANSPORTE (backend NestJS, app-pasajero, app-conductor, panel-admin)
**Rama:** `claude/kind-brahmagupta-cnax93` · **PR:** rafael2307/DRI-TRANSPORTE#8 (borrador, CI en verde)

## Qué pidió Rafael
1. "Actualizar todo, en especial duet". Duet = Gemini (Google renombró Duet AI a Gemini).
2. Orden acordado: primero Gemini/IA, luego el resto de dependencias.
3. Permitir `registry.npmjs.org` en el entorno para poder instalar paquetes (hecho).
4. "Continúa": seguir con las actualizaciones grandes, una por una.

## Cómo está integrado Gemini ("duet") en el desarrollo
- Todo pasa por `backend/src/ai/ai.service.ts` (SDK `@google/genai`, una sola función `generate()`).
- Funciones: extraer datos del viaje desde texto libre, soporte al conductor, traducción,
  chequeo de bienestar del conductor (pregunta y evaluación), chat con el pasajero y resumen del viaje.
- Lo usan: `ai.controller`, `trips.controller`, `wellness.service`, `location.gateway`,
  `passenger-assistant.service`.
- Configuración: `GEMINI_API_KEY` (obligatoria para modo real) y `GEMINI_MODEL`
  (opcional, por defecto `gemini-2.5-flash`). Sin llave funciona en modo simulado.
- La tarifa NUNCA la decide Gemini: sale de la tabla `BASE_PRICES`.

## Hecho y verificado (63 tests + build + CI en verde)
- Modelo retirado `gemini-1.5-flash` -> `gemini-2.5-flash`, configurable con `GEMINI_MODEL`.
- SDK `@google/generative-ai` (obsoleto) -> `@google/genai` 3.9.
- panel-admin: Next 14 -> 16, React 18 -> 19 (build OK; se quitó eslint y `next lint`).
- backend: class-validator 0.15.
- Descartado: ioredis 6 (typeorm 0.3 solo admite ioredis 5; rompió `npm ci` en CI).

## Hecho pero sin probar en vivo
- Gemini con una llave real: los tests usan un mock del SDK. Falta una llamada real.
- panel-admin con Next 16: compila, pero no se abrió en navegador contra el backend.

## Falta de parte de Rafael
- Poner `GEMINI_API_KEY` y `GEMINI_MODEL=gemini-2.5-flash` en el `.env` de producción.
- Revisar y fusionar el PR #8 cuando esté conforme.
- Decidir el siguiente paso (abajo).

## Falta de parte de Claude
1. firebase-admin 13 -> 14: ajustar imports en `backend/src/notifications/notifications.service.ts`
   (`admin.apps`, `admin.credential`, `admin.messaging` cambiaron).
2. typeorm 0.3 -> 1 y NestJS 11 -> 12 (van juntos): `relations` como objeto en
   `backend/src/auth/auth.service.ts` (líneas ~139, 150, 221). Luego reintentar ioredis 6.
3. Apps móviles: Expo 51 -> 58, React Native 0.74 -> 0.89, React 19. Alinear app-pasajero
   con app-conductor (reanimated 3 vs 4). Requiere probar en teléfono o simulador.

## Notas técnicas del entorno
- En sesiones en la nube npm no usa el proxy por `npm_config_noproxy`. Antes de npm correr:
  `export npm_config_noproxy=localhost NO_PROXY=localhost no_proxy=localhost`
- Probar instalaciones con `npx npm@10.8.2 ci` (la misma versión que usa CI).

## Primer paso al volver
Decir "retoma DRI-TRANSPORTE" y elegir: firebase-admin (recomendado), typeorm/NestJS o apps móviles.
