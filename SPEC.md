# SPEC.md — TinkuAula (MVP de Orquestación Físico-Digital Inversa)

> **Tinku** (del aymara *tinku*): encuentro, diálogo y articulación equilibrada entre dos planos complementarios. En **TinkuAula**, el plano físico manipulativo de la mesa escolar y el plano virtual 3D colectivo de la pizarra se acoplan en tiempo real sin interponer pantallas individuales frente a los estudiantes.

---

## 1. Visión y Paradigma Pedagógico (*Reverse Phygital*)

**TinkuAula** es una plataforma EdTech chilena diseñada para aulas desde **Educación Parvularia (NT1 Prekínder y NT2 Kínder)** hasta **4.° Básico** bajo el currículum oficial del **Ministerio de Educación de Chile (MINEDUC)**.

### Principios Rectores
1. **Cero Pantallas Individuales para Estudiantes:** Los niños y niñas trabajan en mesas colaborativas (`mesa_1` a `mesa_6`) con la **Bitácora Tinku** impresa, lápices y fichas manipulativas físicas con marcadores **ArUco 4×4**.
2. **Orquestación Colectiva en Tiempo Real:** El docente circula por el aula usando **TinkuTab** (hoy en un teléfono móvil; mañana en un terminal táctil dedicado **M5Stack TAB5 ESP32-P4** de 1280×720 px). Al escanear fichas físicas o emitir comandos de voz *Push-to-Talk*, transforma en menos de 1 segundo el **Proyector 3D Tinku** proyectado al frente de la sala.
3. **Accesibilidad Universal en Vivo (UDL / DUA):** Cuatro modos de presentación conmutables instantáneamente (`estandar`, `pictogramas`, `alto_contraste`, `lectura_facil`) combinados con síntesis de voz automática (`window.speechSynthesis` en `es-CL`) para apoyar a pre-lectores (NT1–1.° Básico) y estudiantes neurodivergentes.
4. **Privacidad por Diseño (Ética Escolar y Doctoral):** Cero reconocimiento facial, cero biometría, cero nombres, cero RUT. Toda traza de *Enactment* se vincula exclusivamente a identificadores anónimos de mesa (`mesa_1`..`mesa_6`), rol (`docente`, `sistema`) y códigos curriculares.
5. **Resiliencia Local-First:** Ante cortes de Wi-Fi escolar, la sincronización entre pestañas/dispositivos locales continúa operando mediante `BroadcastChannel` y `localStorage`, acumulando una cola transaccional que sincroniza automáticamente con **Cloudflare D1** al recuperar conectividad.

---

## 2. Arquitectura del Ecosistema

```mermaid
flowchart LR
    subgraph Aula["Aula Escolar (Plano Físico)"]
        BT["Bitácora Tinku\n(Hojas Carta/A4 + Fichas ArUco 4x4)"]
        M["Mesas 1 a 6\n(Manipulación Tangible)"]
        TT["TinkuTab PWA\n(Celular / M5Stack TAB5 1280x720)\nCámara ArUco + PTT + WakeLock"]
        P3D["Proyector 3D Tinku\n(Three.js WebGL + UDL + TTS es-CL)"]
    end

    subgraph Edge["Cloudflare Edge (Orquestación)"]
        W["Worker Orquestador\n(API REST + WebSocket Upgrade)"]
        DO["Durable Object: AulaRoom\n(SQLite + WebSocket Hibernation)"]
        D1["Cloudflare D1\n(Eventos Enactment & UDL Anónimos)"]
        R2["Cloudflare R2\n(Evidencias Anonimizadas / PDFs)"]
        AI["Workers AI\n(Interpretación de Voz Docente)"]
    end

    subgraph Investigacion["Gestión UTP e Investigación"]
        OBS["Observatorio Tinku\n(Analítica Multimodal + Exportación CSV)"]
    end

    BT --> M
    M -->|Escaneo ArUco 4x4| TT
    TT <-->|WebSocket / Local-First| W
    P3D <-->|WebSocket / BroadcastChannel| W
    W <--> DO
    DO --> D1
    W --> AI
    W --> R2
    OBS <-->|REST + WS + CSV| W
```

---

## 3. Estructura del Monorepo (`pnpm` Workspaces + TypeScript Estricto)

| Paquete / App | Ruta | Puerto Dev | Rol en el Ecosistema |
| :--- | :--- | :---: | :--- |
| `@tinkuaula/shared-schemas` | `packages/shared-schemas` | — | Contratos Zod, catálogo curricular completo MINEDUC (NT1–4°B), diccionario ArUco 4×4 (`DICT_4X4_50`), motor local-first y tipos compartidos. |
| `@tinkuaula/orquestador` | `workers/orquestador` | `8787` | Cloudflare Worker + Durable Object (`AulaRoom` SQLite + WebSocket Hibernation) + D1 + R2 + Workers AI. |
| `@tinkuaula/proyector-3d` | `apps/proyector-3d` | `5173` | Pizarra virtual proyectada en Three.js con 6 escenarios 3D reactivos, 4 modos UDL/DUA en vivo y TTS `es-CL`. |
| `@tinkuaula/tinkutab` | `apps/tinkutab` | `5174` | PWA docente 1280×720 (M5Stack TAB5 / móvil) con visión ArUco 4×4 en navegador, Push-to-Talk, Wake Lock y cola offline. |
| `@tinkuaula/observatorio-utp` | `apps/observatorio-utp` | `5175` | Panel UTP e investigación doctoral: tiempos UDL, equidad por mesa, línea de tiempo y exportación CSV. |
| `@tinkuaula/bitacora-tinku` | `material-fisico/bitacora-tinku` | `5176` | Generador web/PDF imprimible en Carta chilena y A4 con marcadores ArUco 4×4 vectoriales y fichas recortables. |

---

## 4. Cobertura Curricular Integral (MINEDUC Chile)

### 4.1 Educación Parvularia (NT1 Prekínder y NT2 Kínder — BCEP)
- **Ámbito: Desarrollo Personal y Social**
  - `identidad_autonomia` — Identidad y Autonomía
  - `convivencia_ciudadania` — Convivencia y Ciudadanía
  - `corporalidad_movimiento` — Corporalidad y Movimiento
- **Ámbito: Comunicación Integral**
  - `lenguaje_verbal` — Lenguaje Verbal
  - `lenguajes_artisticos` — Lenguajes Artísticos
- **Ámbito: Interacción y Comprensión del Entorno**
  - `exploracion_entorno_natural` — Exploración del Entorno Natural
  - `comprension_entorno_sociocultural` — Comprensión del Entorno Sociocultural
  - `pensamiento_matematico` — Pensamiento Matemático

### 4.2 Educación Básica (1.° a 4.° Básico — Bases Curriculares)
1. `lenguaje_comunicacion` — Lenguaje y Comunicación
2. `matematica` — Matemática
3. `ciencias_naturales` — Ciencias Naturales
4. `historia_geografia` — Historia, Geografía y Ciencias Sociales
5. `artes_visuales` — Artes Visuales
6. `musica` — Música
7. `tecnologia` — Tecnología
8. `orientacion` — Orientación
9. `educacion_fisica` — Educación Física y Salud
10. `ingles` — Inglés

---

## 5. Contratos de Tiempo Real y Resiliencia Local-First

### 5.1 Protocolo de Mensajes (`RealtimeEnvelope`)
Todos los mensajes se validan con Zod en el origen y en el Durable Object:
- `SESSION_STATE`: estado autoritativo de la sala (`salaId`, `missionId`, `udlMode`, `ttsEnabled`, `tables`, `sceneProgress`, `activeHint`, `paused`, `udlDurationsMs`).
- `MISSION_SELECTED`: cambio de misión curricular (nivel, núcleo/asignatura, escena 3D y mazo ArUco).
- `UDL_MODE_CHANGED`: conmutación instantánea de accesibilidad (`estandar` | `pictogramas` | `alto_contraste` | `lectura_facil`) con registro de duración del modo anterior.
- `MARKER_DETECTED`: lectura física ArUco 4×4 (`markerId`, `mesaId`, `rotationDeg`, `confidence`, `source: 'camera' | 'simulator'`).
- `VOICE_COMMAND`: transcripción docente *Push-to-Talk* resuelta a una intención estructurada.
- `SCENE_ACTION`: acciones pedagógicas (`toggle_pause`, `trigger_hint`, `read_prompt`, `reset_scene`, `celebrate`).
- `ENACTMENT_BATCH_SYNC`: lote de eventos registrados offline para persistencia idempotente en D1.

### 5.2 Pipeline de Visión ArUco 4×4 (Sin Dependencia Obligatoria de Red)
- Diccionario compartido `DICT_4X4_50` (IDs `0..31`) en `@tinkuaula/shared-schemas`.
- Cada marcador usa una matriz 6×6 (borde negro de 1 celda + carga útil interior 4×4 con distancia de Hamming verificada y detección invariante a rotaciones de 0°, 90°, 180° y 270°).
- `TinkuTab` ejecuta un detector puro en Canvas/ImageData en navegador (100% funcional offline y en ESP32-P4/móvil de gama media), con capacidad de activar OpenCV.js cuando está presente en el entorno.

---

## 6. Privacidad, Ética Escolar y Persistencia en D1

- **Validación Anti-PII:** Ningún contrato Zod ni columna SQL acepta nombres de estudiantes, RUT, correos, rostros ni vectores biométricos. El esquema rechaza cualquier intento de envío de campos no permitidos (`.strict()`).
- **Tablas D1 (`workers/orquestador/migrations/0001_init.sql`):**
  - `sessions`: sesiones anónimas por `sala_id`, `nivel`, `asignatura_id`, `mission_id`.
  - `enactment_events`: eventos pedagógicos con `mesa_id` (`mesa_1`..`mesa_6`), `evento_tipo`, `udl_modo`, `marker_id`, `latencia_ms`, `payload_json`.
  - `udl_transitions`: tramos de permanencia por modo UDL (`from_mode`, `to_mode`, `duration_ms`) para análisis de accesibilidad en vivo.
  - `artifacts_meta`: metadatos de evidencias anónimas almacenadas en R2.

---

## 7. Guía Rápida de Ejecución Local

```bash
# 1. Instalar dependencias del monorepo
pnpm install

# 2. Aplicar migraciones locales de D1
pnpm --filter @tinkuaula/orquestador db:migrate:local

# 3. Levantar el Worker orquestador (puerto 8787)
pnpm dev:worker

# 4. En terminales paralelas, levantar las aplicaciones
pnpm dev:proyector     # http://localhost:5173
pnpm dev:tinkutab      # http://localhost:5174
pnpm dev:observatorio  # http://localhost:5175
pnpm dev:bitacora      # http://localhost:5176
```

> **Modo Demo Offline Instantáneo:** Incluso sin levantar el Worker, abrir `Proyector 3D`, `TinkuTab` y `Observatorio` en el mismo navegador sincroniza en tiempo real vía `BroadcastChannel` + `localStorage` para demostraciones escolares sin internet.
