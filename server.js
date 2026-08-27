const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { URL } = require("url");
const { appTitle, appSubtitle, creators, intelligences, questions, scaleOptions } = require("./data/game-config");

const PORT = Number(process.env.PORT || 3000);
const PUBLIC_DIR = path.join(__dirname, "public");

const clients = new Set();
const intelligenceById = Object.fromEntries(intelligences.map((item) => [item.id, item]));

function createInitialState() {
  return {
    phase: "lobby",
    currentQuestionIndex: -1,
    players: [],
    launchedAt: null,
    finishedAt: null
  };
}

let gameState = createInitialState();

const mimeTypes = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml; charset=utf-8"
};

function readBody(request) {
  return new Promise((resolve, reject) => {
    let body = "";
    request.on("data", (chunk) => {
      body += chunk;
      if (body.length > 1_000_000) {
        reject(new Error("Payload demasiado grande"));
        request.destroy();
      }
    });
    request.on("end", () => {
      if (!body) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(body));
      } catch (error) {
        reject(new Error("JSON invalido"));
      }
    });
    request.on("error", reject);
  });
}

function json(response, statusCode, payload) {
  response.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store"
  });
  response.end(JSON.stringify(payload));
}

function notFound(response) {
  response.writeHead(404, {
    "Content-Type": "text/plain; charset=utf-8"
  });
  response.end("No encontrado");
}

function sanitizeName(name) {
  return String(name || "")
    .trim()
    .replace(/\s+/g, " ")
    .slice(0, 24);
}

function getQuestion(index = gameState.currentQuestionIndex) {
  if (index < 0 || index >= questions.length) {
    return null;
  }
  return questions[index];
}

function buildBaseIntelligenceMap() {
  return Object.fromEntries(intelligences.map((item) => [item.id, 0]));
}

function recalculatePlayers() {
  for (const player of gameState.players) {
    const scores = buildBaseIntelligenceMap();
    for (const question of questions) {
      const answerValue = Number(player.answers[question.id]);
      if (!Number.isFinite(answerValue) || answerValue < 1) {
        continue;
      }
      scores[question.intelligenceId] = Number((scores[question.intelligenceId] || 0) + answerValue);
    }
    player.scores = scores;
    player.answeredCount = Object.keys(player.answers).length;
    player.completed = player.answeredCount >= questions.length;
    player.percentages = Object.fromEntries(
      intelligences.map((item) => {
        const maxScore = intelligenceById[item.id]?.maxScore || 0;
        const percentage = maxScore > 0 ? Math.round(((scores[item.id] || 0) / maxScore) * 100) : 0;
        return [item.id, percentage];
      })
    );
    player.topIntelligence =
      player.answeredCount > 0
        ? intelligences.reduce((best, item) => {
            const currentPercentage = player.percentages[item.id] || 0;
            const currentScore = scores[item.id] || 0;
            if (
              !best ||
              currentPercentage > best.percentage ||
              (currentPercentage === best.percentage && currentScore > best.score)
            ) {
              return {
                id: item.id,
                label: item.label,
                score: currentScore,
                percentage: currentPercentage
              };
            }
            return best;
          }, null)
        : null;
  }
}

function getQuestionProgress(questionId) {
  const question = questions.find((item) => item.id === questionId);
  if (!question) {
    return null;
  }
  const answers = Object.fromEntries(scaleOptions.map((option) => [option.value, 0]));
  let answeredPlayers = 0;
  for (const player of gameState.players) {
    const answerValue = Number(player.answers[question.id]);
    if (Number.isInteger(answerValue) && Object.hasOwn(answers, String(answerValue))) {
      answers[answerValue] += 1;
      answeredPlayers += 1;
    }
  }
  return {
    answeredPlayers,
    counts: answers
  };
}

function getLeaderboard() {
  recalculatePlayers();
  return [...gameState.players]
    .map((player) => {
      const dominant = player.topIntelligence || { id: "none", label: "Sin datos", score: 0 };
      const dominantPercentage = player.percentages?.[dominant.id] || 0;
      return {
        id: player.id,
        name: player.name,
        dominantIntelligence: dominant.label,
        dominantId: dominant.id,
        dominantPercentage,
        answeredCount: player.answeredCount,
        completed: player.completed
      };
    })
    .sort((left, right) => {
      if (right.dominantPercentage !== left.dominantPercentage) {
        return right.dominantPercentage - left.dominantPercentage;
      }
      return right.answeredCount - left.answeredCount;
    });
}

function getPublicState(role, playerId) {
  recalculatePlayers();
  const currentQuestion = getQuestion();
  const progress = currentQuestion ? getQuestionProgress(currentQuestion.id) : null;
  const me = playerId ? gameState.players.find((player) => player.id === playerId) : null;
  const base = {
    appTitle,
    appSubtitle,
    creators,
    phase: gameState.phase,
    launchedAt: gameState.launchedAt,
    finishedAt: gameState.finishedAt,
    playerCount: gameState.players.length,
    players: gameState.players.map((player) => ({
      id: player.id,
      name: player.name,
      online: player.online,
      answeredCount: player.answeredCount,
      completed: player.completed,
      topIntelligence: player.topIntelligence
    })),
    intelligences,
    scaleOptions,
    questionCount: questions.length,
    currentQuestionIndex: gameState.currentQuestionIndex,
    currentQuestion: currentQuestion
      ? {
          id: currentQuestion.id,
          prompt: currentQuestion.prompt,
          categoryHint: currentQuestion.categoryHint,
          intelligenceId: currentQuestion.intelligenceId,
          intelligenceLabel: currentQuestion.intelligenceLabel,
          intelligenceDescription: currentQuestion.intelligenceDescription,
          intelligenceColor: currentQuestion.intelligenceColor,
          statementIndex: currentQuestion.statementIndex,
          statementCount: currentQuestion.statementCount,
          scaleOptions,
          progress
        }
      : null,
    leaderboard: gameState.phase === "results" || role !== "player" ? getLeaderboard() : []
  };

  if (role === "player") {
    return {
      ...base,
      leaderboard: gameState.phase === "results" ? getLeaderboard() : [],
      me: me
        ? {
            id: me.id,
            name: me.name,
            answeredCount: me.answeredCount,
            completed: me.completed,
            answers: me.answers,
            scores: me.scores,
            percentages: me.percentages,
            topIntelligence: me.topIntelligence
          }
        : null
    };
  }

  return base;
}

function broadcast() {
  for (const client of clients) {
    const payload = getPublicState(client.role, client.playerId);
    client.response.write(`event: state\n`);
    client.response.write(`data: ${JSON.stringify(payload)}\n\n`);
  }
}

function sendEventSnapshot(response, role, playerId) {
  response.write(`event: state\n`);
  response.write(`data: ${JSON.stringify(getPublicState(role, playerId))}\n\n`);
}

function registerClient(request, response, role, playerId) {
  const client = {
    id: crypto.randomUUID(),
    role,
    playerId,
    response
  };

  if (playerId) {
    const player = gameState.players.find((entry) => entry.id === playerId);
    if (player) {
      player.online = true;
    }
  }

  clients.add(client);

  response.writeHead(200, {
    "Content-Type": "text/event-stream; charset=utf-8",
    "Cache-Control": "no-store",
    Connection: "keep-alive"
  });

  response.write("\n");
  sendEventSnapshot(response, role, playerId);
  broadcast();

  request.on("close", () => {
    clients.delete(client);
    if (playerId) {
      const stillConnected = [...clients].some((entry) => entry.playerId === playerId);
      const player = gameState.players.find((entry) => entry.id === playerId);
      if (player) {
        player.online = stillConnected;
      }
      broadcast();
    }
  });
}

function startGame() {
  gameState.phase = "question";
  gameState.currentQuestionIndex = 0;
  gameState.launchedAt = Date.now();
  gameState.finishedAt = null;
  for (const player of gameState.players) {
    player.answers = {};
    player.scores = buildBaseIntelligenceMap();
    player.percentages = buildBaseIntelligenceMap();
    player.answeredCount = 0;
    player.completed = false;
    player.topIntelligence = null;
  }
  recalculatePlayers();
}

function nextStep() {
  if (gameState.phase === "lobby") {
    startGame();
    return;
  }

  if (gameState.phase !== "question") {
    return;
  }

  if (gameState.currentQuestionIndex >= questions.length - 1) {
    gameState.phase = "results";
    gameState.finishedAt = Date.now();
    recalculatePlayers();
    return;
  }

  gameState.currentQuestionIndex += 1;
}

function resetAll() {
  gameState = createInitialState();
}

async function handleApi(request, response, url) {
  if (request.method === "GET" && url.pathname === "/health") {
    return json(response, 200, {
      ok: true,
      status: "healthy",
      date: new Date().toISOString()
    });
  }

  if (request.method === "GET" && url.pathname === "/api/config") {
    return json(response, 200, {
      appTitle,
      appSubtitle,
      creators,
      intelligences,
      scaleOptions,
      questionCount: questions.length
    });
  }

  if (request.method === "GET" && url.pathname === "/events") {
    const role = url.searchParams.get("role") || "player";
    const playerId = url.searchParams.get("playerId") || "";
    return registerClient(request, response, role, playerId);
  }

  if (request.method === "POST" && url.pathname === "/api/join") {
    const body = await readBody(request);
    const name = sanitizeName(body.name);
    const existingPlayerId = String(body.playerId || "");

    if (!name) {
      return json(response, 400, { error: "Introduce un nombre valido." });
    }

    let player = existingPlayerId
      ? gameState.players.find((entry) => entry.id === existingPlayerId)
      : null;

    if (player) {
      player.name = name;
    } else {
      player = {
        id: crypto.randomUUID(),
        name,
        answers: {},
        scores: buildBaseIntelligenceMap(),
        percentages: buildBaseIntelligenceMap(),
        answeredCount: 0,
        completed: false,
        topIntelligence: null,
        online: false,
        joinedAt: Date.now()
      };
      gameState.players.push(player);
    }

    recalculatePlayers();
    broadcast();

    return json(response, 200, {
      playerId: player.id,
      state: getPublicState("player", player.id)
    });
  }

  if (request.method === "POST" && url.pathname === "/api/answer") {
    const body = await readBody(request);
    const playerId = String(body.playerId || "");
    const value = Number(body.value);
    const player = gameState.players.find((entry) => entry.id === playerId);
    const question = getQuestion();

    if (!player || !question || gameState.phase !== "question") {
      return json(response, 400, { error: "La partida no esta lista para responder." });
    }

    if (!Number.isInteger(value) || value < 1 || value > scaleOptions.length) {
      return json(response, 400, { error: "Valor invalido." });
    }

    player.answers[question.id] = value;
    recalculatePlayers();
    broadcast();

    return json(response, 200, {
      ok: true,
      state: getPublicState("player", player.id)
    });
  }

  if (request.method === "POST" && url.pathname === "/api/admin/start") {
    startGame();
    broadcast();
    return json(response, 200, { ok: true });
  }

  if (request.method === "POST" && url.pathname === "/api/admin/next") {
    nextStep();
    broadcast();
    return json(response, 200, { ok: true });
  }

  if (request.method === "POST" && url.pathname === "/api/admin/reset") {
    resetAll();
    broadcast();
    return json(response, 200, { ok: true });
  }

  if (request.method === "GET" && url.pathname === "/api/state") {
    const role = url.searchParams.get("role") || "player";
    const playerId = url.searchParams.get("playerId") || "";
    return json(response, 200, getPublicState(role, playerId));
  }

  return notFound(response);
}

function serveFile(response, filePath) {
  try {
    const normalizedPath = path.normalize(filePath);
    if (!normalizedPath.startsWith(PUBLIC_DIR)) {
      notFound(response);
      return;
    }

    const extension = path.extname(normalizedPath);
    const content = fs.readFileSync(normalizedPath);
    response.writeHead(200, {
      "Content-Type": mimeTypes[extension] || "application/octet-stream",
      "Cache-Control": "no-store"
    });
    response.end(content);
  } catch (error) {
    notFound(response);
  }
}

function resolvePublicPath(urlPathname) {
  if (urlPathname === "/") {
    return path.join(PUBLIC_DIR, "index.html");
  }
  if (urlPathname === "/admin") {
    return path.join(PUBLIC_DIR, "admin.html");
  }
  if (urlPathname === "/present") {
    return path.join(PUBLIC_DIR, "present.html");
  }
  return path.join(PUBLIC_DIR, urlPathname.replace(/^\/+/, ""));
}

const server = http.createServer(async (request, response) => {
  const url = new URL(request.url, `http://${request.headers.host}`);

  try {
    if (url.pathname.startsWith("/api/") || url.pathname === "/events" || url.pathname === "/health") {
      await handleApi(request, response, url);
      return;
    }

    const publicPath = resolvePublicPath(url.pathname);
    serveFile(response, publicPath);
  } catch (error) {
    json(response, 500, {
      error: error.message || "Error interno del servidor"
    });
  }
});

server.listen(PORT, () => {
  console.log(`Radar de Inteligencias listo en http://localhost:${PORT}`);
});
