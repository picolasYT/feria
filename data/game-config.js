const intelligences = [
  {
    id: "linguistic",
    label: "Linguistica",
    title: "Inteligencia linguistica",
    color: "#ff7a59",
    description: "Se expresa, recuerda y conecta mejor a traves de las palabras."
  },
  {
    id: "logical",
    label: "Logico-matematica",
    title: "Inteligencia logico-matematica",
    color: "#49a5ff",
    description: "Detecta patrones, secuencias y relaciones con facilidad."
  },
  {
    id: "spatial",
    label: "Espacial",
    title: "Inteligencia espacial",
    color: "#7d6bff",
    description: "Piensa visualmente y entiende bien formas, imagenes y ubicaciones."
  },
  {
    id: "bodily",
    label: "Fisica y cenestesica",
    title: "Inteligencia fisica y cenestesica",
    color: "#ff5ca8",
    description: "Aprende, se expresa y resuelve mejor desde el cuerpo y el movimiento."
  },
  {
    id: "musical",
    label: "Musical",
    title: "Inteligencia musical",
    color: "#ffd166",
    description: "Percibe ritmos, sonidos y matices musicales con sensibilidad."
  },
  {
    id: "interpersonal",
    label: "Interpersonal",
    title: "Inteligencia interpersonal",
    color: "#3dd598",
    description: "Lee bien a otras personas y construye vinculos con facilidad."
  },
  {
    id: "intrapersonal",
    label: "Intrapersonal",
    title: "Inteligencia intrapersonal",
    color: "#ff9f1c",
    description: "Se conoce, reflexiona y reconoce lo que siente."
  },
  {
    id: "naturalist",
    label: "Naturalista",
    title: "Inteligencia naturalista",
    color: "#70e000",
    description: "Observa detalles del entorno, la naturaleza y sus patrones."
  }
];

const scaleOptions = [
  { value: 1, shortLabel: "1", label: "Muy poco" },
  { value: 2, shortLabel: "2", label: "Poco" },
  { value: 3, shortLabel: "3", label: "Medio" },
  { value: 4, shortLabel: "4", label: "Bastante" },
  { value: 5, shortLabel: "5", label: "Mucho" }
];

// Aqui pueden seguir agregando las otras 5 inteligencias con el mismo formato.
const assessmentGroups = [
  {
    intelligenceId: "bodily",
    statements: [
      "Se destaca en uno o mas deportes.",
      "Se mueve o esta inquieto cuando esta sentado mucho tiempo.",
      "Imita muy bien los gestos y movimientos caracteristicos de otras personas.",
      "Le encanta desarmar cosas y volver a armarlas.",
      "Apenas ve algo, lo toca todo con las manos.",
      "Le gusta correr, saltar, moverse rapidamente, brincar o luchar.",
      "Demuestra destreza en artesania.",
      "Tiene una manera dramatica de expresarse.",
      "Manifiesta sensaciones fisicas diferentes mientras piensa o trabaja.",
      "Disfruta trabajar con plastilina y otras experiencias tactiles."
    ]
  },
  {
    intelligenceId: "musical",
    statements: [
      "Se da cuenta cuando la musica esta desentonada o suena mal.",
      "Recuerda las melodias de las canciones.",
      "Tiene buena voz para cantar.",
      "Toca un instrumento musical o canta en un coro o algun otro grupo.",
      "Canturrea sin darse cuenta.",
      "Tamborilea ritmicamente sobre la mesa o escritorio mientras trabaja.",
      "Es sensible a los ruidos ambientales, por ejemplo la lluvia sobre el techo.",
      "Responde favorablemente cuando alguien pone musica."
    ]
  },
  {
    intelligenceId: "linguistic",
    statements: [
      "Para su edad, escribe mejor que el promedio.",
      "Cuenta bromas y chistes o inventa cuentos increibles.",
      "Tiene buena memoria para nombres, lugares, fechas y trivialidades.",
      "Disfruta los juegos de palabras.",
      "Disfruta leer libros.",
      "Escribe las palabras correctamente.",
      "Aprecia las rimas absurdas, ocurrencias y trabalenguas.",
      "Le gusta escuchar la palabra hablada, como historias o comentarios en la radio.",
      "Tiene buen vocabulario para su edad.",
      "Se comunica con los demas de una manera marcadamente verbal."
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

const activeIntelligences = intelligences
  .filter((item) => intelligenceStats[item.id].questionCount > 0)
  .map((item) => ({
    ...item,
    questionCount: intelligenceStats[item.id].questionCount,
    maxScore: intelligenceStats[item.id].maxScore,
    multiplier: Number((100 / intelligenceStats[item.id].maxScore).toFixed(2))
  }));

module.exports = {
  appTitle: "Radar de Inteligencias",
  appSubtitle: "Trivia en vivo con escala del 1 al 5 para descubrir perfiles de inteligencias multiples",
  intelligences: activeIntelligences,
  scaleOptions,
  questions
};
