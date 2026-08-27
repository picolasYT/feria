# Radar de Inteligencias

Juego web estilo Kahoot para una trivia sobre inteligencias multiples.

## Como usarlo

1. Ejecuta `npm install`
2. Ejecuta `npm start`
3. Abre `http://localhost:3000/` para los jugadores
4. Abre `http://localhost:3000/admin` para el panel admin
5. Abre `http://localhost:3000/present` para la pantalla de presentacion

## Deploy en Render

Este proyecto ya queda preparado para deploy simple.

- Build command: `npm install`
- Start command: `npm start`
- El servidor usa `process.env.PORT`
- Hay health check disponible en `/health`

Si usas `render.yaml`, Render puede tomar esta configuracion automaticamente.

## Rutas principales

- `/` para jugadores
- `/admin` para el panel admin
- `/present` para la pantalla de presentacion
- `/health` para chequeo de salud

## Donde cambiar preguntas

Edita [data/game-config.js](./data/game-config.js)

- `intelligences`: define nombres, colores y descripciones
- `scaleOptions`: define la escala visible del 1 al 5
- `assessmentGroups`: define cada inteligencia y sus afirmaciones

## Formato actual

La app ahora funciona como la hoja:

- Una afirmacion por pantalla
- Cada jugador responde del `1` al `5`
- El puntaje se suma por inteligencia
- El porcentaje final se calcula sobre el maximo posible de esa inteligencia

## Lo que ya viene cargado

- Inteligencia fisica y cenestesica
- Inteligencia musical
- Inteligencia linguistica

La estructura ya esta lista para que agreguen las otras inteligencias siguiendo el mismo formato.
