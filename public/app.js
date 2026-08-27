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
    localStorage.setItem(storageKey, JSON.stringify({ playerId, playerName }));
  }

  function fetchInitialState() {
    const url =
      role === "player"
        ? `/api/state?role=player&playerId=${encodeURIComponent(state.playerId)}`
        : `/api/state?role=${role}`;

    fetch(url)
      .then((response) => response.json())
      .then((payload) => applyState(payload))
      .catch(() => renderError("No se pudo cargar el estado inicial."));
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
    appRoot.innerHTML = `<div class="empty-state">${escapeHtml(message)}</div>`;
  }

  function renderPlayer() {
    const game = state.game;
    const me = game.me || state.me;

    if (state.joining && !me) {
      return renderPlayerWaiting(game, state.playerName, true);
    }

    if (!state.playerId || !me) {
      return renderPlayerEntry(game);
    }

    if (game.phase === "lobby") {
      return renderPlayerWaiting(game, me.name, false);
    }

    if (game.phase === "question" && game.currentQuestion) {
      return renderPlayerQuestion(game, me);
    }

    if (game.phase === "results") {
      return renderPlayerResults(game, me);
    }

    return `<div class="empty-state">La partida aun no comenzo.</div>`;
  }

  function renderPlayerEntry(game) {
    return `
      <div class="entry-shell">
        <section class="entry-card">
          <p class="eyebrow">Ingreso del participante</p>
          <h2>Escribe tu nombre</h2>
          <p class="entry-copy">Responderas ${game.questionCount} afirmaciones cortas para descubrir tu perfil de inteligencias.</p>
          <form class="join-form" id="joinForm">
            <input class="input input--entry" id="playerName" name="playerName" maxlength="24" placeholder="Ejemplo: Papa de Sofi" value="${escapeHtml(state.playerName)}" />
            <button class="button button--primary" type="submit" ${state.joining ? "disabled" : ""}>Continuar</button>
          </form>
          <div class="entry-note">
            <span>${game.intelligences.length} inteligencias</span>
            <span>${game.questionCount} afirmaciones</span>
            <span>escala 1 a 5</span>
          </div>
        </section>
      </div>
    `;
  }

  function renderPlayerWaiting(game, playerName, isConnecting) {
    const creatorsLine = formatCreators(game.creators || []);
    const statusText = isConnecting ? "Conectando a la sala" : "Esperando al admin";
    const players = game.playerCount || 0;

    return `
      <div class="waiting-shell">
        <section class="waiting-card">
          <div class="status-pill">${escapeHtml(statusText)}</div>
          <div class="loading-orb">
            <span></span>
            <span></span>
            <span></span>
          </div>
          <h2>${escapeHtml(playerName || "Participante")}, ya casi</h2>
          <p class="lead waiting-copy">
            ${
              isConnecting
                ? "Estamos registrando tu nombre para sumarte a la experiencia."
                : "Tu ingreso fue registrado. En cuanto el admin comience, veras la primera afirmacion en esta pantalla."
            }
          </p>

          <div class="terminal-card">
            ${renderTypeLine("Bienvenidos a Radar de Inteligencias", 38, 0.2)}
            ${renderTypeLine(`Experiencia creada por ${creatorsLine}`, Math.max(34, `Experiencia creada por ${creatorsLine}`.length), 1.9)}
          </div>

          <div class="waiting-stats">
            ${renderStatCard("Jugadores en sala", players)}
            ${renderStatCard("Estado", isConnecting ? "Conectando" : "Listo")}
          </div>
        </section>
      </div>
    `;
  }

  function renderPlayerQuestion(game, me) {
    const question = game.currentQuestion;
    const selectedValue = Number(me?.answers?.[question.id] || 0);
    const answeredPlayers = question.progress?.answeredPlayers || 0;
    const responseProgress = game.playerCount > 0 ? Math.round((answeredPlayers / game.playerCount) * 100) : 0;

    return `
      <div class="scene-grid">
        <section class="question-hero" style="--topic:${escapeHtml(question.intelligenceColor)}">
          <div class="question-hero__main">
            <p class="eyebrow">Categoria actual</p>
            <div class="topic-chip" style="--topic:${escapeHtml(question.intelligenceColor)}">${escapeHtml(question.categoryHint)}</div>
            <h2>${escapeHtml(question.prompt)}</h2>
            <p class="lead">${escapeHtml(question.intelligenceDescription)}</p>
          </div>
          <div class="question-hero__side">
            <div class="meter-card">
              <span class="meter-card__label">Afirmacion</span>
              <strong>${game.currentQuestionIndex + 1}/${game.questionCount}</strong>
              <small>Item ${question.statementIndex}/${question.statementCount}</small>
            </div>
            <div class="meter-card">
              <span class="meter-card__label">Sala</span>
              <strong>${answeredPlayers}/${game.playerCount}</strong>
              <small>ya respondieron</small>
            </div>
          </div>
          <div class="progress-bar progress-bar--hero"><span style="width:${responseProgress}%"></span></div>
        </section>

        <section class="card">
          <div class="scale-band">
            ${question.scaleOptions.map((option) => renderScaleLegendCard(option)).join("")}
          </div>
          <div class="scale-grid scale-grid--answer">
            ${question.scaleOptions.map((option) => renderScaleButton(option, selectedValue)).join("")}
          </div>
        </section>

        <section class="overview-grid">
          ${renderStatCard("Tu nombre", me.name)}
          ${renderStatCard("Categoria", question.intelligenceLabel)}
          ${renderStatCard("Tu respuesta", selectedValue || "Sin marcar")}
        </section>
      </div>
    `;
  }

  function renderPlayerResults(game, me) {
    const percentages = me?.percentages || {};
    const scores = me?.scores || {};
    const topIntelligence = me?.topIntelligence;
    const topData = game.intelligences.find((item) => item.id === topIntelligence?.id);

    return `
      <div class="scene-grid">
        <section class="hero-card hero-card--result" style="--topic:${escapeHtml(topData?.color || "#7da0ca")}">
          <div class="hero-card__content">
            <p class="eyebrow">Resultado final</p>
            <h2>${escapeHtml(me.name)}, este es tu perfil</h2>
            <p class="lead">
              Tu inteligencia mas alta fue
              <strong>${escapeHtml(topIntelligence?.label || "Sin definir")}</strong>
              con ${topIntelligence?.percentage || 0}%.
            </p>
          </div>
          <div class="hero-card__aside">
            <div class="score-highlight">
              <span>Perfil dominante</span>
              <strong>${topIntelligence?.percentage || 0}%</strong>
            </div>
          </div>
        </section>

        <section class="card">
          <div class="section-head">
            <div>
              <p class="eyebrow">Tu grafico</p>
              <h3>Distribucion del perfil</h3>
            </div>
          </div>
          ${renderProfilePie(game.intelligences, scores, percentages, topIntelligence)}
        </section>

        <section class="card">
          <div class="section-head">
            <div>
              <p class="eyebrow">Detalle</p>
              <h3>Resultado por inteligencia</h3>
            </div>
          </div>
          <div class="chart-list">
            ${game.intelligences
              .map((item) => renderChartItem(item, scores[item.id] || 0, percentages[item.id] || 0))
              .join("")}
          </div>
        </section>

        <section class="card">
          <div class="section-head">
            <div>
              <p class="eyebrow">Ranking final</p>
              <h3>Top general</h3>
            </div>
          </div>
          <div class="leaderboard">
            ${game.leaderboard.map((entry, index) => renderLeaderCard(entry, index + 1)).join("")}
          </div>
        </section>
      </div>
    `;
  }

  function renderAdmin() {
    const game = state.game;
    const question = game.currentQuestion;
    const answeredPlayers = question?.progress?.answeredPlayers || 0;

    return `
      <div class="scene-grid">
        <section class="hero-card hero-card--admin">
          <div class="hero-card__content">
            <p class="eyebrow">Panel admin</p>
            <h2>${escapeHtml(game.appTitle)}</h2>
            <p class="lead">${escapeHtml(game.appSubtitle)}</p>
          </div>
          <div class="hero-card__aside">
            <div class="button-row">
              <button class="button button--primary" type="button" data-admin-action="start">Comenzar</button>
              <button class="button button--ghost" type="button" data-admin-action="next">
                ${game.phase === "question" && game.currentQuestionIndex === game.questionCount - 1 ? "Cerrar ranking" : "Siguiente"}
              </button>
              <button class="button button--ghost" type="button" data-open-present>Presentar</button>
              <button class="button button--danger" type="button" data-admin-action="reset">Reiniciar</button>
            </div>
          </div>
        </section>

        <section class="overview-grid overview-grid--admin">
          ${renderStatCard("Jugadores", game.playerCount)}
          ${renderStatCard("Estado", formatPhase(game.phase))}
          ${renderStatCard("Afirmacion", game.phase === "question" ? `${game.currentQuestionIndex + 1}/${game.questionCount}` : "--")}
          ${renderStatCard("Respuestas", question ? `${answeredPlayers}/${game.playerCount}` : "--")}
        </section>

        <section class="split-grid split-grid--admin">
          <div class="card">
            <div class="section-head">
              <div>
                <p class="eyebrow">Monitor</p>
                <h3>${question ? "Afirmacion actual" : "Esperando inicio"}</h3>
              </div>
            </div>
            ${
              question
                ? `
                  <div class="question-monitor" style="--topic:${escapeHtml(question.intelligenceColor)}">
                    <div class="topic-chip" style="--topic:${escapeHtml(question.intelligenceColor)}">${escapeHtml(question.categoryHint)}</div>
                    <h3>${escapeHtml(question.prompt)}</h3>
                    <p class="helper">${escapeHtml(question.intelligenceDescription)}</p>
                    <div class="progress-bar"><span style="width:${game.playerCount ? Math.round((answeredPlayers / game.playerCount) * 100) : 0}%"></span></div>
                    <div class="scale-summary-grid">
                      ${question.scaleOptions
                        .map((option) => {
                          const count = question.progress?.counts?.[option.value] || 0;
                          const width = game.playerCount ? Math.round((count / game.playerCount) * 100) : 0;
                          return renderScaleSummaryCard(option, count, width);
                        })
                        .join("")}
                    </div>
                  </div>
                `
                : `<div class="empty-state">Pulsa "Comenzar" cuando todos los jugadores esten listos.</div>`
            }
          </div>

          <div class="stack-grid">
            <div class="card">
              <div class="section-head">
                <div>
                  <p class="eyebrow">Jugadores</p>
                  <h3>Estado actual</h3>
                </div>
              </div>
              ${
                game.playerCount
                  ? `<div class="player-stack">${(game.players || []).map((player) => renderPlayerPill(player, game.questionCount)).join("")}</div>`
                  : `<div class="empty-state">Todavia no entro nadie. Comparte la URL principal.</div>`
              }
            </div>

            <div class="card">
              <div class="section-head">
                <div>
                  <p class="eyebrow">Mapa de categorias</p>
                  <h3>5 afirmaciones por inteligencia</h3>
                </div>
              </div>
              <div class="intelligence-grid intelligence-grid--tight">
                ${game.intelligences.map((item) => renderIntelligenceCard(item, true)).join("")}
              </div>
            </div>
          </div>
        </section>

        ${
          game.phase === "results"
            ? `
              <section class="card">
                <div class="section-head">
                  <div>
                    <p class="eyebrow">Resultados</p>
                    <h3>Ranking final</h3>
                  </div>
                </div>
                <div class="leaderboard">
                  ${game.leaderboard.map((entry, index) => renderLeaderCard(entry, index + 1)).join("")}
                </div>
              </section>
            `
            : ""
        }
      </div>
    `;
  }

  function renderPresent() {
    const game = state.game;
    const question = game.currentQuestion;

    if (game.phase === "lobby") {
      return `
        <div class="scene-grid scene-grid--present">
          <section class="hero-card hero-card--present">
            <div class="hero-card__content">
              <p class="eyebrow">Pantalla principal</p>
              <h1>${escapeHtml(game.appTitle)}</h1>
              <p class="lead">${escapeHtml(game.appSubtitle)}</p>
            </div>
            <div class="hero-card__stats">
              ${renderMiniStat(String(game.playerCount), "jugadores")}
              ${renderMiniStat(String(game.questionCount), "afirmaciones")}
              ${renderMiniStat(String(game.intelligences.length), "categorias")}
            </div>
          </section>
          <section class="card">
            <div class="intelligence-grid">
              ${game.intelligences.map((item) => renderIntelligenceCard(item)).join("")}
            </div>
          </section>
        </div>
      `;
    }

    if (game.phase === "question" && question) {
      const answeredPlayers = question.progress?.answeredPlayers || 0;
      const responseProgress = game.playerCount > 0 ? Math.round((answeredPlayers / game.playerCount) * 100) : 0;
      return `
        <div class="scene-grid scene-grid--present">
          <section class="question-hero question-hero--present" style="--topic:${escapeHtml(question.intelligenceColor)}">
            <div class="question-hero__main">
              <p class="eyebrow">${escapeHtml(question.categoryHint)}</p>
              <h1>${escapeHtml(question.prompt)}</h1>
              <p class="lead">${escapeHtml(question.intelligenceDescription)}</p>
            </div>
            <div class="question-hero__side">
              <div class="meter-card">
                <span class="meter-card__label">Item</span>
                <strong>${question.statementIndex}/${question.statementCount}</strong>
                <small>de esta categoria</small>
              </div>
              <div class="meter-card">
                <span class="meter-card__label">Total</span>
                <strong>${game.currentQuestionIndex + 1}/${game.questionCount}</strong>
                <small>de la experiencia</small>
              </div>
            </div>
            <div class="progress-bar progress-bar--hero"><span style="width:${responseProgress}%"></span></div>
          </section>

          <section class="scale-grid scale-grid--present">
            ${question.scaleOptions
              .map(
                (option) => `
                  <div class="scale-button scale-button--display" data-value="${option.value}">
                    <strong>${option.shortLabel}</strong>
                    <span>${escapeHtml(option.label)}</span>
                    <small>${escapeHtml(option.hint)}</small>
                  </div>
                `
              )
              .join("")}
          </section>
        </div>
      `;
    }

    if (game.phase === "results") {
      return `
        <div class="scene-grid scene-grid--present">
          <section class="hero-card hero-card--present">
            <div class="hero-card__content">
              <p class="eyebrow">Cierre final</p>
              <h1>Ranking de perfiles</h1>
              <p class="lead">Cada jugador ya puede ver en su celular el porcentaje obtenido en cada inteligencia.</p>
            </div>
          </section>
          <section class="leaderboard leaderboard--present">
            ${game.leaderboard.slice(0, 8).map((entry, index) => renderLeaderCard(entry, index + 1)).join("")}
          </section>
        </div>
      `;
    }

    return `<div class="empty-state">La partida aun no comenzo.</div>`;
  }

  function renderPlayerPill(player, totalQuestions) {
    const status = player.completed
      ? "Completado"
      : totalQuestions
        ? `${player.answeredCount}/${totalQuestions} respuestas`
        : player.online
          ? "En linea"
          : "Desconectado";

    return `
      <div class="player-pill">
        <div class="player-pill__row">
          <div class="${player.online ? "online-dot" : "offline-dot"}"></div>
          <strong>${escapeHtml(player.name)}</strong>
        </div>
        <span class="muted">${escapeHtml(status)}</span>
      </div>
    `;
  }

  function renderIntelligenceCard(item, compact) {
    return `
      <article class="intelligence-card ${compact ? "intelligence-card--compact" : ""}" style="--topic:${escapeHtml(item.color)}">
        <span class="intelligence-card__bar"></span>
        <div class="intelligence-card__head">
          <h4>${escapeHtml(item.title)}</h4>
          <span>${item.questionCount} x 5</span>
        </div>
        <p>${escapeHtml(item.description)}</p>
      </article>
    `;
  }

  function renderScaleLegendCard(option) {
    return `
      <div class="scale-legend-card" data-value="${option.value}">
        <strong>${option.shortLabel}</strong>
        <span>${escapeHtml(option.label)}</span>
        <small>${escapeHtml(option.hint)}</small>
      </div>
    `;
  }

  function renderScaleButton(option, selectedValue) {
    const selectedClass = selectedValue === option.value ? "is-selected" : "";
    return `
      <button
        class="scale-button ${selectedClass}"
        type="button"
        data-value="${option.value}"
        data-answer-value="${option.value}"
        ${state.answering ? "disabled" : ""}
      >
        <strong>${option.shortLabel}</strong>
        <span>${escapeHtml(option.label)}</span>
        <small>${escapeHtml(option.hint)}</small>
      </button>
    `;
  }

  function renderScaleSummaryCard(option, count, width) {
    return `
      <div class="summary-card" data-value="${option.value}">
        <div class="summary-card__row">
          <strong>${option.shortLabel}</strong>
          <span>${escapeHtml(option.label)}</span>
        </div>
        <div class="mini-meter"><span style="width:${width}%"></span></div>
        <small>${count} respuestas</small>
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
        <p class="muted">Perfil mas fuerte: <strong>${escapeHtml(entry.dominantIntelligence)}</strong></p>
        <div class="mini-meter"><span style="width:${entry.dominantPercentage}%"></span></div>
        <p class="helper">${entry.dominantPercentage}% en su categoria mas alta</p>
      </article>
    `;
  }

  function renderProfilePie(intelligences, scores, percentages, topIntelligence) {
    const gradient = buildPieGradient(intelligences, scores);

    return `
      <div class="pie-layout">
        <div class="pie-shell">
          <div class="pie-chart" style="background:${gradient}">
            <div class="pie-chart__inner">
              <span>Top</span>
              <strong>${topIntelligence?.percentage || 0}%</strong>
              <small>${escapeHtml(topIntelligence?.label || "Sin definir")}</small>
            </div>
          </div>
        </div>
        <div class="pie-legend">
          ${intelligences
            .map((item) => {
              const score = scores[item.id] || 0;
              const percentage = percentages[item.id] || 0;
              return `
                <div class="pie-legend__item">
                  <span class="pie-legend__swatch" style="background:${escapeHtml(item.color)}"></span>
                  <div>
                    <strong>${escapeHtml(item.title)}</strong>
                    <small>${score}/${item.maxScore} puntos - ${percentage}%</small>
                  </div>
                </div>
              `;
            })
            .join("")}
        </div>
      </div>
    `;
  }

  function buildPieGradient(intelligences, scores) {
    const total = intelligences.reduce((sum, item) => sum + Number(scores[item.id] || 0), 0);
    if (total <= 0) {
      return "conic-gradient(#052659 0deg 360deg)";
    }

    let current = 0;
    const segments = intelligences.map((item) => {
      const value = Number(scores[item.id] || 0);
      const span = (value / total) * 360;
      const start = current;
      const end = current + span;
      current = end;
      return `${item.color} ${start}deg ${end}deg`;
    });

    if (current < 360) {
      segments.push(`${intelligences[intelligences.length - 1].color} ${current}deg 360deg`);
    }

    return `conic-gradient(${segments.join(",")})`;
  }

  function renderChartItem(intelligence, score, percentage) {
    return `
      <div class="chart-item">
        <div class="chart-item__meta">
          <strong>${escapeHtml(intelligence.title)}</strong>
          <span>${score}/${intelligence.maxScore} - ${percentage}%</span>
        </div>
        <div class="chart-bar"><span style="width:${percentage}%; color:${escapeHtml(intelligence.color)}; background:${escapeHtml(intelligence.color)};"></span></div>
        <p class="muted">${escapeHtml(intelligence.description)}</p>
      </div>
    `;
  }

  function renderMiniStat(value, label) {
    return `
      <div class="mini-stat">
        <strong>${escapeHtml(value)}</strong>
        <span>${escapeHtml(label)}</span>
      </div>
    `;
  }

  function renderStatCard(label, value) {
    return `
      <div class="stat-card">
        <span class="stat-card__label">${escapeHtml(label)}</span>
        <strong class="stat-card__value">${escapeHtml(value)}</strong>
      </div>
    `;
  }

  function renderTypeLine(text, charCount, delaySeconds) {
    return `
      <p class="type-line" style="--chars:${charCount}; --delay:${delaySeconds}s;">
        ${escapeHtml(text)}
      </p>
    `;
  }

  function formatCreators(creators) {
    if (!creators.length) {
      return "el equipo";
    }
    if (creators.length === 1) {
      return creators[0];
    }
    return `${creators.slice(0, -1).join(", ")} y ${creators[creators.length - 1]}`;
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

        state.playerName = name;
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

        const response = await fetch(endpoint, { method: "POST" });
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
      return "En juego";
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
        masterGain.gain.value = state.muted ? 0 : 0.03;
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
      masterGain.gain.value = 0.03;
      masterGain.connect(audioContext.destination);
      scheduleChord();
      intervalId = window.setInterval(scheduleChord, 2200);
      state.audioStarted = true;
    }

    function scheduleChord() {
      if (!audioContext || !masterGain) {
        return;
      }
      const now = audioContext.currentTime;
      const notes = [130.81, 164.81, 196, 261.63];
      notes.forEach((frequency, index) => {
        const oscillator = audioContext.createOscillator();
        const gain = audioContext.createGain();
        oscillator.type = index % 2 === 0 ? "triangle" : "sine";
        oscillator.frequency.value = frequency;
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.exponentialRampToValueAtTime(0.015, now + 0.25 + index * 0.03);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.9);
        oscillator.connect(gain);
        gain.connect(masterGain);
        oscillator.start(now);
        oscillator.stop(now + 2);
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
