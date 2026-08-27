const intelligences = [
  {
    id: "linguistic",
    label: "Linguistica",
    title: "Linguistica",
    color: "#021024",
    description: "Uso eficaz de las palabras, al hablar, leer o escribir."
  },
  {
    id: "logical",
    label: "Logico-matematica",
    title: "Logico-matematica",
    color: "#052659",
    description: "Capacidad para resolver problemas, usar la logica y calcular con numeros."
  },
  {
    id: "spatial",
    label: "Espacial",
    title: "Espacial",
    color: "#274d7c",
    description: "Habilidad para pensar en tres dimensiones y crear imagenes visuales."
  },
  {
    id: "musical",
    label: "Musical",
    title: "Musical",
    color: "#3b6a9e",
    description: "Facilidad para crear, tocar y apreciar tonos, ritmos y melodias."
  },
  {
    id: "bodily",
    label: "Corporal-cinestesica",
    title: "Corporal-cinestesica",
    color: "#5483b3",
    description: "Control del cuerpo para expresar ideas, bailar o hacer deportes."
  },
  {
    id: "intrapersonal",
    label: "Intrapersonal",
    title: "Intrapersonal",
    color: "#6592bf",
    description: "Capacidad para conocer, entender y regular las propias emociones."
  },
  {
    id: "interpersonal",
    label: "Interpersonal",
    title: "Interpersonal",
    color: "#7da0ca",
    description: "Habilidad para comprender, empatizar y relacionarse bien con otras personas."
  },
  {
    id: "naturalist",
    label: "Naturalista",
    title: "Naturalista",
    color: "#c1e8ff",
    description: "Destreza para observar, clasificar y entender el entorno y la naturaleza."
  }
];

const creators = ["Clara", "Tatiana", "Valentina", "Nico", "Augusto", "Aitana"];

const scaleOptions = [
  { value: 1, shortLabel: "1", label: "Muy poco", hint: "Casi nada" },
  { value: 2, shortLabel: "2", label: "Poco", hint: "A veces no" },
  { value: 3, shortLabel: "3", label: "Intermedio", hint: "Mas o menos" },
  { value: 4, shortLabel: "4", label: "Bastante", hint: "Casi siempre" },
  { value: 5, shortLabel: "5", label: "Mucho", hint: "Me representa mucho" }
];

const assessmentGroups = [
  {
    intelligenceId: "linguistic",
    statements: [
      "Encuentras con facilidad las palabras adecuadas para explicar una idea.",
      "Disfrutas leer, escribir o contar historias.",
      "Recuerdas nombres, frases o datos expresados con palabras.",
      "Te gustan los juegos de palabras, rimas o chistes verbales.",
      "Sueles comunicarte con claridad y convencer al hablar."
    ]
  },
  {
    intelligenceId: "logical",
    statements: [
      "Te atraen los acertijos, calculos o problemas para resolver.",
      "Buscas patrones, causas y consecuencias al pensar una situacion.",
      "Organizas la informacion en pasos, reglas o secuencias.",
      "Disfrutas comparar opciones usando la logica.",
      "Te sientes comodo trabajando con numeros o mediciones."
    ]
  },
  {
    intelligenceId: "spatial",
    statements: [
      "Imaginas con facilidad como se vera algo antes de hacerlo.",
      "Lees mapas, planos o esquemas sin mucha dificultad.",
      "Piensas mejor cuando ves dibujos, colores o diagramas.",
      "Te gusta acomodar espacios o disenar visualmente.",
      "Recuerdas formas, ubicaciones e imagenes con detalle."
    ]
  },
  {
    intelligenceId: "musical",
    statements: [
      "Reconoces cambios de ritmo, tono o melodia con facilidad.",
      "Recuerdas canciones o melodias rapidamente.",
      "Te gusta cantar, marcar el ritmo o seguir una musica.",
      "Percibes cuando algo suena armonioso o desafinado.",
      "La musica influye mucho en tu energia o estado de animo."
    ]
  },
  {
    intelligenceId: "bodily",
    statements: [
      "Aprendes mejor cuando puedes moverte o practicar con el cuerpo.",
      "Tienes buena coordinacion para deportes, baile o actividades manuales.",
      "Expresas ideas o emociones con gestos y movimiento.",
      "Necesitas accion o movimiento para concentrarte mejor.",
      "Te sientes comodo usando tus manos para construir, armar o crear."
    ]
  },
  {
    intelligenceId: "intrapersonal",
    statements: [
      "Reconoces con claridad lo que sientes en distintas situaciones.",
      "Sueles reflexionar sobre tus decisiones y tus metas.",
      "Necesitas momentos a solas para ordenar ideas o emociones.",
      "Sabes que cosas te motivan y que cosas te incomodan.",
      "Regulas bastante bien tus emociones cuando algo te afecta."
    ]
  },
  {
    intelligenceId: "interpersonal",
    statements: [
      "Percibes rapido como se sienten otras personas.",
      "Te resulta natural escuchar, acompanar y empatizar.",
      "Sueles mediar o ayudar cuando hay conflictos en un grupo.",
      "Disfrutas trabajar en equipo y conectar con gente distinta.",
      "Lees bien los gestos, tonos de voz o el clima social."
    ]
  },
  {
    intelligenceId: "naturalist",
    statements: [
      "Observas detalles de plantas, animales o cambios del entorno.",
      "Te gusta estar en contacto con la naturaleza o espacios abiertos.",
      "Notas diferencias entre especies, paisajes o fenomenos naturales.",
      "Disfrutas clasificar, comparar o coleccionar elementos del ambiente.",
      "Te interesan los temas relacionados con el cuidado del entorno."
    ]
  }
];

const intelligenceById = Object.fromEntries(intelligences.map((item) => [item.id, item]));

const questions = assessmentGroups.flatMap((group) => {
  const intelligence = intelligenceById[group.intelligenceId];
  return group.statements.map((statement, index) => ({
    id: `${group.intelligenceId}-${index + 1}`,
    prompt: statement,
    categoryHint: intelligence.title,
    intelligenceId: group.intelligenceId,
    intelligenceLabel: intelligence.label,
    intelligenceDescription: intelligence.description,
    intelligenceColor: intelligence.color,
    statementIndex: index + 1,
    statementCount: group.statements.length,
    scaleMax: 5
  }));
});

const intelligenceStats = Object.fromEntries(
  intelligences.map((item) => [
    item.id,
    {
      questionCount: 0,
      maxScore: 0,
      multiplier: 0
    }
  ])
);

for (const question of questions) {
  const bucket = intelligenceStats[question.intelligenceId];
  bucket.questionCount += 1;
  bucket.maxScore += question.scaleMax;
}

const activeIntelligences = intelligences.map((item) => ({
  ...item,
  questionCount: intelligenceStats[item.id].questionCount,
  maxScore: intelligenceStats[item.id].maxScore,
  multiplier: Number((100 / intelligenceStats[item.id].maxScore).toFixed(2))
}));

module.exports = {
  appTitle: "Radar de Inteligencias",
  appSubtitle: "40 afirmaciones rapidas para descubrir el perfil mas fuerte de cada persona",
  creators,
  intelligences: activeIntelligences,
  scaleOptions,
  questions
};
