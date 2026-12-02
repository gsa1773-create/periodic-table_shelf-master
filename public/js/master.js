(function () {
  const socket = io({
    transports: ['websocket', 'polling'],
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 10000,
    randomizationFactor: 0.5,
    timeout: 20000
  });

  const { CATEGORIES, getGridSpec, getProductById, formatPrice, applyPriceMap, getCategorySamples } = window.ShelfProducts;
  const { renderProductSVG } = window.ShelfIllustrations;
  const Sound = window.ShelfSound;

  const views = {
    lobby: document.getElementById('viewLobby'),
    intro: document.getElementById('viewIntro'),
    game: document.getElementById('viewGame'),
    ceremony: document.getElementById('viewCeremony'),
    comparison: document.getElementById('viewComparison'),
    lesson: document.getElementById('viewLesson')
  };

  const els = {
    headerStudentCount: document.getElementById('headerStudentCount'),
    btnMute: document.getElementById('btnMute'),
    btnFullscreen: document.getElementById('btnFullscreen'),
    btnResetLobby: document.getElementById('btnResetLobby'),

    // 대기실 & 상시 QR
    qrImage: document.getElementById('qrImage'),
    floatingQrRail: document.getElementById('floatingQrRail'),
    floatingQrCard: document.getElementById('floatingQrCard'),
    floatingQrImage: document.getElementById('floatingQrImage'),
    joinUrlText: document.getElementById('joinUrlText'),
    serverStatusBar: document.getElementById('serverStatusBar'),
    serverStatusText: document.getElementById('serverStatusText'),
    btnCopyUrl: document.getElementById('btnCopyUrl'),
    lobbyCount: document.getElementById('lobbyCount'),
    rosterGrid: document.getElementById('rosterGrid'),
    btnKickAll: document.getElementById('btnKickAll'),
    btnMode8x4: document.getElementById('btnMode8x4'),
    btnMode8x3: document.getElementById('btnMode8x3'),
    btnStartStage1: document.getElementById('btnStartStage1'),
    btnStartStage2Direct: document.getElementById('btnStartStage2Direct'),

    // 게임 소개
    introSubtext: document.getElementById('introSubtext'),
    introCategoryGrid: document.getElementById('introCategoryGrid'),
    btnIntroToStage1: document.getElementById('btnIntroToStage1'),
    btnIntroBackLobby: document.getElementById('btnIntroBackLobby'),

    // 게임 화면
    stageBadge: document.getElementById('stageBadge'),
    roundIndicator: document.getElementById('roundIndicator'),
    missionText: document.getElementById('missionText'),
    timerValue: document.getElementById('timerValue'),
    timerBarFill: document.getElementById('timerBarFill'),
    shelfRuleCaption: document.getElementById('shelfRuleCaption'),
    solvedCountText: document.getElementById('solvedCountText'),
    masterShelfGrid: document.getElementById('masterShelfGrid'),
    masterStage2Board: document.getElementById('masterStage2Board'),
    masterColumnsGrid: document.getElementById('masterColumnsGrid'),
    answerRevealToast: document.getElementById('answerRevealToast'),
    answerRevealThumb: document.getElementById('answerRevealThumb'),
    answerRevealTitle: document.getElementById('answerRevealTitle'),
    answerRevealMeta: document.getElementById('answerRevealMeta'),

    shelfOverlay: document.getElementById('shelfOverlay'),
    overlayReadyCard: document.getElementById('overlayReadyCard'),
    readyStagePill: document.getElementById('readyStagePill'),
    readyTitle: document.getElementById('readyTitle'),
    readyDesc: document.getElementById('readyDesc'),
    btnOverlayStartRound: document.getElementById('btnOverlayStartRound'),
    overlayCountdown: document.getElementById('overlayCountdown'),

    controlHint: document.getElementById('controlHint'),
    btnEndRoundEarly: document.getElementById('btnEndRoundEarly'),
    btnNextRound: document.getElementById('btnNextRound'),
    btnShowMidResult: document.getElementById('btnShowMidResult'),
    btnShowStageResult: document.getElementById('btnShowStageResult'),

    sidebarStatusBadge: document.getElementById('sidebarStatusBadge'),
    roundLbList: document.getElementById('roundLbList'),

    // 시상식
    ceremonyStageBadge: document.getElementById('ceremonyStageBadge'),
    ceremonyHeading: document.getElementById('ceremonyHeading'),
    ceremonySubtext: document.getElementById('ceremonySubtext'),
    podiumWrap: document.getElementById('podiumWrap'),
    ceremonyRestGrid: document.getElementById('ceremonyRestGrid'),
    btnResumeRound5: document.getElementById('btnResumeRound5'),
    btnGoStage2: document.getElementById('btnGoStage2'),
    btnGoComparison: document.getElementById('btnGoComparison'),
    btnBackToLobbyFromCeremony: document.getElementById('btnBackToLobbyFromCeremony'),

    // 비교 & 통합 순위 화면
    compS1TotalLabel: document.getElementById('compS1TotalLabel'),
    compS2TotalLabel: document.getElementById('compS2TotalLabel'),
    compS1Bar: document.getElementById('compS1Bar'),
    compS2Bar: document.getElementById('compS2Bar'),
    compS1Sub: document.getElementById('compS1Sub'),
    compS2Sub: document.getElementById('compS2Sub'),
    compSavedTotal: document.getElementById('compSavedTotal'),
    compReductionPct: document.getElementById('compReductionPct'),
    compSavedPerPlayer: document.getElementById('compSavedPerPlayer'),
    compPerRoundDiff: document.getElementById('compPerRoundDiff'),
    compRankingsGrid: document.getElementById('compRankingsGrid'),
    compCombinedList: document.getElementById('compCombinedList'),
    compSavedList: document.getElementById('compSavedList'),
    btnPlayAgainKeep: document.getElementById('btnPlayAgainKeep'),
    btnGoLesson: document.getElementById('btnGoLesson'),

    // 독립 수업 정리 (주기율표 원리) 화면
    lessonExperimentBanner: document.getElementById('lessonExperimentBanner'),
    btnLessonBackComp: document.getElementById('btnLessonBackComp'),
    btnLessonPlayAgainKeep: document.getElementById('btnLessonPlayAgainKeep'),
    btnPlayAgainClear: document.getElementById('btnPlayAgainClear')
  };

  let currentState = null;
  let serverTimeOffset = 0;
  let timerRaf = null;
  let lastLayoutKey = '';
  let currentJoinUrl = '';
  let serverMode = 'cloud';
  let introRendered = false;

  let activeRoundKey = '';
  let lastCountdownNumShown = null;
  let missionRevealedForRound = false;

  document.addEventListener('pointerdown', () => Sound.unlock(), { once: true });

  function syncClock() {
    if (!socket.connected) return;
    const samples = [];
    let count = 0;
    const pingOnce = () => {
      const t0 = Date.now();
      socket.emit('clock:sync', { clientSentAt: t0 }, (res) => {
        if (!res || typeof res.serverTime !== 'number') return;
        const t1 = Date.now();
        const rtt = t1 - t0;
        samples.push({ rtt, offset: res.serverTime - (t0 + rtt / 2) });
        count++;
        if (count < 3) {
          setTimeout(pingOnce, 120);
        } else {
          samples.sort((a, b) => a.rtt - b.rtt);
          serverTimeOffset = samples[0].offset;
        }
      });
    };
    pingOnce();
  }

  function getServerNow() {
    return Date.now() + serverTimeOffset;
  }

  function updateServerStatusUI(connected) {
    if (connected) {
      els.serverStatusBar.className = 'tunnel-status-bar state-connected';
      els.serverStatusText.textContent =
        serverMode === 'cloud'
          ? '클라우드 웹 서버 정상 연결됨 (즉시 입장 가능)'
          : '로컬 서버 정상 연결됨 (같은 Wi-Fi 접속 가능)';
    } else {
      els.serverStatusBar.className = 'tunnel-status-bar state-error';
      els.serverStatusText.textContent = '서버 연결 재시도 중...';
    }
  }

  // 현재 접속된 실제 도메인(window.location.origin) 자동 인식 QR 생성
  async function loadQrInfo() {
    try {
      const origin = encodeURIComponent(window.location.origin);
      const res = await fetch(`/api/qr?origin=${origin}`);
      const data = await res.json();
      currentJoinUrl = data.joinUrl;
      serverMode = data.mode || 'cloud';
      els.qrImage.src = data.qrDataUrl;
      if (els.floatingQrImage) els.floatingQrImage.src = data.qrDataUrl;
      els.joinUrlText.textContent = data.joinUrl;
      updateServerStatusUI(socket.connected);
    } catch (e) {
      currentJoinUrl = `${window.location.origin}/play`;
      els.joinUrlText.textContent = currentJoinUrl;
    }
  }
  loadQrInfo();

  // 버튼 이벤트
  els.btnMute.addEventListener('click', () => {
    const muted = Sound.toggleMute();
    els.btnMute.textContent = muted ? '🔇 소리 OFF' : '🔊 소리 ON';
  });

  els.btnFullscreen.addEventListener('click', () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  });

  els.btnResetLobby.addEventListener('click', () => {
    if (confirm('게임을 대기실로 초기화할까요? (입장 학생 목록은 유지되며 가격은 새로 배정됩니다)')) {
      socket.emit('master:reset_game', { keepPlayers: true });
    }
  });

  els.btnKickAll.addEventListener('click', () => {
    if (confirm('정말 모든 참여자를 내보내시겠습니까?')) {
      socket.emit('master:kick_all_players');
    }
  });

  els.btnMode8x4.addEventListener('click', () => {
    socket.emit('master:set_grid_mode', { gridMode: '8x4' });
  });

  els.btnMode8x3.addEventListener('click', () => {
    socket.emit('master:set_grid_mode', { gridMode: '8x3' });
  });

  els.floatingQrCard?.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(currentJoinUrl);
      const badge = els.floatingQrCard.querySelector('.qr-side-badge');
      if (badge) {
        badge.textContent = '✅ 주소 복사됨!';
        setTimeout(() => (badge.textContent = '📱 스캔 입장'), 1500);
      }
    } catch (e) {}
  });

  els.btnCopyUrl.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(currentJoinUrl);
      els.btnCopyUrl.textContent = '✅ 복사 완료!';
      setTimeout(() => (els.btnCopyUrl.textContent = '📋 학생 접속 주소 복사'), 1600);
    } catch (e) {
      alert('학생 접속 주소: ' + currentJoinUrl);
    }
  });

  els.btnStartStage1.addEventListener('click', () => {
    Sound.unlock();
    socket.emit('master:show_intro');
  });

  els.btnIntroToStage1.addEventListener('click', () => {
    Sound.unlock();
    socket.emit('master:start_stage', { stage: 1 });
  });

  els.btnIntroBackLobby.addEventListener('click', () => {
    socket.emit('master:reset_game', { keepPlayers: true });
  });

  els.btnStartStage2Direct.addEventListener('click', () => {
    Sound.unlock();
    socket.emit('master:start_stage', { stage: 2, freshPrices: true });
  });

  els.btnOverlayStartRound.addEventListener('click', () => {
    Sound.unlock();
    socket.emit('master:start_next_round');
  });

  els.btnNextRound.addEventListener('click', () => {
    Sound.unlock();
    socket.emit('master:start_next_round');
  });

  els.btnEndRoundEarly.addEventListener('click', () => {
    socket.emit('master:end_round_early');
  });

  els.btnShowMidResult.addEventListener('click', () => {
    Sound.unlock();
    socket.emit('master:show_mid_result');
  });

  els.btnShowStageResult.addEventListener('click', () => {
    Sound.unlock();
    socket.emit('master:show_stage_result');
  });

  els.btnResumeRound5.addEventListener('click', () => {
    Sound.unlock();
    socket.emit('master:start_next_round');
  });

  els.btnGoStage2.addEventListener('click', () => {
    Sound.unlock();
    socket.emit('master:start_stage', { stage: 2 });
  });

  els.btnGoComparison.addEventListener('click', () => {
    Sound.unlock();
    socket.emit('master:show_comparison');
  });

  els.btnBackToLobbyFromCeremony.addEventListener('click', () => {
    if (confirm('진행 중인 게임을 중단하고 대기실로 돌아가시겠습니까?')) {
      socket.emit('master:reset_game', { keepPlayers: true });
    }
  });

  els.btnPlayAgainKeep.addEventListener('click', () => {
    socket.emit('master:reset_game', { keepPlayers: true });
  });

  els.btnGoLesson.addEventListener('click', () => {
    Sound.unlock();
    socket.emit('master:show_lesson');
  });

  els.btnLessonBackComp.addEventListener('click', () => {
    socket.emit('master:show_comparison');
  });

  els.btnLessonPlayAgainKeep.addEventListener('click', () => {
    socket.emit('master:reset_game', { keepPlayers: true });
  });

  els.btnPlayAgainClear.addEventListener('click', () => {
    if (confirm('모든 학생 명단과 기록을 완전히 초기화할까요?')) {
      socket.emit('master:reset_game', { keepPlayers: false });
    }
  });

  document.querySelectorAll('.comp-tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const mode = btn.dataset.compTab || 'both';
      document.querySelectorAll('.comp-tab-btn').forEach((b) => {
        b.classList.toggle('active', b === btn);
      });
      if (els.compRankingsGrid) {
        els.compRankingsGrid.className = `comp-rankings-grid mode-${mode}`;
      }
    });
  });

  socket.on('connect', () => {
    updateServerStatusUI(true);
    socket.emit('master:join');
    syncClock();
  });

  socket.on('disconnect', () => {
    updateServerStatusUI(false);
  });

  setInterval(syncClock, 25000);

  socket.on('sound:cue', (cue) => {
    if (!cue) return;
    switch (cue.type) {
      case 'door_chime': Sound.playDoorChime(); break;
      case 'scan_soft': Sound.playScanSoft(); break;
      case 'round_end': Sound.playRoundEnd(); break;
      case 'mid_result': Sound.playMidResult(); launchConfetti(60); break;
      case 'fanfare': Sound.playFanfare(); launchConfetti(140); break;
    }
  });

  socket.on('master:state', (state) => {
    if (state.priceMap) {
      applyPriceMap(state.priceMap);
    }
    currentState = state;
    renderAll(state);
  });

  function showOnlyView(key) {
    Object.entries(views).forEach(([k, el]) => {
      el.classList.toggle('hidden', k !== key);
    });
  }

  function renderIntroView(state) {
    const spec = getGridSpec(state?.gridMode);
    if (els.introSubtext) {
      els.introSubtext.textContent = `각 종류마다 ${spec.perCategory}개씩(총 ${spec.total}개, ${spec.cols}열 × ${spec.rows}행) 상품이 진열되어 있고, 새 게임마다 가격이 새롭게 랜덤 배정됩니다!`;
    }
    if (introRendered) return;
    introRendered = true;
    const groups = getCategorySamples(3, state?.gridMode);
    els.introCategoryGrid.innerHTML = groups
      .map((cat) => {
        const iconsHtml = cat.samples
          .map((p) => `<div class="intro-sample-icon" title="${escapeHtml(p.name)}">${renderProductSVG(p)}</div>`)
          .join('');
        return `
          <div class="intro-cat-box" style="border-top: 8px solid ${cat.badgeColor};">
            <span class="cat-badge cat-${cat.id}" style="font-size: 1.15rem;">${cat.emoji} ${cat.label}</span>
            <div class="intro-samples-row">${iconsHtml}</div>
            <div style="font-size: 0.92rem; font-weight: 700; color: var(--ink-soft);">${escapeHtml(cat.desc)}</div>
          </div>`;
      })
      .join('');
  }

  function renderAll(state) {
    els.headerStudentCount.textContent = `${state.connectedCount}명`;

    // 대기실(lobby) 외의 모든 진행 화면(소개·스테이지 1·2·중간/최종 결과·비교)에서 상시 QR 표시
    if (els.floatingQrRail) {
      els.floatingQrRail.classList.toggle('hidden', state.phase === 'lobby');
    }

    if (state.phase === 'lobby') {
      showOnlyView('lobby');
      stopTimerLoop();
      renderLobby(state);
      return;
    }
    if (state.phase === 'intro') {
      showOnlyView('intro');
      stopTimerLoop();
      renderIntroView(state);
      return;
    }
    if (state.phase === 'mid_result' || state.phase === 'stage_result') {
      showOnlyView('ceremony');
      stopTimerLoop();
      renderCeremony(state);
      return;
    }
    if (state.phase === 'comparison') {
      showOnlyView('comparison');
      stopTimerLoop();
      renderComparison(state);
      return;
    }
    if (state.phase === 'lesson') {
      showOnlyView('lesson');
      stopTimerLoop();
      renderLessonView(state);
      return;
    }

    showOnlyView('game');
    renderGameView(state);
  }

  function renderLobby(state) {
    const mode = state.gridMode || '8x3';
    els.btnMode8x4.classList.toggle('active', mode === '8x4');
    els.btnMode8x3.classList.toggle('active', mode === '8x3');
    els.btnMode8x4.textContent = `${mode === '8x4' ? '✅' : '📦'} 8열 × 4행 (총 32개 · 종류당 8개)`;
    els.btnMode8x3.textContent = `${mode === '8x3' ? '✅' : '📦'} 8열 × 3행 (총 24개 · 종류당 6개)`;

    const connectedPlayers = state.players;
    els.lobbyCount.textContent = state.connectedCount;

    if (connectedPlayers.length === 0) {
      els.rosterGrid.innerHTML = `
        <div class="empty-roster">
          아직 입장한 학생이 없습니다.<br />
          왼쪽 QR코드를 스마트폰 카메라로 스캔해 입장해 주세요!
        </div>`;
      return;
    }

    els.rosterGrid.innerHTML = connectedPlayers
      .map((p) => {
        const initial = p.nickname.charAt(0).toUpperCase();
        return `
          <div class="player-chip ${p.connected ? '' : 'offline'}">
            <div class="avatar-dot" style="background: ${p.avatarColor};">${escapeHtml(initial)}</div>
            <div class="player-chip-name" title="${escapeHtml(p.nickname)}">${escapeHtml(p.nickname)}</div>
            <button class="kick-btn" data-kick="${p.playerId}" title="퇴장">×</button>
          </div>`;
      })
      .join('');

    els.rosterGrid.querySelectorAll('[data-kick]').forEach((btn) => {
      btn.addEventListener('click', () => {
        socket.emit('master:kick_player', { playerId: btn.dataset.kick });
      });
    });
  }

  function renderMissionHtml(m) {
    return `
      <span class="mission-price-hl">${formatPrice(m.price)}</span>짜리
      <span class="cat-badge cat-${m.category}" style="vertical-align: middle; margin-left: 8px; font-size: 1.45rem; padding: 5px 16px;">${escapeHtml(m.categoryLabel)}</span>`;
  }

  function renderGameView(state) {
    const isStage2 = state.stage === 2;
    const spec = getGridSpec(state.gridMode);
    els.stageBadge.textContent = isStage2
      ? `STAGE 2 · 체계적 진열 (${spec.cols}×${spec.rows})`
      : `STAGE 1 · 마구잡이 진열 (${spec.cols}×${spec.rows})`;
    els.stageBadge.className = `stage-pill ${isStage2 ? 'stage-2' : 'stage-1'}`;
    els.roundIndicator.textContent = `ROUND ${state.round} / ${state.totalRounds}`;
    els.solvedCountText.textContent = `${state.solvedCount} / ${state.connectedCount}명`;

    els.shelfRuleCaption.textContent = isStage2
      ? `✨ 가로축: 상품 종류(세로 2줄씩) · 세로축: 가격(저렴함 ↓ 비쌈) — 총 ${spec.total}종`
      : `🎲 ${spec.total}개 상품이 ${spec.cols}열 × ${spec.rows}행에 무작위로 섞여 있습니다!`;

    els.masterShelfGrid.classList.toggle('hidden', isStage2);
    els.masterShelfGrid.classList.toggle('rows-3', spec.rows === 3);
    els.masterShelfGrid.classList.toggle('rows-4', spec.rows === 4);
    els.masterStage2Board.classList.toggle('hidden', !isStage2);

    const revealId = state.mission && state.mission.revealProduct ? state.mission.revealProduct.id : '';
    const layoutKey = `${state.gridMode}:${state.stage}:${state.priceVersion}:${(state.layout || []).join(',')}:${revealId}`;
    if (layoutKey !== lastLayoutKey && state.layout) {
      lastLayoutKey = layoutKey;
      if (isStage2) {
        renderMasterStage2Columns(state.layout, revealId, state.priceMap, spec);
      } else {
        renderMasterStage1Shelf(state.layout, revealId, state.priceMap);
      }
    }

    // 정답 공개 토스트
    if (state.phase === 'round_result' && state.mission && state.mission.revealProduct) {
      const prod = state.mission.revealProduct;
      const idx = state.layout.indexOf(prod.id);
      const row = Math.floor(idx / spec.cols) + 1;
      const col = (idx % spec.cols) + 1;
      els.answerRevealThumb.innerHTML = renderProductSVG(prod);
      els.answerRevealTitle.textContent = `[${prod.categoryLabel}] ${prod.name}`;
      els.answerRevealMeta.textContent = `${formatPrice(prod.price)} · 위치: ${row}행 ${col}열`;
      els.answerRevealToast.classList.remove('hidden');
    } else {
      els.answerRevealToast.classList.add('hidden');
    }

    if (state.phase === 'stage_ready') {
      stopTimerLoop();
      els.missionText.textContent = '선생님이 [라운드 시작]을 누르면 3·2·1 카운트다운이 시작됩니다.';
      els.shelfOverlay.classList.remove('hidden');
      els.overlayReadyCard.classList.remove('hidden');
      els.overlayCountdown.classList.add('hidden');
      els.readyStagePill.textContent = isStage2 ? 'STAGE 2 · 체계적 진열' : 'STAGE 1 · 마구잡이 진열';
      els.readyStagePill.className = `stage-pill ${isStage2 ? 'stage-2' : 'stage-1'}`;
      els.readyTitle.textContent = isStage2
        ? '성질(가로)과 가격(세로)대로 정리된 진열대!'
        : '마구잡이로 섞인 진열대 도전!';
      els.readyDesc.innerHTML = isStage2
        ? `가로축은 상품 종류(세로 2줄씩), 세로축은 위→아래 가격 오름차순(${spec.cols}×${spec.rows})!<br/>제한 시간 <strong>15초</strong>(실패 시 20.00초)! 규칙을 활용해 빠르게 찾아보세요!`
        : `${spec.total}개 상품이 ${spec.cols}×${spec.rows} 칸에 무작위로 섞여 있어요. 가격표는 숨겨져 있습니다!<br/>제한 시간 <strong>15초</strong>(실패 시 20.00초)! 상품을 터치해 찾아보세요!`;
      els.btnOverlayStartRound.textContent = '▶ 1라운드 시작 (3·2·1)';
      els.timerValue.textContent = `${state.timeLimit.toFixed(1)}초`;
      els.timerValue.classList.remove('urgent');
      els.timerBarFill.style.width = '100%';
      els.timerBarFill.style.background = 'var(--seven-green)';
    } else if (state.phase === 'playing' && state.readyEndTime && state.roundEndTime) {
      const roundKey = `${state.stage}-${state.round}-${state.readyEndTime}`;
      if (roundKey !== activeRoundKey) {
        activeRoundKey = roundKey;
        lastCountdownNumShown = null;
        missionRevealedForRound = false;
      }
      startSyncedRoundLoop(state);
    } else {
      stopTimerLoop();
      els.shelfOverlay.classList.add('hidden');
      if (state.mission && state.phase === 'round_result') {
        els.missionText.innerHTML = renderMissionHtml(state.mission);
      }
      els.timerValue.textContent = '0.0초';
      els.timerValue.classList.remove('urgent');
      els.timerBarFill.style.width = '0%';
    }

    els.btnEndRoundEarly.classList.toggle('hidden', state.phase !== 'playing');
    const canStartNext =
      state.phase === 'stage_ready' ||
      (state.phase === 'round_result' && state.round !== 4 && state.round < state.totalRounds);
    els.btnNextRound.classList.toggle('hidden', !canStartNext);
    if (canStartNext) {
      els.btnNextRound.textContent = `▶ ${state.round + 1}라운드 시작 (3·2·1)`;
    }

    els.btnShowMidResult.classList.toggle('hidden', !(state.phase === 'round_result' && state.round === 4));
    els.btnShowStageResult.classList.toggle('hidden', !(state.phase === 'round_result' && state.round === state.totalRounds));

    if (state.phase === 'playing') {
      els.controlHint.textContent = '학생들이 스마트폰에서 상품을 찾고 있습니다... (전원 정답 시 자동 마감)';
      els.sidebarStatusBadge.textContent = '진행 중 🔥';
      els.sidebarStatusBadge.style.color = 'var(--seven-orange)';
    } else if (state.phase === 'round_result') {
      els.controlHint.textContent =
        state.round === 4
          ? '4라운드 완료! 중간 순위를 공개해 주세요!'
          : state.round === state.totalRounds
          ? '8라운드 완료! 최종 순위 시상식을 열어주세요!'
          : '1·2·3등 축하해요! 준비되면 다음 라운드를 시작하세요.';
      els.sidebarStatusBadge.textContent = '라운드 종료 🏁';
      els.sidebarStatusBadge.style.color = 'var(--seven-red)';
    } else {
      els.controlHint.textContent = '교사가 버튼을 눌러야 3·2·1 카운트다운이 시작됩니다.';
      els.sidebarStatusBadge.textContent = '대기 중';
      els.sidebarStatusBadge.style.color = 'var(--seven-green)';
    }

    renderRoundLeaderboard(state);
  }

  function renderMasterStage1Shelf(layout, revealId, priceMap) {
    els.masterShelfGrid.innerHTML = layout
      .map((pid) => {
        const p = getProductById(pid, priceMap);
        if (!p) return '<div class="master-shelf-cell"></div>';
        const isAnswer = pid === revealId;
        return `
          <div class="master-shelf-cell ${isAnswer ? 'answer-highlight' : ''}">
            ${renderProductSVG(p)}
            ${isAnswer ? `<span class="cell-price-tag">${formatPrice(p.price)}</span>` : ''}
          </div>`;
      })
      .join('');
  }

  function renderMasterStage2Columns(layout, revealId, priceMap, spec) {
    els.masterColumnsGrid.innerHTML = CATEGORIES.map((cat) => {
      const colLabel = `${cat.cols[0] + 1}~${cat.cols[1] + 1}열`;
      const cells = [];
      for (let r = 0; r < spec.rows; r++) {
        for (let dc = 0; dc < 2; dc++) {
          const idx = r * spec.cols + cat.cols[dc];
          const pid = layout[idx];
          const p = getProductById(pid, priceMap);
          const isAnswer = pid === revealId;
          cells.push(`
            <div class="master-shelf-cell ${isAnswer ? 'answer-highlight' : ''}">
              ${p ? renderProductSVG(p) : ''}
              ${isAnswer && p ? `<span class="cell-price-tag">${formatPrice(p.price)}</span>` : ''}
            </div>`);
        }
      }
      return `
        <div class="master-col-zone zone-${cat.id}">
          <div class="master-zone-title" style="background: ${cat.badgeColor};">
            ${cat.emoji} ${cat.label} <span style="font-size:0.78em;opacity:0.9;">(${colLabel})</span>
          </div>
          <div class="master-col-cells rows-${spec.rows}">${cells.join('')}</div>
        </div>`;
    }).join('');
  }

  function startSyncedRoundLoop(state) {
    stopTimerLoop();
    const { readyEndTime, roundEndTime, timeLimit, mission } = state;

    const tick = () => {
      if (!currentState || currentState.phase !== 'playing') return;
      const now = getServerNow();

      if (now < readyEndTime) {
        const num = Math.max(1, Math.ceil((readyEndTime - now) / 1000));
        els.shelfOverlay.classList.remove('hidden');
        els.overlayReadyCard.classList.add('hidden');
        els.overlayCountdown.classList.remove('hidden');
        els.missionText.textContent = '잠시 후 이번 라운드 미션이 공개됩니다!';
        els.timerValue.textContent = `${timeLimit.toFixed(1)}초`;
        els.timerBarFill.style.width = '100%';
        els.timerBarFill.style.background = 'var(--seven-green)';

        if (num !== lastCountdownNumShown) {
          lastCountdownNumShown = num;
          els.overlayCountdown.textContent = num;
          els.overlayCountdown.style.animation = 'none';
          void els.overlayCountdown.offsetWidth;
          els.overlayCountdown.style.animation = '';
          Sound.playCountdown(num);
        }
      } else {
        els.shelfOverlay.classList.add('hidden');
        if (!missionRevealedForRound) {
          missionRevealedForRound = true;
          if (mission) els.missionText.innerHTML = renderMissionHtml(mission);
          Sound.playRoundStart();
        }
        const remainMs = Math.max(0, roundEndTime - now);
        const remainSec = remainMs / 1000;
        els.timerValue.textContent = `${remainSec.toFixed(1)}초`;
        const pct = Math.max(0, Math.min(100, (remainSec / timeLimit) * 100));
        els.timerBarFill.style.width = `${pct}%`;

        if (remainSec <= 3.5) {
          els.timerValue.classList.add('urgent');
          els.timerBarFill.style.background = 'var(--seven-red)';
        } else if (remainSec <= timeLimit * 0.5) {
          els.timerValue.classList.remove('urgent');
          els.timerBarFill.style.background = 'var(--seven-orange)';
        } else {
          els.timerValue.classList.remove('urgent');
          els.timerBarFill.style.background = 'var(--seven-green)';
        }
      }

      if (now < roundEndTime + 200 && currentState && currentState.phase === 'playing') {
        timerRaf = requestAnimationFrame(tick);
      }
    };
    timerRaf = requestAnimationFrame(tick);
  }

  function stopTimerLoop() {
    if (timerRaf) {
      cancelAnimationFrame(timerRaf);
      timerRaf = null;
    }
  }

  function renderRoundLeaderboard(state) {
    const list = state.roundResults || [];
    if (list.length === 0) {
      els.roundLbList.innerHTML = `
        <div style="text-align: center; padding: 40px 10px; color: var(--ink-soft); font-weight: 700;">
          ${state.phase === 'playing' ? '첫 번째 정답자를 기다리는 중...' : '라운드가 시작되면<br />정답자가 실시간으로 표시됩니다!'}
        </div>`;
      return;
    }

    els.roundLbList.innerHTML = list
      .map((r) => {
        let medal = `${r.rank}위`;
        let rankClass = '';
        if (!r.isPenalty) {
          if (r.rank === 1) { medal = '🥇 1'; rankClass = 'rank-1'; }
          else if (r.rank === 2) { medal = '🥈 2'; rankClass = 'rank-2'; }
          else if (r.rank === 3) { medal = '🥉 3'; rankClass = 'rank-3'; }
        }
        return `
          <div class="lb-row ${rankClass} ${r.isPenalty ? 'is-penalty' : ''}">
            <div class="lb-rank">${r.isPenalty ? '⏰' : medal}</div>
            <div class="lb-name">${escapeHtml(r.nickname)}</div>
            <div class="lb-time">${r.timeSec.toFixed(2)}초</div>
          </div>`;
      })
      .join('');
  }

  function renderCeremony(state) {
    const isMid = state.phase === 'mid_result';
    const isStage2 = state.stage === 2;
    const list = isMid
      ? state.midLeaderboard || []
      : (state.stageSummary && state.stageSummary.leaderboard) || [];

    els.ceremonyStageBadge.textContent = isStage2
      ? 'STAGE 2 · 체계적 진열'
      : 'STAGE 1 · 마구잡이 진열';
    els.ceremonyStageBadge.className = `stage-pill ${isStage2 ? 'stage-2' : 'stage-1'}`;

    els.ceremonyHeading.textContent = isMid
      ? '🔥 1~4라운드 중간 순위 공개!'
      : `🏆 스테이지 ${state.stage} 최종 순위 시상식!`;
    els.ceremonySubtext.textContent = isMid
      ? '1~4라운드 누적 시간 합계가 가장 적은 학생이 현재 1위입니다!'
      : '1~8라운드 전체 누적 시간 합계 최종 결과입니다!';

    const top3 = list.slice(0, 3);
    if (top3.length === 0) {
      els.podiumWrap.innerHTML = '<div style="font-size: 1.3rem; color: var(--ink-soft);">기록이 있는 학생이 없습니다.</div>';
    } else {
      els.podiumWrap.innerHTML = top3
        .map((p, idx) => {
          const place = idx + 1;
          const icon = place === 1 ? '👑' : place === 2 ? '🥈' : '🥉';
          return `
            <div class="podium-slot place-${place}">
              <div class="podium-crown">${icon}</div>
              <div class="podium-name">${escapeHtml(p.nickname)}</div>
              <div class="podium-time">${p.totalSec.toFixed(2)}초</div>
              <div class="podium-block">${place}등</div>
            </div>`;
        })
        .join('');
    }

    const rest = list.slice(3);
    els.ceremonyRestGrid.innerHTML = rest
      .map((p) => `
        <div class="rank-rest-chip">
          <span class="rank-rest-num">${p.rank}위</span>
          <span class="rank-rest-name" title="${escapeHtml(p.nickname)}">${escapeHtml(p.nickname)}</span>
          <span class="rank-rest-time">${p.totalSec.toFixed(2)}초</span>
        </div>`)
      .join('');

    els.btnResumeRound5.classList.toggle('hidden', !isMid);
    els.btnGoStage2.classList.toggle('hidden', !(!isMid && state.stage === 1));
    els.btnGoComparison.classList.toggle('hidden', !(!isMid && state.stage === 2));
  }

  function formatMedalRank(rank) {
    if (rank === 1) return '🥇 1위';
    if (rank === 2) return '🥈 2위';
    if (rank === 3) return '🥉 3위';
    return `${rank}위`;
  }

  function renderComparison(state) {
    const comp = state.comparison;
    if (!comp) return;
    const {
      stage1,
      stage2,
      savedTotalSec,
      savedPerPlayerSec,
      reductionPct,
      combinedLeaderboard = [],
      savedLeaderboard = []
    } = comp;

    els.compS1TotalLabel.textContent = `${stage1.totalTimeSec.toFixed(2)}초`;
    els.compS2TotalLabel.textContent = `${stage2.totalTimeSec.toFixed(2)}초`;
    els.compS1Sub.textContent = `1인 평균 ${stage1.avgPerPlayerSec.toFixed(2)}초 (참여 ${stage1.playerCount}명)`;
    els.compS2Sub.textContent = `1인 평균 ${stage2.avgPerPlayerSec.toFixed(2)}초 (참여 ${stage2.playerCount}명)`;

    const maxVal = Math.max(stage1.totalTimeSec, stage2.totalTimeSec, 1);
    const w1 = Math.max(12, Math.round((stage1.totalTimeSec / maxVal) * 100));
    const w2 = Math.max(12, Math.round((stage2.totalTimeSec / maxVal) * 100));

    els.compS1Bar.style.width = '10%';
    els.compS2Bar.style.width = '10%';
    requestAnimationFrame(() => {
      setTimeout(() => {
        els.compS1Bar.style.width = `${w1}%`;
        els.compS2Bar.style.width = `${w2}%`;
      }, 60);
    });

    if (savedTotalSec >= 0) {
      els.compSavedTotal.textContent = `-${savedTotalSec.toFixed(2)}초 단축!`;
      els.compReductionPct.textContent = `전체 소요 시간이 약 ${reductionPct.toFixed(1)}% 더 빨라졌어요! 🚀`;
    } else {
      els.compSavedTotal.textContent = `${Math.abs(savedTotalSec).toFixed(2)}초 차이`;
      els.compReductionPct.textContent = `스테이지 1과 스테이지 2의 기록을 비교해 보세요!`;
    }

    els.compSavedPerPlayer.textContent = `${savedPerPlayerSec >= 0 ? '-' : '+'}${Math.abs(savedPerPlayerSec).toFixed(2)}초`;
    els.compPerRoundDiff.textContent = `${stage1.avgPerRoundSec.toFixed(2)}초 → ${stage2.avgPerRoundSec.toFixed(2)}초`;

    if (combinedLeaderboard.length === 0) {
      els.compCombinedList.innerHTML =
        '<div style="text-align:center; padding: 28px; color: var(--ink-soft); font-weight: 700;">합산 기록이 없습니다.</div>';
    } else {
      els.compCombinedList.innerHTML = combinedLeaderboard
        .map((p) => {
          const rankClass = p.rank <= 3 ? `rank-${p.rank}` : '';
          return `
            <div class="comp-table-row ${rankClass}">
              <div class="comp-col-rank">${formatMedalRank(p.rank)}</div>
              <div class="comp-col-name" title="${escapeHtml(p.nickname)}">${escapeHtml(p.nickname)}</div>
              <div class="comp-col-stage">${p.stage1TotalSec.toFixed(2)}초</div>
              <div class="comp-col-stage">${p.stage2TotalSec.toFixed(2)}초</div>
              <div class="comp-col-main is-combined">${p.combinedTotalSec.toFixed(2)}초</div>
            </div>`;
        })
        .join('');
    }

    if (savedLeaderboard.length === 0) {
      els.compSavedList.innerHTML =
        '<div style="text-align:center; padding: 28px; color: var(--ink-soft); font-weight: 700;">시간 단축 기록이 없습니다.</div>';
    } else {
      els.compSavedList.innerHTML = savedLeaderboard
        .map((p) => {
          const rankClass = p.rank <= 3 ? `rank-${p.rank}` : '';
          const savedLabel =
            p.savedSec > 0
              ? `-${p.savedSec.toFixed(2)}초`
              : p.savedSec === 0
              ? '0.00초'
              : `+${Math.abs(p.savedSec).toFixed(2)}초`;
          const valClass = p.savedSec >= 0 ? 'is-saved-pos' : 'is-saved-neg';
          return `
            <div class="comp-table-row ${rankClass}">
              <div class="comp-col-rank">${formatMedalRank(p.rank)}</div>
              <div class="comp-col-name" title="${escapeHtml(p.nickname)}">${escapeHtml(p.nickname)}</div>
              <div class="comp-col-stage">${p.stage1TotalSec.toFixed(2)}초</div>
              <div class="comp-col-stage">${p.stage2TotalSec.toFixed(2)}초</div>
              <div class="comp-col-main ${valClass}">${savedLabel}</div>
            </div>`;
        })
        .join('');
    }
  }

  function renderLessonView(state) {
    const comp = state.comparison;
    if (!els.lessonExperimentBanner) return;
    if (comp && comp.savedTotalSec > 0) {
      els.lessonExperimentBanner.innerHTML = `💡 방금 우리 반 실험 결과! 체계적 진열대가 마구잡이 진열대보다 <strong>약 ${comp.reductionPct.toFixed(1)}%</strong> 더 빨랐어요! (학급 전체 <strong>${comp.savedTotalSec.toFixed(2)}초</strong> 단축)`;
    } else {
      els.lessonExperimentBanner.textContent =
        '💡 방금 편의점 실험처럼 성질과 순서대로 정리하면 원하는 정보를 순식간에 찾을 수 있어요!';
    }
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  const canvas = document.getElementById('confettiCanvas');
  const ctx = canvas.getContext('2d');
  let particles = [];
  let confettiRunning = false;

  function resizeCanvas() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
  }
  window.addEventListener('resize', resizeCanvas);
  resizeCanvas();

  function launchConfetti(count = 100) {
    const colors = ['#008061', '#F47B20', '#E61E2A', '#F5B82E', '#3B82F6', '#EC4899'];
    for (let i = 0; i < count; i++) {
      particles.push({
        x: Math.random() * canvas.width,
        y: -20 - Math.random() * 200,
        vx: (Math.random() - 0.5) * 6,
        vy: 3 + Math.random() * 5,
        size: 7 + Math.random() * 7,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 0.25,
        color: colors[Math.floor(Math.random() * colors.length)],
        life: 160 + Math.random() * 90
      });
    }
    if (!confettiRunning) {
      confettiRunning = true;
      animateConfetti();
    }
  }

  function animateConfetti() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    particles = particles.filter((p) => p.life > 0 && p.y < canvas.height + 40);
    for (const p of particles) {
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.06;
      p.rot += p.vrot;
      p.life -= 1;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.size / 2, -p.size / 3, p.size, p.size * 0.65);
      ctx.restore();
    }
    if (particles.length > 0) {
      requestAnimationFrame(animateConfetti);
    } else {
      confettiRunning = false;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
  }
})();
