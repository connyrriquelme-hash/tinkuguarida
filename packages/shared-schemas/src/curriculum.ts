export type NivelEducativo = "NT1" | "NT2" | "1B" | "2B" | "3B" | "4B";
export type EtapaEducativa = "parvularia" | "basica";

export type AmbitoParvulariaId =
  | "desarrollo_personal_social"
  | "comunicacion_integral"
  | "interaccion_comprension_entorno";

export type NucleoParvulariaId =
  | "identidad_autonomia"
  | "convivencia_ciudadania"
  | "corporalidad_movimiento"
  | "lenguaje_verbal"
  | "lenguajes_artisticos"
  | "exploracion_entorno_natural"
  | "comprension_entorno_sociocultural"
  | "pensamiento_matematico";

export type AsignaturaBasicaId =
  | "lenguaje_comunicacion"
  | "matematica"
  | "ciencias_naturales"
  | "historia_geografia"
  | "artes_visuales"
  | "musica"
  | "tecnologia"
  | "orientacion"
  | "educacion_fisica"
  | "ingles";

export type AreaCurricularId = NucleoParvulariaId | AsignaturaBasicaId;

export type SceneType =
  | "bioma_ecosistema"
  | "laboratorio_numerico"
  | "teatro_cuentos"
  | "mapa_chile_pueblos"
  | "taller_arte_musica"
  | "cuerpo_movimiento";

export interface NivelMetadata {
  id: NivelEducativo;
  nombre: string;
  etiquetaCorta: string;
  etapa: EtapaEducativa;
  edadAproximada: string;
  apoyoPreLector: boolean;
  modoUdlSugerido: "estandar" | "pictogramas" | "lectura_facil";
}

export interface AreaCurricular {
  id: AreaCurricularId;
  nombre: string;
  etapa: EtapaEducativa;
  ambitoId?: AmbitoParvulariaId;
  ambitoNombre?: string;
  colorHex: string;
  icono: string;
  sceneType: SceneType;
}

export interface PictogramaPaso {
  icono: string;
  etiqueta: string;
}

export interface FichaManipulativa {
  markerId: number;
  etiqueta: string;
  icono: string;
  categoria: string;
  valorNumerico: number;
  efecto3D: string;
  colorHex: string;
}

export interface MisionPedagogica {
  id: string;
  titulo: string;
  niveles: NivelEducativo[];
  areaId: AreaCurricularId;
  oaCodigo: string;
  oaDescripcion: string;
  sceneType: SceneType;
  consignaEstandar: string;
  consignaLecturaFacil: string[];
  pictogramas: PictogramaPaso[];
  pistaUdl: string;
  fichas: FichaManipulativa[];
}

export const NIVELES_EDUCATIVOS: readonly NivelMetadata[] = [
  {
    id: "NT1",
    nombre: "NT1 · Prekínder",
    etiquetaCorta: "Prekínder",
    etapa: "parvularia",
    edadAproximada: "4–5 años",
    apoyoPreLector: true,
    modoUdlSugerido: "pictogramas",
  },
  {
    id: "NT2",
    nombre: "NT2 · Kínder",
    etiquetaCorta: "Kínder",
    etapa: "parvularia",
    edadAproximada: "5–6 años",
    apoyoPreLector: true,
    modoUdlSugerido: "pictogramas",
  },
  {
    id: "1B",
    nombre: "1.° Básico",
    etiquetaCorta: "1.° B",
    etapa: "basica",
    edadAproximada: "6–7 años",
    apoyoPreLector: true,
    modoUdlSugerido: "lectura_facil",
  },
  {
    id: "2B",
    nombre: "2.° Básico",
    etiquetaCorta: "2.° B",
    etapa: "basica",
    edadAproximada: "7–8 años",
    apoyoPreLector: false,
    modoUdlSugerido: "estandar",
  },
  {
    id: "3B",
    nombre: "3.° Básico",
    etiquetaCorta: "3.° B",
    etapa: "basica",
    edadAproximada: "8–9 años",
    apoyoPreLector: false,
    modoUdlSugerido: "estandar",
  },
  {
    id: "4B",
    nombre: "4.° Básico",
    etiquetaCorta: "4.° B",
    etapa: "basica",
    edadAproximada: "9–10 años",
    apoyoPreLector: false,
    modoUdlSugerido: "estandar",
  },
];

export const AMBITOS_PARVULARIA: readonly {
  id: AmbitoParvulariaId;
  nombre: string;
  nucleos: readonly NucleoParvulariaId[];
}[] = [
  {
    id: "desarrollo_personal_social",
    nombre: "Desarrollo Personal y Social",
    nucleos: ["identidad_autonomia", "convivencia_ciudadania", "corporalidad_movimiento"],
  },
  {
    id: "comunicacion_integral",
    nombre: "Comunicación Integral",
    nucleos: ["lenguaje_verbal", "lenguajes_artisticos"],
  },
  {
    id: "interaccion_comprension_entorno",
    nombre: "Interacción y Comprensión del Entorno",
    nucleos: [
      "exploracion_entorno_natural",
      "comprension_entorno_sociocultural",
      "pensamiento_matematico",
    ],
  },
];

export const AREAS_CURRICULARES: readonly AreaCurricular[] = [
  // Educación Parvularia (BCEP — 3 Ámbitos, 8 Núcleos)
  {
    id: "identidad_autonomia",
    nombre: "Identidad y Autonomía",
    etapa: "parvularia",
    ambitoId: "desarrollo_personal_social",
    ambitoNombre: "Desarrollo Personal y Social",
    colorHex: "#F59E0B",
    icono: "💛",
    sceneType: "cuerpo_movimiento",
  },
  {
    id: "convivencia_ciudadania",
    nombre: "Convivencia y Ciudadanía",
    etapa: "parvularia",
    ambitoId: "desarrollo_personal_social",
    ambitoNombre: "Desarrollo Personal y Social",
    colorHex: "#10B981",
    icono: "🤝",
    sceneType: "mapa_chile_pueblos",
  },
  {
    id: "corporalidad_movimiento",
    nombre: "Corporalidad y Movimiento",
    etapa: "parvularia",
    ambitoId: "desarrollo_personal_social",
    ambitoNombre: "Desarrollo Personal y Social",
    colorHex: "#EF4444",
    icono: "🤸",
    sceneType: "cuerpo_movimiento",
  },
  {
    id: "lenguaje_verbal",
    nombre: "Lenguaje Verbal",
    etapa: "parvularia",
    ambitoId: "comunicacion_integral",
    ambitoNombre: "Comunicación Integral",
    colorHex: "#8B5CF6",
    icono: "📖",
    sceneType: "teatro_cuentos",
  },
  {
    id: "lenguajes_artisticos",
    nombre: "Lenguajes Artísticos",
    etapa: "parvularia",
    ambitoId: "comunicacion_integral",
    ambitoNombre: "Comunicación Integral",
    colorHex: "#EC4899",
    icono: "🎨",
    sceneType: "taller_arte_musica",
  },
  {
    id: "exploracion_entorno_natural",
    nombre: "Exploración del Entorno Natural",
    etapa: "parvularia",
    ambitoId: "interaccion_comprension_entorno",
    ambitoNombre: "Interacción y Comprensión del Entorno",
    colorHex: "#22C55E",
    icono: "🌿",
    sceneType: "bioma_ecosistema",
  },
  {
    id: "comprension_entorno_sociocultural",
    nombre: "Comprensión del Entorno Sociocultural",
    etapa: "parvularia",
    ambitoId: "interaccion_comprension_entorno",
    ambitoNombre: "Interacción y Comprensión del Entorno",
    colorHex: "#D97706",
    icono: "🏔️",
    sceneType: "mapa_chile_pueblos",
  },
  {
    id: "pensamiento_matematico",
    nombre: "Pensamiento Matemático",
    etapa: "parvularia",
    ambitoId: "interaccion_comprension_entorno",
    ambitoNombre: "Interacción y Comprensión del Entorno",
    colorHex: "#3B82F6",
    icono: "🔷",
    sceneType: "laboratorio_numerico",
  },

  // Educación Básica (1.° a 4.° Básico — 10 Asignaturas MINEDUC)
  {
    id: "lenguaje_comunicacion",
    nombre: "Lenguaje y Comunicación",
    etapa: "basica",
    colorHex: "#7C3AED",
    icono: "✍️",
    sceneType: "teatro_cuentos",
  },
  {
    id: "matematica",
    nombre: "Matemática",
    etapa: "basica",
    colorHex: "#2563EB",
    icono: "📐",
    sceneType: "laboratorio_numerico",
  },
  {
    id: "ciencias_naturales",
    nombre: "Ciencias Naturales",
    etapa: "basica",
    colorHex: "#16A34A",
    icono: "🌱",
    sceneType: "bioma_ecosistema",
  },
  {
    id: "historia_geografia",
    nombre: "Historia, Geografía y Ciencias Sociales",
    etapa: "basica",
    colorHex: "#B45309",
    icono: "🧭",
    sceneType: "mapa_chile_pueblos",
  },
  {
    id: "artes_visuales",
    nombre: "Artes Visuales",
    etapa: "basica",
    colorHex: "#DB2777",
    icono: "🖌️",
    sceneType: "taller_arte_musica",
  },
  {
    id: "musica",
    nombre: "Música",
    etapa: "basica",
    colorHex: "#0EA5E9",
    icono: "🎵",
    sceneType: "taller_arte_musica",
  },
  {
    id: "tecnologia",
    nombre: "Tecnología",
    etapa: "basica",
    colorHex: "#4F46E5",
    icono: "⚙️",
    sceneType: "taller_arte_musica",
  },
  {
    id: "orientacion",
    nombre: "Orientación",
    etapa: "basica",
    colorHex: "#F97316",
    icono: "🌟",
    sceneType: "cuerpo_movimiento",
  },
  {
    id: "educacion_fisica",
    nombre: "Educación Física y Salud",
    etapa: "basica",
    colorHex: "#DC2626",
    icono: "🏃",
    sceneType: "cuerpo_movimiento",
  },
  {
    id: "ingles",
    nombre: "Inglés",
    etapa: "basica",
    colorHex: "#0891B2",
    icono: "🗣️",
    sceneType: "teatro_cuentos",
  },
];

export const MISIONES_PEDAGOGICAS: readonly MisionPedagogica[] = [
  {
    id: "parv-entorno-bosque",
    titulo: "Cuidamos el Bosque Nativo de Chile",
    niveles: ["NT1", "NT2"],
    areaId: "exploracion_entorno_natural",
    oaCodigo: "BCEP · OAT / OA 7 (NT)",
    oaDescripcion: "Describir semejanzas y diferencias respecto a características, necesidades básicas y cambios en seres vivos y su entorno.",
    sceneType: "bioma_ecosistema",
    consignaEstandar: "Cada mesa elige una ficha de elemento natural en su Bitácora Tinku para ayudar a que crezca nuestro bosque chileno en la pizarra.",
    consignaLecturaFacil: [
      "1. Mira las fichas sobre tu mesa.",
      "2. Elige qué necesita el bosque hoy.",
      "3. Muestra tu ficha a la profe para despertar el bosque 3D.",
    ],
    pictogramas: [
      { icono: "👀", etiqueta: "Mirar fichas" },
      { icono: "💧", etiqueta: "Dar agua y sol" },
      { icono: "🌲", etiqueta: "Crece el bosque" },
      { icono: "🤝", etiqueta: "Trabajo en mesa" },
    ],
    pistaUdl: "Pista: Las araucarias y el pudú necesitan agua limpia, sol y tierra cuidada para florecer.",
    fichas: [
      { markerId: 0, etiqueta: "Agua de Cordillera", icono: "💧", categoria: "elemento", valorNumerico: 15, efecto3D: "lluvia_suave", colorHex: "#0EA5E9" },
      { markerId: 1, etiqueta: "Luz de Sol", icono: "☀️", categoria: "elemento", valorNumerico: 15, efecto3D: "sol_calido", colorHex: "#F59E0B" },
      { markerId: 2, etiqueta: "Semilla de Araucaria", icono: "🌲", categoria: "flora", valorNumerico: 20, efecto3D: "plantar_arbol", colorHex: "#16A34A" },
      { markerId: 3, etiqueta: "Abeja Polinizadora", icono: "🐝", categoria: "fauna", valorNumerico: 15, efecto3D: "polinizar", colorHex: "#EAB308" },
      { markerId: 4, etiqueta: "Tierra Fértil", icono: "🪴", categoria: "elemento", valorNumerico: 15, efecto3D: "nutrir_suelo", colorHex: "#92400E" },
      { markerId: 5, etiqueta: "Refugio del Pudú", icono: "🦌", categoria: "fauna", valorNumerico: 20, efecto3D: "activar_fauna", colorHex: "#10B981" },
    ],
  },
  {
    id: "parv-mat-patrones",
    titulo: "Puente de Patrones y Cantidades",
    niveles: ["NT1", "NT2"],
    areaId: "pensamiento_matematico",
    oaCodigo: "BCEP · OA 1 y OA 6 (NT)",
    oaDescripcion: "Crear patrones sonoros, visuales y corporales; emplear los números para contar, identificar y cuantificar hasta 20.",
    sceneType: "laboratorio_numerico",
    consignaEstandar: "Ordenen sus fichas numéricas en la mesa y aporten bloques concretos para equilibrar la balanza del curso.",
    consignaLecturaFacil: [
      "1. Cuenta los puntos de tu ficha.",
      "2. Arma el grupo con tu mesa.",
      "3. Suma tus bloques a la balanza mágica.",
    ],
    pictogramas: [
      { icono: "🔢", etiqueta: "Contar" },
      { icono: "🟦", etiqueta: "Elegir bloque" },
      { icono: "⚖️", etiqueta: "Equilibrar" },
      { icono: "🎉", etiqueta: "Logro grupal" },
    ],
    pistaUdl: "Pista: Cuenten juntos en voz alta tocando cada punto dibujado en la Bitácora Tinku.",
    fichas: [
      { markerId: 6, etiqueta: "1 Unidad", icono: "1️⃣", categoria: "numero", valorNumerico: 1, efecto3D: "bloque_1", colorHex: "#3B82F6" },
      { markerId: 7, etiqueta: "2 Unidades", icono: "2️⃣", categoria: "numero", valorNumerico: 2, efecto3D: "bloque_2", colorHex: "#6366F1" },
      { markerId: 8, etiqueta: "5 Unidades", icono: "5️⃣", categoria: "numero", valorNumerico: 5, efecto3D: "bloque_5", colorHex: "#8B5CF6" },
      { markerId: 9, etiqueta: "10 · Decena", icono: "🔟", categoria: "decena", valorNumerico: 10, efecto3D: "torre_10", colorHex: "#2563EB" },
      { markerId: 10, etiqueta: "Patrón Círculo", icono: "🟣", categoria: "patron", valorNumerico: 3, efecto3D: "esfera_patron", colorHex: "#A855F7" },
      { markerId: 11, etiqueta: "Patrón Triángulo", icono: "🔺", categoria: "patron", valorNumerico: 3, efecto3D: "piramide_patron", colorHex: "#EC4899" },
    ],
  },
  {
    id: "parv-leng-cuentos",
    titulo: "Teatro Vivo de Sonidos y Cuentos",
    niveles: ["NT1", "NT2"],
    areaId: "lenguaje_verbal",
    oaCodigo: "BCEP · OA 3 y OA 6 (NT)",
    oaDescripcion: "Descubrir en contextos lúdicos atributos fonológicos de palabras conocidas y comprender contenidos de textos escuchados.",
    sceneType: "teatro_cuentos",
    consignaEstandar: "Cada mesa escoge un personaje o sonido inicial en su cuaderno para construir en conjunto el cuento proyectado en el escenario 3D.",
    consignaLecturaFacil: [
      "1. Escucha el inicio del cuento.",
      "2. Elige un personaje en tu mesa.",
      "3. Escanea tu ficha para verlo aparecer.",
    ],
    pictogramas: [
      { icono: "👂", etiqueta: "Escuchar" },
      { icono: "🦊", etiqueta: "Elegir personaje" },
      { icono: "🗣️", etiqueta: "Decir sílabas" },
      { icono: "📖", etiqueta: "Crear cuento" },
    ],
    pistaUdl: "Pista: Aplaude las sílabas del nombre de tu personaje antes de mostrar la ficha.",
    fichas: [
      { markerId: 12, etiqueta: "Zorro Culpeo", icono: "🦊", categoria: "personaje", valorNumerico: 15, efecto3D: "actor_zorro", colorHex: "#EA580C" },
      { markerId: 13, etiqueta: "Cóndor Andino", icono: "🦅", categoria: "personaje", valorNumerico: 15, efecto3D: "actor_condor", colorHex: "#475569" },
      { markerId: 14, etiqueta: "Vocal A · Árbol", icono: "🅰️", categoria: "fonema", valorNumerico: 15, efecto3D: "letra_brillante", colorHex: "#8B5CF6" },
      { markerId: 15, etiqueta: "Vocal E · Estrella", icono: "⭐", categoria: "fonema", valorNumerico: 15, efecto3D: "estrella_cuento", colorHex: "#F59E0B" },
      { markerId: 16, etiqueta: "Nube de Lluvia", icono: "🌧️", categoria: "escena", valorNumerico: 20, efecto3D: "cambio_clima", colorHex: "#0284C7" },
      { markerId: 17, etiqueta: "Final Feliz", icono: "🌈", categoria: "cierre", valorNumerico: 20, efecto3D: "arcoiris_final", colorHex: "#EC4899" },
    ],
  },
  {
    id: "parv-identidad-emociones",
    titulo: "Rueda de Emociones y Respiración",
    niveles: ["NT1", "NT2"],
    areaId: "identidad_autonomia",
    oaCodigo: "BCEP · OA 1 y OA 4 (NT)",
    oaDescripcion: "Comunicar a los demás emociones y sentimientos y expresar sus emociones autorregulándose progresivamente.",
    sceneType: "cuerpo_movimiento",
    consignaEstandar: "Conversen en la mesa cómo se sienten hoy y elijan una ficha de emoción o calma para iluminar la plaza del bienestar.",
    consignaLecturaFacil: [
      "1. Respira lento con la esfera.",
      "2. Nombra cómo se siente tu mesa.",
      "3. Muestra la ficha de emoción o calma.",
    ],
    pictogramas: [
      { icono: "🌬️", etiqueta: "Respirar" },
      { icono: "💛", etiqueta: "Sentir" },
      { icono: "🗣️", etiqueta: "Compartir" },
      { icono: "🌈", etiqueta: "Calma" },
    ],
    pistaUdl: "Pista: Inhala cuando la esfera crece y exhala suave cuando se encoge.",
    fichas: [
      { markerId: 18, etiqueta: "Alegría", icono: "😊", categoria: "emocion", valorNumerico: 20, efecto3D: "aura_alegria", colorHex: "#FACC15" },
      { markerId: 19, etiqueta: "Calma", icono: "😌", categoria: "regulacion", valorNumerico: 20, efecto3D: "respiracion_azul", colorHex: "#38BDF8" },
      { markerId: 20, etiqueta: "Curiosidad", icono: "🤔", categoria: "emocion", valorNumerico: 15, efecto3D: "chispas_ideas", colorHex: "#A855F7" },
      { markerId: 21, etiqueta: "Abrazo Grupal", icono: "🤗", categoria: "vinculo", valorNumerico: 20, efecto3D: "pulso_calido", colorHex: "#FB923C" },
      { markerId: 22, etiqueta: "Pausa Agua", icono: "🥤", categoria: "autocuidado", valorNumerico: 15, efecto3D: "onda_fresca", colorHex: "#14B8A6" },
      { markerId: 23, etiqueta: "Valentía", icono: "🦁", categoria: "emocion", valorNumerico: 15, efecto3D: "escudo_luz", colorHex: "#F97316" },
    ],
  },
  {
    id: "parv-convivencia-acuerdos",
    titulo: "Puentes de Buena Convivencia",
    niveles: ["NT1", "NT2"],
    areaId: "convivencia_ciudadania",
    oaCodigo: "BCEP · OA 1 y OA 5 (NT)",
    oaDescripcion: "Participar en actividades y juegos colaborativos aplicando estrategias pacíficas para la resolución de conflictos.",
    sceneType: "mapa_chile_pueblos",
    consignaEstandar: "Cada mesa aporta un acuerdo de convivencia desde su Bitácora Tinku para tender puentes entre las comunidades del mapa.",
    consignaLecturaFacil: [
      "1. Conversa un acuerdo con tu mesa.",
      "2. Elige la ficha del buen trato.",
      "3. Construye un puente en la pizarra.",
    ],
    pictogramas: [
      { icono: "🤝", etiqueta: "Acuerdo" },
      { icono: "👂", etiqueta: "Escuchar turnos" },
      { icono: "🌉", etiqueta: "Unir mesas" },
      { icono: "🌟", etiqueta: "Comunidad" },
    ],
    pistaUdl: "Pista: Pregunta en tu mesa quién quiere hablar primero y quién ayuda a mostrar la ficha.",
    fichas: [
      { markerId: 24, etiqueta: "Escuchar con Respeto", icono: "👂", categoria: "acuerdo", valorNumerico: 20, efecto3D: "puente_norte", colorHex: "#10B981" },
      { markerId: 25, etiqueta: "Compartir Materiales", icono: "🖍️", categoria: "acuerdo", valorNumerico: 20, efecto3D: "puente_centro", colorHex: "#3B82F6" },
      { markerId: 26, etiqueta: "Esperar mi Turno", icono: "⏳", categoria: "acuerdo", valorNumerico: 15, efecto3D: "faro_calma", colorHex: "#F59E0B" },
      { markerId: 27, etiqueta: "Ayudar a Otros", icono: "🫶", categoria: "acuerdo", valorNumerico: 20, efecto3D: "puente_sur", colorHex: "#EC4899" },
      { markerId: 28, etiqueta: "Cuidar la Sala", icono: "🧹", categoria: "acuerdo", valorNumerico: 15, efecto3D: "plaza_limpia", colorHex: "#22C55E" },
      { markerId: 29, etiqueta: "Celebrar Logros", icono: "🎊", categoria: "acuerdo", valorNumerico: 20, efecto3D: "fiesta_comunal", colorHex: "#8B5CF6" },
    ],
  },
  {
    id: "parv-corporalidad-circuito",
    titulo: "Circuito Motor de la Plaza",
    niveles: ["NT1", "NT2"],
    areaId: "corporalidad_movimiento",
    oaCodigo: "BCEP · OA 6 y OA 7 (NT)",
    oaDescripcion: "Coordinar con precisión y eficiencia habilidades psicomotrices finas y gruesas en desafíos lúdicos.",
    sceneType: "cuerpo_movimiento",
    consignaEstandar: "Imiten en grupo el movimiento de la ficha seleccionada y actívenlo en el circuito 3D colectivo.",
    consignaLecturaFacil: [
      "1. Mira el dibujo del movimiento.",
      "2. Haz el movimiento con tu cuerpo.",
      "3. Activa la estación en la pizarra.",
    ],
    pictogramas: [
      { icono: "🤸", etiqueta: "Moverse" },
      { icono: "⚖️", etiqueta: "Equilibrio" },
      { icono: "🌬️", etiqueta: "Respirar" },
      { icono: "⭐", etiqueta: "Estación lista" },
    ],
    pistaUdl: "Pista: Mantén espacio seguro alrededor de tu silla antes de estirarte o saltar.",
    fichas: [
      { markerId: 0, etiqueta: "Salto de Rana", icono: "🐸", categoria: "movimiento", valorNumerico: 20, efecto3D: "estacion_salto", colorHex: "#22C55E" },
      { markerId: 1, etiqueta: "Equilibrio Flamenco", icono: "🦩", categoria: "equilibrio", valorNumerico: 20, efecto3D: "estacion_equilibrio", colorHex: "#EC4899" },
      { markerId: 2, etiqueta: "Estiramiento Cóndor", icono: "🦅", categoria: "flexibilidad", valorNumerico: 15, efecto3D: "estacion_alas", colorHex: "#3B82F6" },
      { markerId: 3, etiqueta: "Giro Suave", icono: "🌀", categoria: "coordinacion", valorNumerico: 15, efecto3D: "estacion_giro", colorHex: "#8B5CF6" },
      { markerId: 4, etiqueta: "Marcha Rítmica", icono: "🥁", categoria: "ritmo", valorNumerico: 15, efecto3D: "estacion_marcha", colorHex: "#F59E0B" },
      { markerId: 5, etiqueta: "Vuelta a la Calma", icono: "🧘", categoria: "calma", valorNumerico: 20, efecto3D: "respiracion_azul", colorHex: "#0EA5E9" },
    ],
  },
  {
    id: "parv-artes-taller",
    titulo: "Taller de Colores y Sonidos Andinos",
    niveles: ["NT1", "NT2"],
    areaId: "lenguajes_artisticos",
    oaCodigo: "BCEP · OA 4 y OA 5 (NT)",
    oaDescripcion: "Expresar corporalmente y plásticamente sensaciones, emociones e ideas a partir de la exploración de colores, formas y sonidos.",
    sceneType: "taller_arte_musica",
    consignaEstandar: "Combinen colores, texturas e instrumentos en su Bitácora Tinku para esculpir una obra colectiva luminosa en 3D.",
    consignaLecturaFacil: [
      "1. Dibuja una forma en tu hoja.",
      "2. Elige un color o sonido.",
      "3. Súmalo a la escultura del curso.",
    ],
    pictogramas: [
      { icono: "🎨", etiqueta: "Pintar" },
      { icono: "🎵", etiqueta: "Sonar" },
      { icono: "✨", etiqueta: "Crear escultura" },
      { icono: "👏", etiqueta: "Apreciar" },
    ],
    pistaUdl: "Pista: Observa cómo cambia la forma en la pizarra cuando dos mesas mezclan colores distintos.",
    fichas: [
      { markerId: 6, etiqueta: "Azul Pacífico", icono: "🔵", categoria: "color", valorNumerico: 15, efecto3D: "forma_azul", colorHex: "#2563EB" },
      { markerId: 7, etiqueta: "Rojo Copihue", icono: "🔴", categoria: "color", valorNumerico: 15, efecto3D: "forma_roja", colorHex: "#DC2626" },
      { markerId: 8, etiqueta: "Amarillo Sol", icono: "🟡", categoria: "color", valorNumerico: 15, efecto3D: "forma_amarilla", colorHex: "#EAB308" },
      { markerId: 9, etiqueta: "Pulso Kultrún", icono: "🥁", categoria: "sonido", valorNumerico: 20, efecto3D: "onda_tambor", colorHex: "#92400E" },
      { markerId: 10, etiqueta: "Flauta Zampoña", icono: "🪈", categoria: "sonido", valorNumerico: 20, efecto3D: "onda_viento", colorHex: "#14B8A6" },
      { markerId: 11, etiqueta: "Espiral Textil", icono: "🧶", categoria: "forma", valorNumerico: 20, efecto3D: "escultura_espiral", colorHex: "#EC4899" },
    ],
  },
  {
    id: "parv-sociocultural-oficios",
    titulo: "Nuestro Barrio y Oficios de Chile",
    niveles: ["NT1", "NT2"],
    areaId: "comprension_entorno_sociocultural",
    oaCodigo: "BCEP · OA 2 y OA 5 (NT)",
    oaDescripcion: "Apreciar diversas formas de vida de comunidades del país, oficios e instituciones significativas de su entorno.",
    sceneType: "mapa_chile_pueblos",
    consignaEstandar: "Cada mesa ubica un lugar u oficio comunitario de su barrio para dar vida al mapa interactivo de nuestra comunidad.",
    consignaLecturaFacil: [
      "1. Mira los oficios de tu hoja.",
      "2. Conversa cómo ayudan al barrio.",
      "3. Coloca la ficha en el mapa 3D.",
    ],
    pictogramas: [
      { icono: "🏘️", etiqueta: "Mi barrio" },
      { icono: "🚒", etiqueta: "Oficios" },
      { icono: "🗺️", etiqueta: "Ubicar" },
      { icono: "🤝", etiqueta: "Cuidar juntos" },
    ],
    pistaUdl: "Pista: Recuerda quiénes trabajan cerca de tu escuela para cuidar a la comunidad.",
    fichas: [
      { markerId: 12, etiqueta: "Bomberos", icono: "🚒", categoria: "oficio", valorNumerico: 20, efecto3D: "hito_bomberos", colorHex: "#DC2626" },
      { markerId: 13, etiqueta: "Feria Libre", icono: "🥬", categoria: "comunidad", valorNumerico: 15, efecto3D: "hito_feria", colorHex: "#16A34A" },
      { markerId: 14, etiqueta: "Biblioteca", icono: "📚", categoria: "comunidad", valorNumerico: 15, efecto3D: "hito_biblioteca", colorHex: "#7C3AED" },
      { markerId: 15, etiqueta: "CESFAM Salud", icono: "🏥", categoria: "comunidad", valorNumerico: 20, efecto3D: "hito_salud", colorHex: "#0EA5E9" },
      { markerId: 16, etiqueta: "Artesanía Local", icono: "🏺", categoria: "cultura", valorNumerico: 15, efecto3D: "hito_artesania", colorHex: "#D97706" },
      { markerId: 17, etiqueta: "Plaza del Barrio", icono: "🌳", categoria: "comunidad", valorNumerico: 15, efecto3D: "hito_plaza", colorHex: "#10B981" },
    ],
  },

  // Educación Básica (1.° a 4.° Básico — 10 Asignaturas MINEDUC)
  {
    id: "basica-mat-valor-posicional",
    titulo: "Laboratorio de Valor Posicional y Balanza",
    niveles: ["1B", "2B", "3B", "4B"],
    areaId: "matematica",
    oaCodigo: "MINEDUC · MA01–MA04 OA 5 / OA 6",
    oaDescripcion: "Componer y descomponer números naturales en unidades, decenas y centenas utilizando material concreto, pictórico y simbólico (COPISI).",
    sceneType: "laboratorio_numerico",
    consignaEstandar: "Representen en su Bitácora Tinku la descomposición numérica y escaneen sus fichas de unidades, decenas o centenas para construir el número objetivo en 3D.",
    consignaLecturaFacil: [
      "1. Lee el número meta en la pizarra.",
      "2. Separa en centenas, decenas y unidades.",
      "3. Escanea la ficha de tu mesa para sumar bloques.",
    ],
    pictogramas: [
      { icono: "🎯", etiqueta: "Número meta" },
      { icono: "🧱", etiqueta: "Unidades / Decenas" },
      { icono: "⚖️", etiqueta: "Comprobar" },
      { icono: "✅", etiqueta: "Equilibrio" },
    ],
    pistaUdl: "Pista COPISI: 10 bloques pequeños (unidades) se canjean por 1 barra (decena).",
    fichas: [
      { markerId: 0, etiqueta: "+1 Unidad", icono: "🟦", categoria: "unidad", valorNumerico: 1, efecto3D: "bloque_1", colorHex: "#60A5FA" },
      { markerId: 1, etiqueta: "+5 Unidades", icono: "🔹", categoria: "unidad", valorNumerico: 5, efecto3D: "bloque_5", colorHex: "#3B82F6" },
      { markerId: 2, etiqueta: "+10 Decena", icono: "📏", categoria: "decena", valorNumerico: 10, efecto3D: "torre_10", colorHex: "#2563EB" },
      { markerId: 3, etiqueta: "+20 Dos Decenas", icono: "🪜", categoria: "decena", valorNumerico: 20, efecto3D: "torre_20", colorHex: "#4F46E5" },
      { markerId: 4, etiqueta: "+50 Media Centena", icono: "🧱", categoria: "centena", valorNumerico: 50, efecto3D: "placa_50", colorHex: "#7C3AED" },
      { markerId: 5, etiqueta: "+100 Centena", icono: "🏛️", categoria: "centena", valorNumerico: 100, efecto3D: "placa_100", colorHex: "#1D4ED8" },
    ],
  },
  {
    id: "basica-cn-ecosistemas-chile",
    titulo: "Cadenas Tróficas y Ecosistemas de Chile",
    niveles: ["1B", "2B", "3B", "4B"],
    areaId: "ciencias_naturales",
    oaCodigo: "MINEDUC · CN01–CN04 OA 1 / OA 3",
    oaDescripcion: "Reconocer interacciones entre factores bióticos y abióticos, ciclos de agua y adaptaciones en ecosistemas chilenos.",
    sceneType: "bioma_ecosistema",
    consignaEstandar: "Analicen en su mesa qué factor biótico o abiótico equilibra el ecosistema proyectado y activen su ficha física para observar el impacto en el bioma 3D.",
    consignaLecturaFacil: [
      "1. Observa qué falta en el ecosistema.",
      "2. Anota tu hipótesis en la Bitácora Tinku.",
      "3. Escanea tu ficha para ver el cambio vivo.",
    ],
    pictogramas: [
      { icono: "🔍", etiqueta: "Observar" },
      { icono: "📝", etiqueta: "Hipótesis" },
      { icono: "🌿", etiqueta: "Activar factor" },
      { icono: "🌍", etiqueta: "Equilibrio" },
    ],
    pistaUdl: "Pista: Recuerda distinguir factores abióticos (agua, sol, suelo) de seres vivos productores y consumidores.",
    fichas: [
      { markerId: 6, etiqueta: "Productor · Araucaria", icono: "🌲", categoria: "biotico", valorNumerico: 20, efecto3D: "plantar_arbol", colorHex: "#15803D" },
      { markerId: 7, etiqueta: "Ciclo del Agua", icono: "🌧️", categoria: "abiotico", valorNumerico: 15, efecto3D: "lluvia_suave", colorHex: "#0284C7" },
      { markerId: 8, etiqueta: "Energía Solar", icono: "☀️", categoria: "abiotico", valorNumerico: 15, efecto3D: "sol_calido", colorHex: "#F59E0B" },
      { markerId: 9, etiqueta: "Herbívoro · Pudú", icono: "🦌", categoria: "biotico", valorNumerico: 20, efecto3D: "activar_fauna", colorHex: "#059669" },
      { markerId: 10, etiqueta: "Polinizador Nativo", icono: "🐝", categoria: "biotico", valorNumerico: 15, efecto3D: "polinizar", colorHex: "#CA8A04" },
      { markerId: 11, etiqueta: "Descomponedor · Hongo", icono: "🍄", categoria: "biotico", valorNumerico: 15, efecto3D: "nutrir_suelo", colorHex: "#B45309" },
    ],
  },
  {
    id: "basica-leng-relato-colectivo",
    titulo: "Fábrica Narrativa: Inicio, Desarrollo y Desenlace",
    niveles: ["1B", "2B", "3B", "4B"],
    areaId: "lenguaje_comunicacion",
    oaCodigo: "MINEDUC · LE01–LE04 OA 4 / OA 13",
    oaDescripcion: "Profundizar la comprensión de narraciones identificando secuencia de acciones, personajes y ambiente; escribir creativamente narraciones breves.",
    sceneType: "teatro_cuentos",
    consignaEstandar: "Redacta en tu Bitácora Tinku una oración para el momento narrativo asignado y escanea la ficha correspondiente para escenificar el relato del curso.",
    consignaLecturaFacil: [
      "1. Revisa si tu mesa hace inicio, nudo o final.",
      "2. Escribe o dibuja una idea corta.",
      "3. Muestra la ficha para iluminar el escenario.",
    ],
    pictogramas: [
      { icono: "🎬", etiqueta: "Inicio" },
      { icono: "⚡", etiqueta: "Problema" },
      { icono: "💡", etiqueta: "Solución" },
      { icono: "📖", etiqueta: "Desenlace" },
    ],
    pistaUdl: "Pista: Responde ¿quién actúa?, ¿dónde ocurre? y ¿qué problema resuelve?",
    fichas: [
      { markerId: 12, etiqueta: "Inicio · Ambiente", icono: "🌅", categoria: "estructura", valorNumerico: 15, efecto3D: "escena_inicio", colorHex: "#7C3AED" },
      { markerId: 13, etiqueta: "Personaje Principal", icono: "🦊", categoria: "personaje", valorNumerico: 20, efecto3D: "actor_zorro", colorHex: "#EA580C" },
      { markerId: 14, etiqueta: "Conflicto / Desafío", icono: "⚡", categoria: "estructura", valorNumerico: 20, efecto3D: "cambio_clima", colorHex: "#DC2626" },
      { markerId: 15, etiqueta: "Pista / Aliado", icono: "🧭", categoria: "estructura", valorNumerico: 15, efecto3D: "estrella_cuento", colorHex: "#F59E0B" },
      { markerId: 16, etiqueta: "Diálogo Clave", icono: "💬", categoria: "lenguaje", valorNumerico: 15, efecto3D: "letra_brillante", colorHex: "#0EA5E9" },
      { markerId: 17, etiqueta: "Desenlace Colectivo", icono: "🌈", categoria: "estructura", valorNumerico: 20, efecto3D: "arcoiris_final", colorHex: "#10B981" },
    ],
  },
  {
    id: "basica-hist-zonas-pueblos",
    titulo: "Zonas Naturales y Pueblos Originarios de Chile",
    niveles: ["1B", "2B", "3B", "4B"],
    areaId: "historia_geografia",
    oaCodigo: "MINEDUC · HI01–HI04 OA 6 / OA 8",
    oaDescripcion: "Caracterizar paisajes de las zonas de Chile y reconocer modos de vida y aportes culturales de los pueblos originarios.",
    sceneType: "mapa_chile_pueblos",
    consignaEstandar: "Ubiquen en su Bitácora Tinku la zona geográfica y el patrimonio asignado a su mesa para poblar el relieve 3D de Chile.",
    consignaLecturaFacil: [
      "1. Busca la zona de Chile en tu mapa.",
      "2. Relaciona paisaje y pueblo originario.",
      "3. Escanea tu ficha para iluminar la región.",
    ],
    pictogramas: [
      { icono: "🧭", etiqueta: "Norte a Sur" },
      { icono: "🏔️", etiqueta: "Cordillera y Mar" },
      { icono: "🏺", etiqueta: "Patrimonio" },
      { icono: "🗺️", etiqueta: "Mapa vivo" },
    ],
    pistaUdl: "Pista: Recuerda que al Este está la Cordillera de los Andes y al Oeste el Océano Pacífico.",
    fichas: [
      { markerId: 18, etiqueta: "Norte · Altiplano Aymara", icono: "🦙", categoria: "norte", valorNumerico: 20, efecto3D: "hito_norte", colorHex: "#D97706" },
      { markerId: 19, etiqueta: "Rapa Nui · Moái", icono: "🗿", categoria: "insular", valorNumerico: 20, efecto3D: "hito_insular", colorHex: "#0284C7" },
      { markerId: 20, etiqueta: "Valle Central · Diaguita", icono: "🏺", categoria: "centro", valorNumerico: 15, efecto3D: "hito_centro", colorHex: "#B45309" },
      { markerId: 21, etiqueta: "Wallmapu · Araucanía", icono: "🌲", categoria: "sur", valorNumerico: 20, efecto3D: "hito_sur", colorHex: "#15803D" },
      { markerId: 22, etiqueta: "Canales Australes · Kawésqar", icono: "🛶", categoria: "austral", valorNumerico: 15, efecto3D: "hito_austral", colorHex: "#0369A1" },
      { markerId: 23, etiqueta: "Rosa de los Vientos", icono: "🧭", categoria: "geografia", valorNumerico: 15, efecto3D: "brujula_activa", colorHex: "#7C3AED" },
    ],
  },
  {
    id: "basica-artes-geometria-color",
    titulo: "Mural Tridimensional de Colores y Formas",
    niveles: ["1B", "2B", "3B", "4B"],
    areaId: "artes_visuales",
    oaCodigo: "MINEDUC · AR01–AR04 OA 1 / OA 3",
    oaDescripcion: "Expresar y crear trabajos de arte aplicando elementos del lenguaje visual: colores cálidos, fríos, formas geométricas y volumen.",
    sceneType: "taller_arte_musica",
    consignaEstandar: "Boceten en la Bitácora Tinku una composición y aporten fichas de color y volumen para transformar la escultura 3D colectiva.",
    consignaLecturaFacil: [
      "1. Dibuja tu forma en la bitácora.",
      "2. Elige color cálido o frío.",
      "3. Escanea tu ficha para esculpir en 3D.",
    ],
    pictogramas: [
      { icono: "✏️", etiqueta: "Bocetar" },
      { icono: "🎨", etiqueta: "Elegir paleta" },
      { icono: "🔷", etiqueta: "Dar volumen" },
      { icono: "🖼️", etiqueta: "Exponer" },
    ],
    pistaUdl: "Pista: Los colores cálidos (rojo, naranja, amarillo) contrastan con los fríos (azul, verde, violeta).",
    fichas: [
      { markerId: 24, etiqueta: "Paleta Cálida", icono: "🔥", categoria: "color", valorNumerico: 20, efecto3D: "forma_roja", colorHex: "#EF4444" },
      { markerId: 25, etiqueta: "Paleta Fría", icono: "❄️", categoria: "color", valorNumerico: 20, efecto3D: "forma_azul", colorHex: "#3B82F6" },
      { markerId: 26, etiqueta: "Prisma Geométrico", icono: "🔷", categoria: "volumen", valorNumerico: 15, efecto3D: "escultura_prisma", colorHex: "#8B5CF6" },
      { markerId: 27, etiqueta: "Esfera Orgánica", icono: "🟠", categoria: "volumen", valorNumerico: 15, efecto3D: "escultura_esfera", colorHex: "#F97316" },
      { markerId: 28, etiqueta: "Trama Textil", icono: "🧶", categoria: "textura", valorNumerico: 15, efecto3D: "escultura_espiral", colorHex: "#EC4899" },
      { markerId: 29, etiqueta: "Luz de Galería", icono: "💡", categoria: "composicion", valorNumerico: 15, efecto3D: "luz_galeria", colorHex: "#FACC15" },
    ],
  },
  {
    id: "basica-musica-paisaje-sonoro",
    titulo: "Orquesta de Pulso, Ritmo y Melodía",
    niveles: ["1B", "2B", "3B", "4B"],
    areaId: "musica",
    oaCodigo: "MINEDUC · MU01–MU04 OA 2 / OA 4",
    oaDescripcion: "Expresar cualidades del sonido y elementos del lenguaje musical (pulso, acento, patrón rítmico) en creaciones colectivas.",
    sceneType: "taller_arte_musica",
    consignaEstandar: "Practiquen con palmas el patrón rítmico de su Bitácora Tinku y activen su instrumento físico para generar ondas sonoras 3D.",
    consignaLecturaFacil: [
      "1. Lee el ritmo con palmas.",
      "2. Elige la ficha de tu instrumento.",
      "3. Escanea para sumar sonido y ondas 3D.",
    ],
    pictogramas: [
      { icono: "👏", etiqueta: "Pulso" },
      { icono: "🥁", etiqueta: "Ritmo" },
      { icono: "🎵", etiqueta: "Melodía" },
      { icono: "🌊", etiqueta: "Onda sonora" },
    ],
    pistaUdl: "Pista: Mantén un pulso constante contando 1 - 2 - 3 - 4 con tus compañeros de mesa.",
    fichas: [
      { markerId: 0, etiqueta: "Pulso Grave · Bombo", icono: "🥁", categoria: "ritmo", valorNumerico: 20, efecto3D: "onda_tambor", colorHex: "#B45309" },
      { markerId: 1, etiqueta: "Zampoña Andina", icono: "🪈", categoria: "melodia", valorNumerico: 20, efecto3D: "onda_viento", colorHex: "#0EA5E9" },
      { markerId: 2, etiqueta: "Charango Brillo", icono: "🎸", categoria: "armonia", valorNumerico: 15, efecto3D: "onda_cuerda", colorHex: "#F59E0B" },
      { markerId: 3, etiqueta: "Palo de Agua", icono: "🌧️", categoria: "timbre", valorNumerico: 15, efecto3D: "onda_agua", colorHex: "#14B8A6" },
      { markerId: 4, etiqueta: "Acento Fuerte", icono: "🔊", categoria: "dinamica", valorNumerico: 15, efecto3D: "pulso_forte", colorHex: "#EF4444" },
      { markerId: 5, etiqueta: "Silencio Musical", icono: "🤫", categoria: "dinamica", valorNumerico: 15, efecto3D: "pausa_sonora", colorHex: "#6366F1" },
    ],
  },
  {
    id: "basica-tec-diseno-solucion",
    titulo: "Taller Maker: Prototipamos Soluciones",
    niveles: ["1B", "2B", "3B", "4B"],
    areaId: "tecnologia",
    oaCodigo: "MINEDUC · TE01–TE04 OA 1 / OA 3",
    oaDescripcion: "Crear diseños de objetos tecnológicos para resolver problemas cotidianos evaluando materiales y funcionamiento.",
    sceneType: "taller_arte_musica",
    consignaEstandar: "Diseñen en papel un prototipo para cuidar la escuela y seleccionen fichas de materiales y mecanismos para ensamblarlo en 3D.",
    consignaLecturaFacil: [
      "1. Identifica un problema de la escuela.",
      "2. Dibuja tu invento en la hoja.",
      "3. Escanea piezas para armar el prototipo.",
    ],
    pictogramas: [
      { icono: "💡", etiqueta: "Idear" },
      { icono: "📐", etiqueta: "Diseñar" },
      { icono: "⚙️", etiqueta: "Ensamblar" },
      { icono: "🧪", etiqueta: "Probar" },
    ],
    pistaUdl: "Pista: Piensa qué material reciclado resiste mejor el peso o la lluvia.",
    fichas: [
      { markerId: 6, etiqueta: "Estructura Madera", icono: "🪵", categoria: "material", valorNumerico: 15, efecto3D: "escultura_prisma", colorHex: "#92400E" },
      { markerId: 7, etiqueta: "Engranaje Simple", icono: "⚙️", categoria: "mecanismo", valorNumerico: 20, efecto3D: "escultura_espiral", colorHex: "#4F46E5" },
      { markerId: 8, etiqueta: "Panel Solar", icono: "🔋", categoria: "energia", valorNumerico: 20, efecto3D: "luz_galeria", colorHex: "#EAB308" },
      { markerId: 9, etiqueta: "Sensor Agua", icono: "💧", categoria: "control", valorNumerico: 15, efecto3D: "forma_azul", colorHex: "#0284C7" },
      { markerId: 10, etiqueta: "Material Reciclado", icono: "♻️", categoria: "sostenible", valorNumerico: 15, efecto3D: "escultura_esfera", colorHex: "#16A34A" },
      { markerId: 11, etiqueta: "Prueba Exitosa", icono: "✅", categoria: "evaluacion", valorNumerico: 20, efecto3D: "pulso_forte", colorHex: "#10B981" },
    ],
  },
  {
    id: "basica-ori-empatia-equipo",
    titulo: "Brújula de Empatía y Colaboración",
    niveles: ["1B", "2B", "3B", "4B"],
    areaId: "orientacion",
    oaCodigo: "MINEDUC · OR01–OR04 OA 2 / OA 5",
    oaDescripcion: "Identificar emociones propias y ajenas, manifestar actitudes de solidaridad, respeto y resolución dialogada de conflictos.",
    sceneType: "cuerpo_movimiento",
    consignaEstandar: "Dialoguen en la mesa frente al caso de la Bitácora Tinku y elijan la estrategia de empatía que fortalece el clima del curso.",
    consignaLecturaFacil: [
      "1. Lee o escucha el caso breve.",
      "2. Piensa cómo se siente cada persona.",
      "3. Escanea la estrategia elegida por tu mesa.",
    ],
    pictogramas: [
      { icono: "❤️", etiqueta: "Empatía" },
      { icono: "🗣️", etiqueta: "Dialogar" },
      { icono: "🤝", etiqueta: "Apoyar" },
      { icono: "🌟", etiqueta: "Bienestar" },
    ],
    pistaUdl: "Pista: Usa la frase 'Yo me siento... cuando... y necesito...' para dialogar.",
    fichas: [
      { markerId: 18, etiqueta: "Escucha Activa", icono: "👂", categoria: "habilidad", valorNumerico: 20, efecto3D: "respiracion_azul", colorHex: "#0EA5E9" },
      { markerId: 19, etiqueta: "Pedir Ayuda", icono: "🙋", categoria: "autonomia", valorNumerico: 15, efecto3D: "chispas_ideas", colorHex: "#8B5CF6" },
      { markerId: 20, etiqueta: "Incluir a Todos", icono: "🫶", categoria: "empatia", valorNumerico: 20, efecto3D: "pulso_calido", colorHex: "#F97316" },
      { markerId: 21, etiqueta: "Pausa Respirar", icono: "🌬️", categoria: "regulacion", valorNumerico: 15, efecto3D: "onda_fresca", colorHex: "#14B8A6" },
      { markerId: 22, etiqueta: "Agradecer", icono: "🌟", categoria: "vinculo", valorNumerico: 15, efecto3D: "aura_alegria", colorHex: "#FACC15" },
      { markerId: 23, etiqueta: "Acuerdo Justo", icono: "⚖️", categoria: "convivencia", valorNumerico: 20, efecto3D: "escudo_luz", colorHex: "#10B981" },
    ],
  },
  {
    id: "basica-efisica-habitos-activos",
    titulo: "Estación Activa y Hábitos Saludables",
    niveles: ["1B", "2B", "3B", "4B"],
    areaId: "educacion_fisica",
    oaCodigo: "MINEDUC · EF01–EF04 OA 1 / OA 9",
    oaDescripcion: "Demostrar habilidades motrices básicas de locomoción, manipulación y estabilidad, practicando hábitos de hidratación y vida activa.",
    sceneType: "cuerpo_movimiento",
    consignaEstandar: "Cada mesa realiza el desafío motriz de su ficha física y registra su estación completada en el circuito 3D del aula.",
    consignaLecturaFacil: [
      "1. Mira el reto activo de tu mesa.",
      "2. Haz 5 repeticiones con cuidado.",
      "3. Activa la estación y toma agua.",
    ],
    pictogramas: [
      { icono: "🏃", etiqueta: "Activar" },
      { icono: "⚖️", etiqueta: "Controlar" },
      { icono: "💧", etiqueta: "Hidratar" },
      { icono: "🌬️", etiqueta: "Relajar" },
    ],
    pistaUdl: "Pista: Todas las estaciones se pueden adaptar sentado o de pie según la necesidad de cada estudiante.",
    fichas: [
      { markerId: 24, etiqueta: "Equilibrio 10 seg", icono: "🦩", categoria: "estabilidad", valorNumerico: 20, efecto3D: "estacion_equilibrio", colorHex: "#EC4899" },
      { markerId: 25, etiqueta: "Estiramiento Alto", icono: "🙆", categoria: "movilidad", valorNumerico: 15, efecto3D: "estacion_alas", colorHex: "#3B82F6" },
      { markerId: 26, etiqueta: "Coordinación Cruzada", icono: "✨", categoria: "coordinacion", valorNumerico: 20, efecto3D: "estacion_giro", colorHex: "#8B5CF6" },
      { markerId: 27, etiqueta: "Pulso Activo", icono: "❤️", categoria: "cardio", valorNumerico: 20, efecto3D: "estacion_marcha", colorHex: "#DC2626" },
      { markerId: 28, etiqueta: "Hidratación", icono: "💧", categoria: "habito", valorNumerico: 15, efecto3D: "onda_fresca", colorHex: "#0EA5E9" },
      { markerId: 29, etiqueta: "Respiración Final", icono: "🧘", categoria: "calma", valorNumerico: 15, efecto3D: "respiracion_azul", colorHex: "#10B981" },
    ],
  },
  {
    id: "basica-ingles-story-vocab",
    titulo: "English Discovery: Nature & Daily Actions",
    niveles: ["1B", "2B", "3B", "4B"],
    areaId: "ingles",
    oaCodigo: "MINEDUC · IN01–IN04 (Propuesta Curricular)",
    oaDescripcion: "Comprender y reproducir vocabulario y expresiones breves en inglés asociadas a objetos, naturaleza, colores y acciones cotidianas.",
    sceneType: "teatro_cuentos",
    consignaEstandar: "Pronuncien en mesa la palabra en inglés de su ficha física y escanéenla para hacer aparecer la escena correspondiente en el teatro 3D.",
    consignaLecturaFacil: [
      "1. Mira la imagen y palabra en inglés.",
      "2. Repite en voz alta con tu mesa.",
      "3. Escanea tu ficha en TinkuTab.",
    ],
    pictogramas: [
      { icono: "👀", etiqueta: "Look" },
      { icono: "🗣️", etiqueta: "Say aloud" },
      { icono: "🎭", etiqueta: "Act" },
      { icono: "⭐", etiqueta: "Great job!" },
    ],
    pistaUdl: "Tip: Point to the drawing in your Bitácora Tinku while saying the word together.",
    fichas: [
      { markerId: 12, etiqueta: "Sun · Sol", icono: "☀️", categoria: "nature", valorNumerico: 15, efecto3D: "estrella_cuento", colorHex: "#F59E0B" },
      { markerId: 13, etiqueta: "Tree · Árbol", icono: "🌳", categoria: "nature", valorNumerico: 15, efecto3D: "escena_inicio", colorHex: "#16A34A" },
      { markerId: 14, etiqueta: "Fox · Zorro", icono: "🦊", categoria: "animal", valorNumerico: 20, efecto3D: "actor_zorro", colorHex: "#EA580C" },
      { markerId: 15, etiqueta: "Rain · Lluvia", icono: "🌧️", categoria: "weather", valorNumerico: 15, efecto3D: "cambio_clima", colorHex: "#0284C7" },
      { markerId: 16, etiqueta: "Hello · Saludo", icono: "👋", categoria: "greeting", valorNumerico: 15, efecto3D: "letra_brillante", colorHex: "#0891B2" },
      { markerId: 17, etiqueta: "Rainbow · Arcoíris", icono: "🌈", categoria: "nature", valorNumerico: 20, efecto3D: "arcoiris_final", colorHex: "#EC4899" },
    ],
  },
];

export function getAreasForNivel(nivel: NivelEducativo): AreaCurricular[] {
  const etapa: EtapaEducativa = nivel === "NT1" || nivel === "NT2" ? "parvularia" : "basica";
  return AREAS_CURRICULARES.filter((a) => a.etapa === etapa);
}

export function getMisionesFor(nivel?: NivelEducativo, areaId?: AreaCurricularId): MisionPedagogica[] {
  return MISIONES_PEDAGOGICAS.filter((m) => {
    if (nivel && !m.niveles.includes(nivel)) return false;
    if (areaId && m.areaId !== areaId) return false;
    return true;
  });
}

export function getMisionById(id: string): MisionPedagogica {
  return MISIONES_PEDAGOGICAS.find((m) => m.id === id) ?? MISIONES_PEDAGOGICAS[0]!;
}

export function getAreaById(id: AreaCurricularId): AreaCurricular {
  return AREAS_CURRICULARES.find((a) => a.id === id) ?? AREAS_CURRICULARES[0]!;
}
