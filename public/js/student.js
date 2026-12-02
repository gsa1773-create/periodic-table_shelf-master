(function () {
  // 클라우드(Render/Koyeb) & iOS Safari 호환 Socket.IO 설정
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

  const STORAGE_KEY = 'shelf_master_student_v2';

  const els = {
    viewJoin: document.getElementById('viewJoin'),
    viewPlay: document.getElementById('viewPlay'),
    joinConnBadge: document.getElementById('joinConnBadge'),
    joinConnText: document.getElementById('joinConnText'),
    inputNickname: document.getElementById('inputNickname'),
    colorPicker: document.getElementById('colorPicker'),
    joinError: document.getElementById('joinError'),
    btnJoinStore: document.getElementById('btnJoinStore'),

    stuStageBadge: document.getElementById('stuStageBadge'),
    stuRoundBadge: document.getElementById('stuRoundBadge'),
    stuMissionText: document.getElementById('stuMissionText'),
    stuTimer: document.getElementById('stuTimer'),
    btnStuFullscreen: document.getElementById('btnStuFullscreen'),
    btnStuMute: document.getElementById('btnStuMute'),

    shelfContainer: document.getElementById('shelfContainer'),
    studentShelfGrid: document.getElementById('studentShelfGrid'),
    studentStage2Board: document.getElementById('studentStage2Board'),
    studentColumnsGrid: document.getElementById('studentColumnsGrid'),
    cartDropzone: document.getElementById('cartDropzone'),

    inspectBackdrop: document.getElementById('inspectBackdrop'),
    inspectCard: document.getElementById('inspectCard'),
    inspectVisual: document.getElementById('inspectVisual'),
    inspectCatBadge: document.getElementById('inspectCatBadge'),
    inspectName: document.getElementById('inspectName'),
    inspectPrice: document.getElementById('inspectPrice'),
    btnAddToCart: document.getElementById('btnAddToCart'),
    btnCloseInspect: document.getElementById('btnCloseInspect'),

    dragGhost: document.getElementById('dragGhost'),
    dragGhostSvg: document.getElementById('dragGhostSvg'),
    dragGhostPrice: document.getElementById('dragGhostPrice'),

    wrongToast: document.getElementById('wrongToast'),
    infoToast: document.getElementById('infoToast'),

    studentOverlay: document.getElementById('studentOverlay'),
    stuCountdownNum: document.getElementById('stuCountdownNum'),
    stuStatusCard: document.getElementById('stuStatusCard'),
    stuStatusEmoji: document.getElementById('stuStatusEmoji'),
    stuStatusTitle: document.getElementById('stuStatusTitle'),
    stuRankBadge: document.getElementById('stuRankBadge'),
    stuSolvedTimeBig: document.getElementById('stuSolvedTimeBig'),
    stuStatusDesc: document.getElementById('stuStatusDesc'),

    studentIntroCard: document.getElementById('studentIntroCard'),
    stuIntroCats: document.getElementById('stuIntroCats'),

    personalCompCard: document.getElementById('personalCompCard'),
    pCompTitle: document.getElementById('pCompTitle'),
    pCompS1Time: document.getElementById('pCompS1Time'),
    pCompS2Time: document.getElementById('pCompS2Time'),
    pCompS1Bar: document.getElementById('pCompS1Bar'),
    pCompS2Bar: document.getElementById('pCompS2Bar'),
    pCompS1Sub: document.getElementById('pCompS1Sub'),
    pCompS2Sub: document.getElementById('pCompS2Sub'),
    pCompCombinedRank: document.getElementById('pCompCombinedRank'),
    pCompCombinedTime: document.getElementById('pCompCombinedTime'),
    pCompCombinedMeta: document.getElementById('pCompCombinedMeta'),
    pCompSavedRank: document.getElementById('pCompSavedRank'),
    pCompSavedBig: document.getElementById('pCompSavedBig'),
    pCompSavedPct: document.getElementById('pCompSavedPct'),

    studentLessonCard: document.getElementById('studentLessonCard')
  };

  let myProfile = loadProfile();
  let selectedColor = myProfile?.avatarColor || '#F47B20';
  let joined = false;
  let restoringSession = false;
  let socketConnected = false;
  let joiningInFlight = false;
  let currentState = null;
  let cachedLayout = null;
  let cachedPriceMap = null;
  let serverTimeOffset = 0;
  let timerRaf = null;
  let lastLayoutKey = '';
  let inspectedProductId = null;
  let retryLockUntil = 0;
  let wrongToastTimer = null;
  let infoToastTimer = null;
  let introRendered = false;

  // 라운드 동기화 및 낙관적 UI(Optimistic UI) 상태
  let activeRoundKey = '';
  let lastCountdownNumShown = null;
  let roundStartRevealed = false;
  let optimisticSolvedKey = '';
  let optimisticSolvedTime = null;
  let submitRetryTimer = null;

  let pressTimer = null;
  let pressStart = { x: 0, y: 0, pid: null };
  let suppressClickUntil = 0;
  let dragState = { active: false, productId: null };

  // ====================
  // localStorage 영구 세션 저장 & 복구
  // ====================
  function loadProfile() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      return null;
    }
  }

  function saveProfile(profile) {
    myProfile = profile;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
    } catch (e) {}
  }

  function clearStoredProfile() {
    myProfile = null;
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch (e) {}
  }

  // ====================
  // NTP 정밀 시간 동기화
  // ====================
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

  function updateConnectionUI(status, msg) {
    if (status === 'connected') {
      socketConnected = true;
      els.joinConnBadge.className = 'conn-badge connected';
      els.joinConnText.textContent = msg || '매점 서버 연결 완료!';
      if (!joiningInFlight && !restoringSession) {
        els.btnJoinStore.disabled = false;
        els.btnJoinStore.textContent = '🏪 참여하기';
      }
    } else if (status === 'connecting') {
      socketConnected = false;
      els.joinConnBadge.className = 'conn-badge';
      els.joinConnText.textContent = msg || '서버 연결 중...';
      els.btnJoinStore.disabled = true;
      els.btnJoinStore.textContent = '⏳ 서버 연결 중...';
    } else {
      socketConnected = false;
      els.joinConnBadge.className = 'conn-badge disconnected';
      els.joinConnText.textContent = msg || '서버 재연결 중...';
      els.btnJoinStore.disabled = true;
      els.btnJoinStore.textContent = '⏳ 재연결 대기 중...';
    }
  }

  updateConnectionUI('connecting', '서버 연결 중...');

  // ====================
  // 전체화면 API
  // ====================
  function isFullscreenActive() {
    return Boolean(
      document.fullscreenElement ||
      document.webkitFullscreenElement ||
      document.msFullscreenElement
    );
  }

  function updateFullscreenButton() {
    els.btnStuFullscreen.textContent = isFullscreenActive() ? '✕ 축소' : '⛶ 전체';
  }

  async function enterFullscreenSafely(showUnsupportedHint = false) {
    const docEl = document.documentElement;
    const req = docEl.requestFullscreen || docEl.webkitRequestFullscreen || docEl.msRequestFullscreen;
    if (!req) {
      if (showUnsupportedHint) showInfoToast('이 기기에서는 주소창을 위로 밀어 넓게 보실 수 있어요!');
      return false;
    }
    try {
      await req.call(docEl);
      if (screen.orientation && typeof screen.orientation.lock === 'function') {
        screen.orientation.lock('landscape').catch(() => {});
      }
      updateFullscreenButton();
      return true;
    } catch (e) {
      if (showUnsupportedHint) showInfoToast('전체화면 전환이 제한된 브라우저입니다.');
      return false;
    }
  }

  async function toggleFullscreen() {
    if (isFullscreenActive()) {
      const exit = document.exitFullscreen || document.webkitExitFullscreen || document.msExitFullscreen;
      if (exit) {
        try { await exit.call(document); } catch (e) {}
      }
      updateFullscreenButton();
    } else {
      await enterFullscreenSafely(true);
    }
  }

  document.addEventListener('fullscreenchange', updateFullscreenButton);
  document.addEventListener('webkitfullscreenchange', updateFullscreenButton);

  function showInfoToast(msg) {
    els.infoToast.textContent = msg;
    els.infoToast.classList.remove('hidden');
    if (infoToastTimer) clearTimeout(infoToastTimer);
    infoToastTimer = setTimeout(() => {
      els.infoToast.classList.add('hidden');
    }, 2400);
  }

  if (myProfile && myProfile.nickname) {
    els.inputNickname.value = myProfile.nickname;
  }

  els.colorPicker.querySelectorAll('.color-dot').forEach((btn) => {
    if (btn.dataset.color === selectedColor) {
      els.colorPicker.querySelectorAll('.color-dot').forEach((b) => b.classList.remove('selected'));
      btn.classList.add('selected');
    }
    btn.addEventListener('click', () => {
      selectedColor = btn.dataset.color;
      els.colorPicker.querySelectorAll('.color-dot').forEach((b) => b.classList.remove('selected'));
      btn.classList.add('selected');
    });
  });

  function enterPlayView(res) {
    saveProfile({
      sessionId: res.sessionId,
      playerId: res.playerId,
      nickname: res.nickname,
      avatarColor: res.avatarColor
    });
    joined = true;
    els.viewJoin.classList.add('hidden');
    els.viewPlay.classList.remove('hidden');
    updateFullscreenButton();
    if (res.state) {
      handleState(res.state);
    }
  }

  function doJoin() {
    if (!socketConnected || !socket.connected) {
      els.joinError.textContent = '아직 서버에 연결 중입니다. 잠시 후 다시 눌러 주세요!';
      return;
    }
    Sound.unlock();
    const nickname = els.inputNickname.value.trim();
    if (!nickname) {
      els.joinError.textContent = '닉네임을 입력해 주세요!';
      els.inputNickname.focus();
      return;
    }

    enterFullscreenSafely(false);

    els.joinError.textContent = '';
    joiningInFlight = true;
    els.btnJoinStore.disabled = true;
    els.btnJoinStore.textContent = '🏪 입장 중...';

    let responded = false;
    const joinTimeout = setTimeout(() => {
      if (!responded) {
        joiningInFlight = false;
        els.btnJoinStore.disabled = !socketConnected;
        els.btnJoinStore.textContent = socketConnected ? '🏪 참여하기' : '⏳ 서버 연결 중...';
        els.joinError.textContent = '응답이 지연되었습니다. 한 번 더 눌러 주세요!';
      }
    }, 8000);

    socket.emit(
      'student:join',
      {
        playerId: myProfile?.playerId || null,
        nickname,
        avatarColor: selectedColor
      },
      (res) => {
        responded = true;
        clearTimeout(joinTimeout);
        joiningInFlight = false;
        els.btnJoinStore.disabled = false;
        els.btnJoinStore.textContent = '🏪 참여하기';
        if (!res || !res.ok) {
          els.joinError.textContent = (res && res.error) || '입장에 실패했습니다.';
          return;
        }
        enterPlayView(res);
      }
    );
  }

  els.btnJoinStore.addEventListener('click', doJoin);
  els.inputNickname.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') doJoin();
  });

  els.btnStuFullscreen.addEventListener('click', toggleFullscreen);
  els.btnStuMute.addEventListener('click', () => {
    const muted = Sound.toggleMute();
    els.btnStuMute.textContent = muted ? '🔇' : '🔊';
  });

  // ====================
  // Socket.IO 연결 & 새로고침 자동 세션 복구
  // ====================
  socket.on('connect', () => {
    syncClock();
    // 이미 입장 중이었거나, 새로고침 후 localStorage에 진행 중인 세션 정보가 있으면 자동 복귀!
    if (joined && myProfile) {
      updateConnectionUI('connected', '매점 서버 재연결 완료!');
      socket.emit('student:restore', { playerId: myProfile.playerId, sessionId: myProfile.sessionId }, (res) => {
        if (res && res.ok) {
          enterPlayView(res);
          showInfoToast('🟢 서버에 자동 재연결되었습니다!');
        } else {
          // 세션이 바뀐 경우 기존 프로필로 재입장 시도
          socket.emit('student:join', myProfile, (jres) => {
            if (jres && jres.ok) enterPlayView(jres);
          });
        }
      });
      return;
    }

    if (!joined && myProfile && myProfile.playerId && myProfile.sessionId) {
      restoringSession = true;
      els.joinConnBadge.className = 'conn-badge';
      els.joinConnText.textContent = '기존 게임 기록 복구 중...';
      els.btnJoinStore.disabled = true;
      els.btnJoinStore.textContent = '🔄 자동 복귀 중...';

      socket.emit(
        'student:restore',
        { playerId: myProfile.playerId, sessionId: myProfile.sessionId },
        (res) => {
          restoringSession = false;
          if (res && res.ok) {
            enterPlayView(res);
            showInfoToast(`🔄 ${res.nickname}님의 게임으로 자동 복귀했어요!`);
          } else {
            // 새 수업이 시작된 경우 닉네임만 유지하고 입장 화면 활성화
            updateConnectionUI('connected', '매점 서버 연결 완료!');
          }
        }
      );
      return;
    }

    updateConnectionUI('connected', '매점 서버 연결 완료!');
  });

  setInterval(syncClock, 25000);

  socket.on('disconnect', () => {
    updateConnectionUI('disconnected', '서버 연결 끊김 — 자동 재연결 중...');
    if (joined) {
      showInfoToast('🔴 서버와 잠시 연결이 끊겼습니다. 자동 재연결 중...');
    }
  });

  socket.on('connect_error', () => {
    updateConnectionUI('disconnected', '서버 연결 재시도 중...');
  });

  socket.on('student:kicked', ({ reason }) => {
    joined = false;
    clearStoredProfile();
    alert(reason || '퇴장되었습니다.');
    window.location.reload();
  });

  socket.on('student:reset', () => {
    joined = false;
    clearStoredProfile();
    window.location.reload();
  });

  socket.on('sound:cue', (cue) => {
    if (!joined || !cue) return;
    if (cue.type === 'round_end') Sound.playRoundEnd();
  });

  socket.on('student:state', (state) => {
    if (!joined) return;
    handleState(state);
  });

  function renderStudentIntroContent() {
    if (introRendered) return;
    introRendered = true;
    const groups = getCategorySamples(2);
    els.stuIntroCats.innerHTML = groups
      .map((cat) => {
        const icons = cat.samples
          .map((p) => `<div>${renderProductSVG(p)}</div>`)
          .join('');
        return `
          <div class="stu-intro-cat-item" style="border-top: 5px solid ${cat.badgeColor};">
            <span class="cat-badge cat-${cat.id}" style="font-size: 0.88rem; padding: 3px 9px;">${cat.emoji} ${cat.label}</span>
            <div class="stu-intro-icons">${icons}</div>
          </div>`;
      })
      .join('');
  }

  function clearSubmitRetry() {
    if (submitRetryTimer) {
      clearTimeout(submitRetryTimer);
      submitRetryTimer = null;
    }
  }

  function handleState(state) {
    if (state.priceMap) {
      cachedPriceMap = state.priceMap;
      applyPriceMap(state.priceMap);
    }
    if (state.layout) {
      cachedLayout = state.layout;
    }
    if (state.sessionId && myProfile && myProfile.sessionId !== state.sessionId) {
      saveProfile({ ...myProfile, sessionId: state.sessionId });
    }

    const prevPhase = currentState?.phase;
    const prevStage = currentState?.stage;
    const prevRound = currentState?.round;
    currentState = state;

    // 스테이지 전환 또는 새 라운드 진입 시 이전 오버레이/모달/낙관적 잠금 강제 초기화!
    const roundChanged = prevStage !== state.stage || prevRound !== state.round;
    const phaseChanged = prevPhase !== state.phase;
    if (roundChanged || phaseChanged) {
      closeInspectModal();
      endDrag();
      clearPressTimer();
      if (roundChanged || state.phase !== 'playing') {
        clearSubmitRetry();
        if (roundChanged) {
          optimisticSolvedKey = '';
          optimisticSolvedTime = null;
        }
      }
      if (state.phase !== 'playing') {
        stopTimerLoop();
      }
    }

    renderHUD(state);
    renderShelf(state);
    renderOverlayAndSyncTimer(state);
  }

  function formatStudentMissionHtml(m) {
    return `<strong class="mission-price-em">${formatPrice(m.price)}</strong>짜리 <span class="mission-cat-em cat-${m.category}">${escapeHtml(m.categoryLabel)}</span>`;
  }

  function renderHUD(state) {
    const isStage2 = state.stage === 2;
    if (state.stage) {
      els.stuStageBadge.textContent = isStage2 ? 'STAGE 2' : 'STAGE 1';
      els.stuStageBadge.className = `mini-pill ${isStage2 ? 'stage-2' : 'stage-1'}`;
      els.stuRoundBadge.textContent = `R${state.round}/${state.totalRounds}`;
    } else if (state.phase === 'intro') {
      els.stuStageBadge.textContent = '게임 안내';
      els.stuStageBadge.className = 'mini-pill stage-2';
      els.stuRoundBadge.textContent = myProfile?.nickname || '';
    } else {
      els.stuStageBadge.textContent = '대기실';
      els.stuStageBadge.className = 'mini-pill';
      els.stuRoundBadge.textContent = myProfile?.nickname || '';
    }

    if (state.phase === 'round_result' && state.mission) {
      els.stuMissionText.innerHTML = formatStudentMissionHtml(state.mission);
    } else if (state.phase === 'comparison') {
      els.stuMissionText.textContent = '🧪 나의 1·2스테이지 최종 성적표 & 통합 순위!';
    } else if (state.phase === 'lesson') {
      els.stuMissionText.textContent = '🔬 수업 정리: 주기율표의 탄생과 중요성';
    } else if (state.phase === 'intro') {
      els.stuMissionText.textContent = '📖 상품 4종류와 게임 규칙을 확인하세요!';
    } else if (state.phase !== 'playing') {
      els.stuMissionText.textContent = '교실 앞 화면을 확인해 주세요!';
    }

    if (state.phase !== 'playing') {
      els.stuTimer.classList.remove('urgent');
      els.stuTimer.textContent =
        state.phase === 'round_result' ? '0.0초' : `${(state.timeLimit || 15).toFixed(1)}초`;
    }
  }

  function renderShelf(state) {
    const layout = state.layout || cachedLayout;
    if (!layout) return;
    const isStage2 = state.stage === 2;
    const spec = getGridSpec(state.gridMode);

    els.studentShelfGrid.classList.toggle('hidden', isStage2);
    els.studentShelfGrid.classList.toggle('rows-3', spec.rows === 3);
    els.studentShelfGrid.classList.toggle('rows-4', spec.rows === 4);
    els.studentStage2Board.classList.toggle('hidden', !isStage2);

    const key = `${state.gridMode}:${state.stage}:${layout.join(',')}`;
    if (key === lastLayoutKey) return;
    lastLayoutKey = key;

    if (!isStage2) {
      els.studentShelfGrid.innerHTML = layout
        .map((pid, idx) => {
          const p = getProductById(pid, cachedPriceMap);
          if (!p) return '<div></div>';
          return `
            <button type="button" class="shelf-item-btn" data-pid="${p.id}" data-cell-index="${idx}" aria-label="${escapeHtml(p.name)}">
              ${renderProductSVG(p)}
            </button>`;
        })
        .join('');
    } else {
      // 스테이지 2: 가로축(상품 종류 세로 2줄씩) + 세로축(가격 저렴함 ↓ 비쌈)
      els.studentColumnsGrid.innerHTML = CATEGORIES.map((cat) => {
        const cells = [];
        for (let r = 0; r < spec.rows; r++) {
          for (let dc = 0; dc < 2; dc++) {
            const idx = r * spec.cols + cat.cols[dc];
            const pid = layout[idx];
            const p = getProductById(pid, cachedPriceMap);
            cells.push(
              p
                ? `<button type="button" class="shelf-item-btn" data-pid="${p.id}" data-cell-index="${idx}" aria-label="${escapeHtml(p.name)}">${renderProductSVG(p)}</button>`
                : '<div></div>'
            );
          }
        }
        return `
          <div class="student-col-zone zone-${cat.id}">
            <div class="student-col-header" style="background-color: ${cat.badgeColor};">
              ${cat.emoji} ${cat.shortLabel}
            </div>
            <div class="student-col-cells rows-${spec.rows}">${cells.join('')}</div>
          </div>`;
      }).join('');
    }
  }

  // ====================
  // 24개 상품 클릭/터치/롱프레스 이벤트 위임 (Stage 1 & Stage 2 공통)
  // ====================
  function isAlreadySolvedCurrentRound() {
    if (!currentState) return false;
    if (currentState.myRoundRecord) return true;
    return Boolean(activeRoundKey && optimisticSolvedKey === activeRoundKey);
  }

  function canInteract() {
    if (!currentState || currentState.phase !== 'playing' || isAlreadySolvedCurrentRound()) {
      return false;
    }
    if (currentState.readyEndTime && getServerNow() < currentState.readyEndTime) {
      return false;
    }
    return true;
  }

  function clearPressTimer() {
    if (pressTimer) {
      clearTimeout(pressTimer);
      pressTimer = null;
    }
  }

  els.shelfContainer.addEventListener('click', (e) => {
    if (Date.now() < suppressClickUntil) return;
    const btn = e.target.closest('.shelf-item-btn');
    if (!btn || !canInteract()) return;
    Sound.unlock();
    openInspectModal(btn.dataset.pid);
  });

  els.shelfContainer.addEventListener('pointerdown', (e) => {
    const btn = e.target.closest('.shelf-item-btn');
    if (!btn || !canInteract()) return;
    Sound.unlock();

    clearPressTimer();
    pressStart = { x: e.clientX, y: e.clientY, pid: btn.dataset.pid };

    pressTimer = setTimeout(() => {
      pressTimer = null;
      if (!canInteract() || !pressStart.pid) return;
      suppressClickUntil = Date.now() + 450;
      openInspectModal(pressStart.pid);
      startDrag(pressStart.pid, pressStart.x, pressStart.y);
    }, 280);
  });

  els.shelfContainer.addEventListener('pointermove', (e) => {
    if (!pressTimer) return;
    const dx = Math.abs(e.clientX - pressStart.x);
    const dy = Math.abs(e.clientY - pressStart.y);
    if (dx > 14 || dy > 14) clearPressTimer();
  });

  window.addEventListener('pointerup', clearPressTimer);
  window.addEventListener('pointercancel', () => {
    clearPressTimer();
    if (dragState.active) endDrag();
  });

  function openInspectModal(productId) {
    const prod = getProductById(productId, cachedPriceMap);
    if (!prod) return;
    inspectedProductId = productId;
    Sound.playPop();

    els.shelfContainer.querySelectorAll('.shelf-item-btn').forEach((node) => {
      node.classList.toggle('is-selected', node.dataset.pid === productId);
    });

    els.inspectVisual.innerHTML = renderProductSVG(prod);
    els.inspectCatBadge.textContent = prod.categoryLabel;
    els.inspectCatBadge.className = `cat-badge cat-${prod.category}`;
    els.inspectName.textContent = prod.name;
    els.inspectPrice.textContent = formatPrice(prod.price);
    els.inspectBackdrop.classList.remove('hidden');
  }

  function closeInspectModal() {
    inspectedProductId = null;
    els.inspectBackdrop.classList.add('hidden');
    els.shelfContainer.querySelectorAll('.shelf-item-btn.is-selected').forEach((n) => {
      n.classList.remove('is-selected');
    });
  }

  els.btnCloseInspect.addEventListener('click', closeInspectModal);
  els.inspectBackdrop.addEventListener('click', (e) => {
    if (e.target === els.inspectBackdrop) closeInspectModal();
  });

  els.btnAddToCart.addEventListener('click', () => {
    if (inspectedProductId) submitProductOptimistic(inspectedProductId);
  });

  els.cartDropzone.addEventListener('click', () => {
    if (inspectedProductId && canInteract()) submitProductOptimistic(inspectedProductId);
  });

  els.inspectVisual.addEventListener('pointerdown', (e) => {
    if (!inspectedProductId || !canInteract()) return;
    e.preventDefault();
    startDrag(inspectedProductId, e.clientX, e.clientY);
  });

  function startDrag(productId, x, y) {
    const prod = getProductById(productId, cachedPriceMap);
    if (!prod) return;
    dragState = { active: true, productId };
    els.dragGhostSvg.innerHTML = renderProductSVG(prod);
    els.dragGhostPrice.textContent = formatPrice(prod.price);
    els.dragGhost.style.left = `${x}px`;
    els.dragGhost.style.top = `${y}px`;
    els.dragGhost.classList.remove('hidden');
    updateCartHover(x, y);
  }

  function updateCartHover(x, y) {
    const rect = els.cartDropzone.getBoundingClientRect();
    const pad = 22;
    const isOver =
      x >= rect.left - pad &&
      x <= rect.right + pad &&
      y >= rect.top - pad &&
      y <= rect.bottom + pad;
    els.cartDropzone.classList.toggle('drag-over', isOver);
    return isOver;
  }

  function endDrag() {
    dragState = { active: false, productId: null };
    els.dragGhost.classList.add('hidden');
    els.cartDropzone.classList.remove('drag-over');
  }

  window.addEventListener('pointermove', (e) => {
    if (!dragState.active) return;
    els.dragGhost.style.left = `${e.clientX}px`;
    els.dragGhost.style.top = `${e.clientY}px`;
    updateCartHover(e.clientX, e.clientY);
  });

  window.addEventListener('pointerup', (e) => {
    if (!dragState.active) return;
    const droppedOnCart = updateCartHover(e.clientX, e.clientY);
    const pid = dragState.productId;
    endDrag();
    if (droppedOnCart && pid && canInteract()) submitProductOptimistic(pid);
  });

  // ====================
  // 낙관적 UI(Optimistic UI): 0ms 즉시 '담기 완료!' 피드백 + 백그라운드 서버 저장
  // ====================
  function submitProductOptimistic(productId) {
    if (!canInteract()) return;
    const nowLocal = Date.now();
    if (nowLocal < retryLockUntil) return;

    const prod = getProductById(productId, cachedPriceMap);
    const mission = currentState && currentState.mission;
    if (!prod || !mission) return;

    const isCorrectLocal = prod.category === mission.category && prod.price === mission.price;

    if (!isCorrectLocal) {
      // 오답: 0ms 즉시 흔들림 & 안내 (0.5초 재시도 쿨다운)
      retryLockUntil = nowLocal + 500;
      Sound.playWrong();
      navigator.vibrate?.([60, 40, 60]);
      triggerWrongFeedback('다시 찾아보세요!');
      return;
    }

    // 정답: 중복 클릭 원천 차단 + 0ms 즉시 담기 완료 피드백!
    const roundKeySnapshot = activeRoundKey;
    const estElapsed = Math.max(
      0.05,
      Math.min(currentState.timeLimit || 15, (getServerNow() - (currentState.readyEndTime || getServerNow())) / 1000)
    );
    optimisticSolvedKey = roundKeySnapshot;
    optimisticSolvedTime = Number(estElapsed.toFixed(2));

    closeInspectModal();
    Sound.playBarcodeScan();
    navigator.vibrate?.(90);
    showSolvedFeedback(optimisticSolvedTime, false);

    // 백그라운드에서 서버로 전송 (응답 지연 시 1회 자동 재전송)
    const sendToServer = (attempt = 1) => {
      let acked = false;
      clearSubmitRetry();
      if (attempt === 1) {
        submitRetryTimer = setTimeout(() => {
          if (!acked && optimisticSolvedKey === roundKeySnapshot && currentState?.phase === 'playing') {
            sendToServer(2);
          }
        }, 2500);
      }

      socket.emit('student:submit', { productId }, (res) => {
        acked = true;
        clearSubmitRetry();
        if (res && res.ok && res.correct && optimisticSolvedKey === roundKeySnapshot) {
          optimisticSolvedTime = res.timeSec;
          showSolvedFeedback(res.timeSec, true);
        }
      });
    };

    sendToServer(1);
  }

  function triggerWrongFeedback(msg) {
    els.inspectCard.classList.remove('shake');
    void els.inspectCard.offsetWidth;
    els.inspectCard.classList.add('shake');

    els.wrongToast.textContent = `❌ ${msg}`;
    els.wrongToast.classList.remove('hidden');
    if (wrongToastTimer) clearTimeout(wrongToastTimer);
    wrongToastTimer = setTimeout(() => {
      els.wrongToast.classList.add('hidden');
    }, 1100);
  }

  function hideAllOverlayCards() {
    els.stuCountdownNum.classList.add('hidden');
    els.stuStatusCard.classList.add('hidden');
    els.studentIntroCard.classList.add('hidden');
    els.personalCompCard.classList.add('hidden');
    els.studentLessonCard.classList.add('hidden');
  }

  function rankEmoji(rank) {
    if (rank === 1) return '🥇';
    if (rank === 2) return '🥈';
    if (rank === 3) return '🥉';
    return '🏅';
  }

  function setStatusRankBadge(text, isPenalty = false) {
    if (!els.stuRankBadge) return;
    if (!text) {
      els.stuRankBadge.classList.add('hidden');
      els.stuRankBadge.classList.remove('is-penalty');
      return;
    }
    els.stuRankBadge.textContent = text;
    els.stuRankBadge.classList.toggle('is-penalty', isPenalty);
    els.stuRankBadge.classList.remove('hidden');
  }

  function showSolvedFeedback(timeSec, confirmed = true) {
    els.studentOverlay.classList.remove('hidden');
    hideAllOverlayCards();
    els.stuStatusCard.classList.remove('hidden');
    setStatusRankBadge('');
    els.stuStatusEmoji.textContent = '🧾';
    els.stuStatusTitle.textContent = '삑! 담기 완료!';
    els.stuSolvedTimeBig.style.color = 'var(--seven-green)';
    els.stuSolvedTimeBig.textContent = `${Number(timeSec).toFixed(2)}초!`;
    els.stuSolvedTimeBig.classList.remove('hidden');
    els.stuStatusDesc.textContent = confirmed
      ? '기록 저장 완료! 라운드가 끝나면 이번 라운드 순위가 바로 표시됩니다.'
      : '기록을 서버에 저장하는 중... 잠시만 기다려 주세요!';
  }

  function renderPersonalComparison(comp) {
    els.studentOverlay.classList.remove('hidden');
    hideAllOverlayCards();
    els.personalCompCard.classList.remove('hidden');

    const name = comp.nickname || myProfile?.nickname || '나';
    els.pCompTitle.textContent = `🧪 ${name}님의 최종 성적표!`;
    els.pCompS1Time.textContent = `${comp.stage1TotalSec.toFixed(2)}초`;
    els.pCompS2Time.textContent = `${comp.stage2TotalSec.toFixed(2)}초`;
    els.pCompS1Sub.textContent = `정답 ${comp.stage1Correct} / 8`;
    els.pCompS2Sub.textContent = `정답 ${comp.stage2Correct} / 8`;

    const maxSec = Math.max(comp.stage1TotalSec, comp.stage2TotalSec, 1);
    const w1 = Math.max(12, Math.round((comp.stage1TotalSec / maxSec) * 100));
    const w2 = Math.max(12, Math.round((comp.stage2TotalSec / maxSec) * 100));
    els.pCompS1Bar.style.width = `${w1}%`;
    els.pCompS2Bar.style.width = `${w2}%`;

    const totalPlayers = comp.totalPlayers || 0;
    const combinedTotal = typeof comp.combinedTotalSec === 'number'
      ? comp.combinedTotalSec
      : Number((comp.stage1TotalSec + comp.stage2TotalSec).toFixed(2));

    if (comp.combinedRank) {
      els.pCompCombinedRank.textContent = `${rankEmoji(comp.combinedRank)} 최종 통합 ${comp.combinedRank}위`;
      els.pCompCombinedMeta.textContent = totalPlayers > 0 ? `전체 ${totalPlayers}명 중` : '1·2스테이지 합산';
    } else {
      els.pCompCombinedRank.textContent = '1·2스테이지 합산';
      els.pCompCombinedMeta.textContent = '기록 집계';
    }
    els.pCompCombinedTime.textContent = `총 ${combinedTotal.toFixed(2)}초`;

    if (comp.savedRank) {
      els.pCompSavedRank.textContent = `${rankEmoji(comp.savedRank)} 시간 단축 ${comp.savedRank}위`;
    } else {
      els.pCompSavedRank.textContent = '시간 단축 기록';
    }

    if (comp.savedSec > 0) {
      els.pCompSavedBig.textContent = `${comp.savedSec.toFixed(2)}초 단축!`;
      els.pCompSavedPct.textContent = totalPlayers > 0
        ? `전체 ${totalPlayers}명 중 · ${comp.reductionPct.toFixed(1)}% 빨라짐`
        : `약 ${comp.reductionPct.toFixed(1)}% 빨라졌어요!`;
    } else if (comp.savedSec === 0) {
      els.pCompSavedBig.textContent = `0.00초 (동일)`;
      els.pCompSavedPct.textContent = totalPlayers > 0 ? `전체 ${totalPlayers}명 중` : '차이 없음';
    } else {
      els.pCompSavedBig.textContent = `+${Math.abs(comp.savedSec).toFixed(2)}초 차이`;
      els.pCompSavedPct.textContent = '규칙을 익히면 훨씬 빨라져요!';
    }
  }

  function renderOverlayAndSyncTimer(state) {
    const {
      phase,
      myRoundRecord,
      myRoundRank,
      roundTotalPlayers,
      myStageRank,
      myStageTotalSec,
      myStageTotalPlayers,
      stage,
      myComparison
    } = state;

    if (phase === 'playing') {
      const roundKey = `${state.stage}-${state.round}-${state.readyEndTime}`;
      if (roundKey !== activeRoundKey) {
        activeRoundKey = roundKey;
        lastCountdownNumShown = null;
        roundStartRevealed = false;
        hideAllOverlayCards();
        els.studentOverlay.classList.add('hidden');
      }
      startSyncedRoundLoop(state);
      return;
    }

    if (phase === 'intro') {
      renderStudentIntroContent();
      els.studentOverlay.classList.remove('hidden');
      hideAllOverlayCards();
      els.studentIntroCard.classList.remove('hidden');
      return;
    }

    if (phase === 'comparison' && myComparison) {
      renderPersonalComparison(myComparison);
      return;
    }

    if (phase === 'lesson') {
      els.studentOverlay.classList.remove('hidden');
      hideAllOverlayCards();
      els.studentLessonCard.classList.remove('hidden');
      return;
    }

    els.studentOverlay.classList.remove('hidden');
    hideAllOverlayCards();
    els.stuStatusCard.classList.remove('hidden');
    els.stuSolvedTimeBig.classList.add('hidden');
    setStatusRankBadge('');

    if (phase === 'lobby') {
      els.stuStatusEmoji.textContent = '🏪';
      els.stuStatusTitle.textContent = `${myProfile?.nickname || '학생'}님 입장 완료!`;
      els.stuStatusDesc.textContent = '선생님이 스테이지를 시작할 때까지 잠시 기다려 주세요.';
    } else if (phase === 'stage_ready') {
      const spec = getGridSpec(state.gridMode);
      els.stuStatusEmoji.textContent = stage === 2 ? '✨' : '🎲';
      els.stuStatusTitle.textContent =
        stage === 2 ? `스테이지 2: 체계적 진열 (${spec.cols}×${spec.rows})` : `스테이지 1: 마구잡이 진열 (${spec.cols}×${spec.rows})`;
      els.stuStatusDesc.textContent =
        stage === 2
          ? '가로축은 상품 종류(2줄씩), 세로축은 위→아래로 비싸져요! 규칙을 활용해 빠르게 찾아보세요! (제한시간 15초)'
          : `${spec.total}개 상품이 랜덤 배치되었어요! 상품을 터치해 가격을 확인하고 장바구니에 담으세요! (제한시간 15초)`;
    } else if (phase === 'round_result') {
      if (myRoundRecord && !myRoundRecord.isPenalty) {
        els.stuStatusEmoji.textContent = myRoundRank && myRoundRank <= 3 ? rankEmoji(myRoundRank) : '🎉';
        els.stuStatusTitle.textContent = `라운드 ${state.round} 완료!`;
        if (myRoundRank && roundTotalPlayers > 0) {
          setStatusRankBadge(`${rankEmoji(myRoundRank)} 이번 라운드: 전체 ${roundTotalPlayers}명 중 ${myRoundRank}위`, false);
        }
        els.stuSolvedTimeBig.style.color = 'var(--seven-green)';
        els.stuSolvedTimeBig.textContent = `${myRoundRecord.timeSec.toFixed(2)}초!`;
        els.stuSolvedTimeBig.classList.remove('hidden');
        els.stuStatusDesc.textContent = '교실 앞 화면에서 전체 라운드 결과도 확인해 보세요!';
      } else if (!myRoundRecord) {
        els.stuStatusEmoji.textContent = '🏪';
        els.stuStatusTitle.textContent = `${myProfile?.nickname || '학생'}님 합류 완료!`;
        els.stuStatusDesc.textContent = '다음 라운드가 시작되면 바로 함께 참여할 수 있어요!';
      } else {
        const penTime = myRoundRecord.timeSec;
        els.stuStatusEmoji.textContent = '⏰';
        els.stuStatusTitle.textContent = `라운드 ${state.round} 시간 초과`;
        if (myRoundRank && roundTotalPlayers > 0) {
          setStatusRankBadge(`⏰ 이번 라운드: 전체 ${roundTotalPlayers}명 중 ${myRoundRank}위`, true);
        }
        els.stuSolvedTimeBig.style.color = 'var(--seven-red)';
        els.stuSolvedTimeBig.textContent = `${penTime.toFixed(2)}초`;
        els.stuSolvedTimeBig.classList.remove('hidden');
        els.stuStatusDesc.textContent = '실패 페널티(20.00초)가 적용되었어요. 다음 라운드 파이팅!';
      }
    } else if (phase === 'mid_result') {
      els.stuStatusEmoji.textContent = myStageRank && myStageRank <= 3 ? rankEmoji(myStageRank) : '🔥';
      els.stuStatusTitle.textContent = '1~4라운드 중간 순위 발표!';
      if (myStageRank && typeof myStageTotalSec === 'number') {
        const totalTxt = myStageTotalPlayers > 0 ? `전체 ${myStageTotalPlayers}명 중 ${myStageRank}위` : `${myStageRank}위`;
        setStatusRankBadge(`${rankEmoji(myStageRank)} 나의 중간 순위: ${totalTxt}`, false);
        els.stuSolvedTimeBig.style.color = 'var(--seven-orange)';
        els.stuSolvedTimeBig.textContent = `누적 ${myStageTotalSec.toFixed(2)}초`;
        els.stuSolvedTimeBig.classList.remove('hidden');
        els.stuStatusDesc.textContent = '1~4라운드 누적 시간 합계입니다! 교실 앞 화면도 확인해 보세요!';
      } else {
        els.stuStatusDesc.textContent = '교실 앞 큰 화면을 주목해 주세요! 5라운드부터 바로 참여할 수 있어요.';
      }
    } else if (phase === 'stage_result') {
      els.stuStatusEmoji.textContent = myStageRank === 1 ? '👑' : myStageRank && myStageRank <= 3 ? rankEmoji(myStageRank) : '🏆';
      els.stuStatusTitle.textContent = `스테이지 ${stage} 최종 순위 발표!`;
      if (myStageRank && typeof myStageTotalSec === 'number') {
        const totalTxt = myStageTotalPlayers > 0 ? `전체 ${myStageTotalPlayers}명 중 ${myStageRank}위` : `${myStageRank}위`;
        setStatusRankBadge(`${rankEmoji(myStageRank)} 나의 최종 순위: ${totalTxt}`, false);
        els.stuSolvedTimeBig.style.color = 'var(--seven-green)';
        els.stuSolvedTimeBig.textContent = `누적 ${myStageTotalSec.toFixed(2)}초`;
        els.stuSolvedTimeBig.classList.remove('hidden');
        els.stuStatusDesc.textContent = '1~8라운드 최종 누적 시간 합계입니다! 교실 앞 시상식을 함께 보아요!';
      } else {
        els.stuStatusDesc.textContent = '교실 앞 큰 화면에서 최종 순위를 확인해 주세요!';
      }
    } else if (phase === 'comparison') {
      els.stuStatusEmoji.textContent = '🧪';
      els.stuStatusTitle.textContent = '스테이지 1 vs 2 결과 비교 중!';
      els.stuStatusDesc.textContent = '정리된 진열대가 얼마나 빨랐는지 교실 앞 화면에서 확인해 보아요!';
    }
  }

  function startSyncedRoundLoop(state) {
    stopTimerLoop();
    const { readyEndTime, roundEndTime, timeLimit, mission } = state;

    const tick = () => {
      if (!currentState || currentState.phase !== 'playing') return;
      const now = getServerNow();

      if (currentState.myRoundRecord && !currentState.myRoundRecord.isPenalty) {
        showSolvedFeedback(currentState.myRoundRecord.timeSec, true);
        const remainSec = Math.max(0, (roundEndTime - now) / 1000);
        els.stuTimer.textContent = `${remainSec.toFixed(1)}초`;
        els.stuTimer.classList.toggle('urgent', remainSec <= 3.5);
      } else if (optimisticSolvedKey === activeRoundKey && optimisticSolvedTime !== null) {
        showSolvedFeedback(optimisticSolvedTime, false);
        const remainSec = Math.max(0, (roundEndTime - now) / 1000);
        els.stuTimer.textContent = `${remainSec.toFixed(1)}초`;
        els.stuTimer.classList.toggle('urgent', remainSec <= 3.5);
      } else if (now < readyEndTime) {
        const num = Math.max(1, Math.ceil((readyEndTime - now) / 1000));
        els.studentOverlay.classList.remove('hidden');
        hideAllOverlayCards();
        els.stuCountdownNum.classList.remove('hidden');
        els.stuMissionText.textContent = '곧 미션이 공개됩니다!';
        els.stuTimer.textContent = `${(timeLimit || 15).toFixed(1)}초`;
        els.stuTimer.classList.remove('urgent');

        if (num !== lastCountdownNumShown) {
          lastCountdownNumShown = num;
          els.stuCountdownNum.textContent = num;
          els.stuCountdownNum.style.animation = 'none';
          void els.stuCountdownNum.offsetWidth;
          els.stuCountdownNum.style.animation = '';
          Sound.playCountdown(num);
        }
      } else {
        // 플레이 시작! 어떤 이전 오버레이도 무조건 강제 닫힘
        hideAllOverlayCards();
        els.studentOverlay.classList.add('hidden');
        if (!roundStartRevealed) {
          roundStartRevealed = true;
          if (mission) {
            els.stuMissionText.innerHTML = formatStudentMissionHtml(mission);
          }
          Sound.playRoundStart();
        }
        const remainMs = Math.max(0, roundEndTime - now);
        const remainSec = remainMs / 1000;
        els.stuTimer.textContent = `${remainSec.toFixed(1)}초`;
        els.stuTimer.classList.toggle('urgent', remainSec <= 3.5);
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

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }
})();
