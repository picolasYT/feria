(function () {
  const role = document.body.dataset.role || "player";
  const splash = document.getElementById("splash");
  const appRoot =
    document.getElementById("playerApp") ||
    document.getElementById("adminApp") ||
    document.getElementById("presentApp");
  const soundToggle = document.getElementById("soundToggle");

  const storageKey = "radar-inteligencias-player";
  const storedPlayer = loadStoredPlayer();
  const state = {
    role,
    playerId: storedPlayer?.playerId || "",
    playerName: storedPlayer?.playerName || "",
    me: null,
    game: null,
    answering: false,
    joining: false,
    muted: false,
    audioStarted: false
  };

  let eventSource = null;
  let reconnectTimer = null;

  setTimeout(() => {
    splash?.classList.add("is-hidden");
  }, 2000);

  initAudio();
  initRealtime();
  fetchInitialState();

  function loadStoredPlayer() {
    try {
      const raw = localStorage.getItem(storageKey);
      return raw ? JSON.parse(raw) : null;
    } catch (error) {
      return null;
    }
  }

  function saveStoredPlayer(playerId, playerName) {
    localStorage.setItem(
      storageKey,
      JSON.stringify({
        playerId,
        playerName
      })
    );
  }

  function fetchInitialState() {
    const url =
      role === "player"
        ? `/api/state?role=player&playerId=${encodeURIComponent(state.playerId)}`
        : `/api/state?role=${role}`;

    fetch(url)
      .then((response) => response.json())
      .then((payload) => {
        applyState(payload);
      })
      .catch(() => {
        renderError("No se pudo cargar el estado inicial.");
      });
  }

  function initRealtime() {
    if (eventSource) {
      eventSource.close();
    }
    if (reconnectTimer) {
      clearTimeout(reconnectTimer);
    }

    const search = new URLSearchParams({ role });
    if (state.playerId) {
      search.set("playerId", state.playerId);
    }

    eventSource = new EventSource(`/events?${search.toString()}`);
    eventSource.addEventListener("state", (event) => {
      applyState(JSON.parse(event.data));
    });
    eventSource.onerror = () => {
      reconnectTimer = setTimeout(initRealtime, 1500);
      eventSource?.close();
    };
  }

  function applyState(payload) {
    state.game = payload;
    if (Object.prototype.hasOwnProperty.call(payload, "me")) {
      state.me = payload.me;
    }
    render();
  }

  function render() {
    if (!state.game || !appRoot) {
      return;
    }

    if (role === "admin") {
      appRoot.innerHTML = renderAdmin();
      bindAdminEvents();
      return;
    }

    if (role === "present") {
      appRoot.innerHTML = renderPresent();
      return;
    }

    appRoot.innerHTML = renderPlayer();
    bindPlayerEvents();
  }

  function renderError(message) {
    if (!appRoot) {
      return;
    }
    appRoot.innerHTML = `<div class="empty-state">${escapeHtml(message)}</div>`;
  }

  function renderPlayer() {
    const game = state.game;
    const me = game.me || state.me;
    const currentQuestion = game.currentQuestion;
    const selectedValue = Number(me?.answers?.[currentQuestion?.id] || 0);

    if (!state.playerId || !me) {
      return `
        <div class="app-grid">
          <div class="card card--hero">
            <p class="eyebrow">Paso 1</p>
            <h2>Unete a la partida</h2>
            <p class="helper">Cada papa entra desde su celular, pone su nombre y responde las afirmaciones del 1 al 5.</p>
          </div>
          <form class="join-form" id="joinForm">
            <input class="input" id="playerName" name="playerName" maxlength="24" placeholder="Ejemplo: Papa de Sofi" value="${escapeHtml(state.playerName)}" />
            <button class="button" type="submit" ${state.joining ? "disabled" : ""}>Entrar a la sala</button>
          </form>
          <div class="stat-row">
            ${renderStat("Jugadores en sala", game.playerCount)}
            ${renderStat("Afirmaciones", game.questionCount)}
            ${renderStat("Inteligencias cargadas", game.intelligences.length)}
          </div>
        </div>
      `;
    }

    if (game.phase === "lobby") {
      return `
        <div class="app-grid">
          <div class="card card--hero">
            <p class="eyebrow">Sala lista</p>
            <h2>${escapeHtml(me.name)}, ya estas dentro</h2>
            <p class="lead">Espera a que el admin comience. Cuando arranque, iras viendo una afirmacion por vez con escala del 1 al 5.</p>
          </div>
          <div class="stat-row">
            ${renderStat("Jugadores conectados", game.playerCount)}
            ${renderStat("Tu avance", `${me.answeredCount || 0}/${game.questionCount}`)}
            ${renderStat("Inteligencias activas", game.intelligences.length)}
          </div>
          <div class="card">
            <p class="eyebrow">Participantes</p>
            ${
              game.playerCount
                ? `<div class="player-list">${(game.players || [])
                    .map(
                      (player) => `
                        <div class="player-pill">
                          <div class="${player.online ? "online-dot" : "offline-dot"}"></div>
                          <strong>${escapeHtml(player.name)}</strong>
                          <span class="muted">${player.online ? "En linea" : "Desconectado"}</span>
                        </div>
                      `
                    )
                    .join("")}</div>`
                : `<div class="empty-state">Todavia no hay jugadores en sala.</div>`
            }
          </div>
        </div>
      `;
    }

    if (game.phase === "question" && currentQuestion) {
      const answeredPlayers = currentQuestion.progress?.answeredPlayers || 0;
      const progress = game.playerCount > 0 ? Math.round((answeredPlayers / game.playerCount) * 100) : 0;
      return `
        <div class="app-grid">
          <div class="card question-card card--hero">
            <span class="question-label">Afirmacion ${game.currentQuestionIndex + 1} / ${game.questionCount}</span>
            <h2>${escapeHtml(currentQuestion.prompt)}</h2>
            <p class="muted">${escapeHtml(currentQuestion.categoryHint)} · item ${currentQuestion.statementIndex}/${currentQuestion.statementCount}</p>
            <div class="progress-bar"><span style="width:${progress}%"></span></div>
            <p class="muted">${answeredPlayers} de ${game.playerCount} jugadores ya respondieron.</p>
          </div>
          <div class="scale-legend">
            ${currentQuestion.scaleOptions
              .map(
                (option) => `
                  <div class="scale-legend__item">
                    <strong>${option.shortLabel}</strong>
                    <span>${escapeHtml(option.label)}</span>
                  </div>
                `
              )
              .join("")}
          </div>
          <div class="scale-grid">
            ${currentQuestion.scaleOptions
              .map((option) => renderScaleButton(option, selectedValue))
              .join("")}
          </div>
          <div class="card">
            <p class="eyebrow">Tu estado</p>
            <div class="stat-row">
              ${renderStat("Nombre", me.name)}
              ${renderStat("Categoria", currentQuestion.intelligenceLabel)}
              ${renderStat("Respuesta", selectedValue || "Sin marcar")}
            </div>
            ${
              selectedValue
                ? `<p class="feedback">Tu respuesta quedo registrada con valor ${selectedValue}. Puedes cambiarla antes de que el admin pase a la siguiente afirmacion.</p>`
                : `<p class="helper">Marca del 1 al 5 cuanto te representa esta afirmacion: 1 es muy poco y 5 es mucho.</p>`
            }
          </div>
        </div>
      `;
    }

    if (game.phase === "results") {
      return renderPlayerResults(game, me);
    }

    return `<div class="empty-state">La partida aun no comenzo.</div>`;
  }

  function renderPlayerResults(game, me) {
    const percentages = me?.percentages || {};
    const scores = me?.scores || {};
    const topIntelligence = me?.topIntelligence;

    return `
      <div class="app-grid">
        <div class="card card--hero">
          <p class="eyebrow">Resultado final</p>
          <h2>${escapeHtml(me.name)}, tu radar ya esta listo</h2>
          <p class="lead">
            Tu inteligencia mas marcada fue
            <span class="highlight">${escapeHtml(topIntelligence?.label || "Sin definir")}</span>
            con ${topIntelligence?.percentage || 0}%.
          </p>
        </div>
        <div class="card">
          <p class="eyebrow">Grafico personal</p>
          <div class="chart-list">
            ${game.intelligences
              .map((item) => renderChartItem(item, scores[item.id] || 0, percentages[item.id] || 0))
              .join("")}
          </div>
        </div>
        <div class="card">
          <p class="eyebrow">Top general</p>
          <div class="leaderboard">
            ${game.leaderboard.map((entry, index) => renderLeaderCard(entry, index + 1)).join("")}
          </div>
        </div>
      </div>
    `;
  }

  function renderAdmin() {
    const game = state.game;
    const currentQuestion = game.currentQuestion;
    const answeredPlayers = currentQuestion?.progress?.answeredPlayers || 0;

    return `
      <div class="app-grid admin-grid">
        <div class="app-grid">
          <div class="card card--hero">
            <p class="eyebrow">Panel de partida</p>
            <h2>${escapeHtml(game.appTitle)}</h2>
            <p class="helper">${escapeHtml(game.appSubtitle)}</p>
          </div>
          <div class="card admin-actions">
            <p class="eyebrow">Controles</p>
            <div class="button-row">
              <button class="button" type="button" data-admin-action="start">Comenzar partida</button>
              <button class="button button--secondary" type="button" data-admin-action="next">
                ${game.phase === "question" && game.currentQuestionIndex === game.questionCount - 1 ? "Cerrar y ver ranking" : "Siguiente afirmacion"}
              </button>
              <button class="button button--secondary" type="button" data-open-present>Modo presentar</button>
              <button class="button button--danger" type="button" data-admin-action="reset">Reiniciar desde 0</button>
            </div>
            <div class="meta-row">
              ${renderStat("Jugadores", game.playerCount)}
              ${renderStat("Estado", formatPhase(game.phase))}
              ${renderStat(
                "Afirmacion actual",
                game.phase === "question" ? `${game.currentQuestionIndex + 1}/${game.questionCount}` : "--"
              )}
              ${renderStat("Respuestas ahora", currentQuestion ? `${answeredPlayers}/${game.playerCount}` : "--")}
            </div>
            <p class="footer-note">
              La estructura ya queda lista para seguir cargando las otras inteligencias con el mismo formato de hoja.
            </p>
          </div>
          ${
            currentQuestion
              ? `
                <div class="card">
                  <p class="eyebrow">Afirmacion en curso</p>
                  <div class="question-card">
                    <span class="question-label">Afirmacion ${game.currentQuestionIndex + 1} / ${game.questionCount}</span>
                    <h2>${escapeHtml(currentQuestion.prompt)}</h2>
                    <p class="muted">${escapeHtml(currentQuestion.categoryHint)} · item ${currentQuestion.statementIndex}/${currentQuestion.statementCount}</p>
                    <div class="progress-bar">
                      <span style="width:${game.playerCount ? Math.round((answeredPlayers / game.playerCount) * 100) : 0}%"></span>
                    </div>
                    <div class="scale-stats-grid">
                      ${currentQuestion.scaleOptions
                        .map((option) => {
                          const count = currentQuestion.progress?.counts?.[option.value] || 0;
                          const width = game.playerCount ? Math.round((count / game.playerCount) * 100) : 0;
                          return renderScaleSummaryCard(option, count, width);
                        })
                        .join("")}
                    </div>
                  </div>
                </div>
              `
              : `
                <div class="card">
                  <p class="eyebrow">Afirmacion en curso</p>
                  <div class="empty-state">Cuando comiences la partida, aqui veras la distribucion de respuestas del 1 al 5.</div>
                </div>
              `
          }
          ${
            game.phase === "results"
              ? `
                <div class="card">
                  <p class="eyebrow">Ranking final</p>
                  <div class="leaderboard">
                    ${game.leaderboard.map((entry, index) => renderLeaderCard(entry, index + 1)).join("")}
                  </div>
                </div>
              `
              : ""
          }
        </div>
        <div class="app-grid">
          <div class="card">
            <p class="eyebrow">Jugadores actuales</p>
            ${
              game.playerCount
                ? `<div class="player-list">${(game.players || [])
                    .map(
                      (player) => `
                        <div class="player-pill">
                          <div class="${player.online ? "online-dot" : "offline-dot"}"></div>
                          <strong>${escapeHtml(player.name)}</strong>
                          <span class="muted">${player.completed ? "Termino todo" : `${player.answeredCount}/${game.questionCount} respuestas`}</span>
                        </div>
                      `
                    )
                    .join("")}</div>`
                : `<div class="empty-state">Todavia no entro nadie. Comparte la URL principal para que los papas se sumen.</div>`
            }
          </div>
          <div class="card">
            <p class="eyebrow">Carga actual</p>
            <div class="chart-list">
              ${game.intelligences
                .map(
                  (item) => `
                    <div class="mini-detail">
                      <strong>${escapeHtml(item.title)}</strong>
                      <span class="muted">${item.questionCount} items · maximo ${item.maxScore} puntos · factor x${item.multiplier}</span>
                    </div>
                  `
                )
                .join("")}
            </div>
          </div>
          <div class="card">
            <p class="eyebrow">Como usarlo</p>
            <p class="helper">1. Comparte la pagina principal para que entren desde el celular.</p>
            <p class="helper">2. Espera a ver los nombres en esta lista.</p>
            <p class="helper">3. Pulsa "Comenzar partida".</p>
            <p class="helper">4. Cada afirmacion se responde del 1 al 5.</p>
            <p class="helper">5. Al final cada jugador ve su porcentaje por inteligencia.</p>
          </div>
        </div>
      </div>
    `;
  }

  function renderPresent() {
    const game = state.game;
    const currentQuestion = game.currentQuestion;

    if (game.phase === "lobby") {
      return `
        <div class="present-grid">
          <div class="card card--hero present-question">
            <p class="eyebrow">Esperando inicio</p>
            <h1>${escapeHtml(game.appTitle)}</h1>
            <p class="lead">${escapeHtml(game.appSubtitle)}</p>
          </div>
          <div class="present-stats">
            ${renderStat("Jugadores en sala", game.playerCount)}
            ${renderStat("Afirmaciones", game.questionCount)}
            ${renderStat("Inteligencias activas", game.intelligences.length)}
          </div>
          <div class="card">
            <p class="eyebrow">Quienes ya estan</p>
            ${
              game.playerCount
                ? `<div class="player-list">${(game.players || [])
                    .map(
                      (player) => `
                        <div class="player-pill">
                          <strong>${escapeHtml(player.name)}</strong>
                          <span class="muted">${player.online ? "Conectado" : "En espera"}</span>
                        </div>
                      `
                    )
                    .join("")}</div>`
                : `<div class="empty-state">Todavia no hay jugadores conectados.</div>`
            }
          </div>
        </div>
      `;
    }

    if (game.phase === "question" && currentQuestion) {
      const answeredPlayers = currentQuestion.progress?.answeredPlayers || 0;
      return `
        <div class="present-stage">
          <div class="card card--hero present-question">
            <p class="eyebrow">${escapeHtml(currentQuestion.categoryHint)}</p>
            <span class="question-label">Afirmacion ${game.currentQuestionIndex + 1} / ${game.questionCount}</span>
            <h1>${escapeHtml(currentQuestion.prompt)}</h1>
            <p class="lead">Item ${currentQuestion.statementIndex} de ${currentQuestion.statementCount}</p>
            <div class="progress-bar"><span style="width:${game.playerCount ? Math.round((answeredPlayers / game.playerCount) * 100) : 0}%"></span></div>
            <p class="lead">${answeredPlayers} de ${game.playerCount} jugadores ya respondieron.</p>
          </div>
          <div class="scale-grid scale-grid--present">
            ${currentQuestion.scaleOptions
              .map(
                (option) => `
                  <div class="scale-button scale-button--display">
                    <strong>${option.shortLabel}</strong>
                    <span>${escapeHtml(option.label)}</span>
                  </div>
                `
              )
              .join("")}
          </div>
        </div>
      `;
    }

    if (game.phase === "results") {
      return `
        <div class="present-grid">
          <div class="card card--hero present-question">
            <p class="eyebrow">Ranking final</p>
            <h1>Top de inteligencias</h1>
            <p class="lead">Cada papa ya puede ver en su celular sus porcentajes finales por categoria.</p>
          </div>
          <div class="present-podium">
            ${game.leaderboard.slice(0, 6).map((entry, index) => renderLeaderCard(entry, index + 1)).join("")}
          </div>
        </div>
      `;
    }

    return `<div class="empty-state">La partida aun no comenzo.</div>`;
  }

  function renderScaleButton(option, selectedValue) {
    const selectedClass = selectedValue === option.value ? "is-selected" : "";
    return `
      <button
        class="scale-button ${selectedClass}"
        type="button"
        data-answer-value="${option.value}"
        ${state.answering ? "disabled" : ""}
      >
        <strong>${option.shortLabel}</strong>
        <span>${escapeHtml(option.label)}</span>
      </button>
    `;
  }

  function renderScaleSummaryCard(option, count, width) {
    return `
      <div class="leader-card">
        <div class="leader-card__top">
          <div>
            <p class="eyebrow">Valor ${option.shortLabel}</p>
            <h3>${escapeHtml(option.label)}</h3>
          </div>
          <div class="leader-rank">${option.shortLabel}</div>
        </div>
        <div class="mini-meter"><span style="width:${width}%"></span></div>
        <p class="helper">${count} respuestas</p>
      </div>
    `;
  }

  function renderLeaderCard(entry, rank) {
    return `
      <article class="leader-card">
        <div class="leader-card__top">
          <div>
            <p class="eyebrow">Puesto ${rank}</p>
            <h3>${escapeHtml(entry.name)}</h3>
          </div>
          <div class="leader-rank">${rank}</div>
        </div>
        <p class="muted">Destaca en <strong>${escapeHtml(entry.dominantIntelligence)}</strong></p>
        <div class="mini-meter"><span style="width:${entry.dominantPercentage}%"></span></div>
        <p class="helper">${entry.dominantPercentage}% de afinidad en su categoria mas alta</p>
      </article>
    `;
  }

  function renderChartItem(intelligence, score, percentage) {
    return `
      <div class="chart-item">
        <div class="chart-item__meta">
          <strong>${escapeHtml(intelligence.title)}</strong>
          <span>${score}/${intelligence.maxScore} · ${percentage}%</span>
        </div>
        <div class="chart-bar"><span style="width:${percentage}%; color:${escapeHtml(intelligence.color)}; background:${escapeHtml(intelligence.color)};"></span></div>
        <p class="muted">Factor de conversion: x${intelligence.multiplier} · ${escapeHtml(intelligence.description)}</p>
      </div>
    `;
  }

  function renderStat(label, value) {
    return `
      <div class="stat">
        <span class="stat__label">${escapeHtml(label)}</span>
        <span class="stat__value">${escapeHtml(value)}</span>
      </div>
    `;
  }

  function bindPlayerEvents() {
    const form = document.getElementById("joinForm");
    if (form) {
      form.addEventListener("submit", async (event) => {
        event.preventDefault();
        const input = document.getElementById("playerName");
        const name = input?.value?.trim() || "";
        if (!name) {
          input?.focus();
          return;
        }

        state.joining = true;
        render();
        try {
          const response = await fetch("/api/join", {
            method: "POST",
            headers: {
              "Content-Type": "application/json"
            },
            body: JSON.stringify({
              name,
              playerId: state.playerId
            })
          });
          const payload = await response.json();
          if (!response.ok) {
            throw new Error(payload.error || "No se pudo entrar");
          }
          state.playerId = payload.playerId;
          state.playerName = name;
          state.me = payload.state.me;
          saveStoredPlayer(payload.playerId, name);
          initRealtime();
          applyState(payload.state);
        } catch (error) {
          alert(error.message);
        } finally {
          state.joining = false;
          render();
        }
      });
    }

    document.querySelectorAll("[data-answer-value]").forEach((button) => {
      button.addEventListener("click", async () => {
        const value = Number(button.getAttribute("data-answer-value"));
        if (!value || !state.playerId) {
          return;
        }

        state.answering = true;
        render();
        try {
          const response = await fetch("/api/answer", {
            method: "POST",
            headers: {
              "Content-Type": "application/json"
            },
            body: JSON.stringify({
              playerId: state.playerId,
              value
            })
          });
          const payload = await response.json();
          if (!response.ok) {
            throw new Error(payload.error || "No se pudo registrar la respuesta");
          }
          applyState(payload.state);
        } catch (error) {
          alert(error.message);
        } finally {
          state.answering = false;
          render();
        }
      });
    });
  }

  function bindAdminEvents() {
    document.querySelectorAll("[data-admin-action]").forEach((button) => {
      button.addEventListener("click", async () => {
        const action = button.getAttribute("data-admin-action");
        if (!action) {
          return;
        }
        if (action === "reset") {
          const confirmed = window.confirm("Esto va a borrar jugadores, respuestas y dejar la partida desde cero.");
          if (!confirmed) {
            return;
          }
        }
        const endpoint =
          action === "start"
            ? "/api/admin/start"
            : action === "next"
              ? "/api/admin/next"
              : "/api/admin/reset";
        const response = await fetch(endpoint, {
          method: "POST"
        });
        if (!response.ok) {
          alert("No se pudo ejecutar la accion.");
        }
      });
    });

    const presentButton = document.querySelector("[data-open-present]");
    if (presentButton) {
      presentButton.addEventListener("click", () => {
        window.open("/present", "_blank");
      });
    }
  }

  function formatPhase(phase) {
    if (phase === "lobby") {
      return "Lobby";
    }
    if (phase === "question") {
      return "Afirmaciones";
    }
    if (phase === "results") {
      return "Resultados";
    }
    return phase;
  }

  function escapeHtml(value) {
    return String(value ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#39;");
  }

  function initAudio() {
    let audioContext = null;
    let masterGain = null;
    let intervalId = null;

    soundToggle?.addEventListener("click", async () => {
      state.muted = !state.muted;
      updateSoundLabel();
      if (!state.audioStarted && !state.muted) {
        await startAudio();
      } else if (masterGain) {
        masterGain.gain.value = state.muted ? 0 : 0.035;
      }
    });

    updateSoundLabel();

    document.addEventListener(
      "pointerdown",
      async () => {
        if (!state.audioStarted && !state.muted) {
          await startAudio();
        }
      },
      { once: true }
    );

    async function startAudio() {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) {
        state.audioStarted = true;
        return;
      }
      audioContext = new AudioContextClass();
      masterGain = audioContext.createGain();
      masterGain.gain.value = 0.035;
      masterGain.connect(audioContext.destination);
      scheduleChord();
      intervalId = window.setInterval(scheduleChord, 1800);
      state.audioStarted = true;
    }

    function scheduleChord() {
      if (!audioContext || !masterGain) {
        return;
      }
      const now = audioContext.currentTime;
      const notes = [220, 277.18, 329.63, 440];
      notes.forEach((frequency, index) => {
        const oscillator = audioContext.createOscillator();
        const gain = audioContext.createGain();
        oscillator.type = index % 2 === 0 ? "sine" : "triangle";
        oscillator.frequency.value = frequency;
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.exponentialRampToValueAtTime(0.02, now + 0.18 + index * 0.03);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.6);
        oscillator.connect(gain);
        gain.connect(masterGain);
        oscillator.start(now);
        oscillator.stop(now + 1.65);
      });
    }

    function updateSoundLabel() {
      if (!soundToggle) {
        return;
      }
      soundToggle.textContent = state.muted ? "Musica OFF" : "Musica ON";
    }

    window.addEventListener("beforeunload", () => {
      if (eventSource) {
        eventSource.close();
      }
      if (reconnectTimer) {
        clearTimeout(reconnectTimer);
      }
      if (intervalId) {
        clearInterval(intervalId);
      }
      if (audioContext) {
        audioContext.close();
      }
    });
  }
})();
