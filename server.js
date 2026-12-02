const path = require('path');
const os = require('os');
const fs = require('fs');
const zlib = require('zlib');
const http = require('http');
const express = require('express');
const compression = require('compression');
const { Server } = require('socket.io');
const QRCode = require('qrcode');
const {
  generateRandomPriceMap,
  generateRandomLayout,
  generateOrganizedLayout,
  generateStageMissions,
  getProductById
} = require('./shared/products');

const PORT = Number(process.env.PORT) || 3000;
const TOTAL_ROUNDS = 8;
const FAST_TEST = process.env.FAST_TEST === '1';
const STAGE_TIME_LIMITS = FAST_TEST ? { 1: 2, 2: 2 } : { 1: 15, 2: 15 };
const PENALTY_EXTRA_SECONDS = 5;
const COUNTDOWN_MS = FAST_TEST ? 450 : 3000;
const EARLY_END_DELAY_MS = FAST_TEST ? 120 : 1200;

const app = express();
app.set('trust proxy', true);

// 모든 HTTP 응답에 gzip/deflate 압축 적용
app.use(compression({ threshold: 512 }));

app.use((req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});

const server = http.createServer(app);

// 클라우드 프록시(Render/Koyeb) 및 iOS Safari HTTP/2 연결 유실 방지 타임아웃
server.keepAliveTimeout = 70000;
server.headersTimeout = 75000;
server.requestTimeout = 30000;

const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST'],
    credentials: false
  },
  transports: ['websocket', 'polling'],
  allowEIO3: true,
  pingInterval: 20000,
  pingTimeout: 45000,
  connectTimeout: 30000,
  perMessageDeflate: false,
  maxHttpBufferSize: 1e5
});

app.use(express.json());

// ========================
// 학생 화면(/play) 초경량 단일 인라인 번들러 (Brotli + Gzip 사전 압축)
// ========================
let studentBundleCache = null;

function buildStudentBundle() {
  const readUtf8 = (relPath) => fs.readFileSync(path.join(__dirname, relPath), 'utf8');

  let html = readUtf8('public/student.html');
  const themeCss = readUtf8('public/css/theme.css').replace(/@import\s+url\([^)]+\);?/g, '');
  const studentCss = readUtf8('public/css/student.css');
  const socketIoJs = readUtf8('node_modules/socket.io/client-dist/socket.io.min.js');
  const productsJs = readUtf8('shared/products.js');
  const illustrationsJs = readUtf8('public/js/illustrations.js');
  const soundJs = readUtf8('public/js/sound.js');
  const studentJs = readUtf8('public/js/student.js');

  const safeInlineScript = (code) => code.replace(/<\/script>/gi, '<\\/script>');

  const inlineStyles = `<style id="inlined-student-css">\n${themeCss}\n${studentCss}\n</style>`;
  const inlineScripts = [
    `<script id="inlined-socketio">${safeInlineScript(socketIoJs)}</script>`,
    `<script id="inlined-products">${safeInlineScript(productsJs)}</script>`,
    `<script id="inlined-illustrations">${safeInlineScript(illustrationsJs)}</script>`,
    `<script id="inlined-sound">${safeInlineScript(soundJs)}</script>`,
    `<script id="inlined-student">${safeInlineScript(studentJs)}</script>`
  ].join('\n');

  html = html
    .replace(/<link\s+rel="stylesheet"\s+href="\/css\/theme\.css"\s*\/?>/i, () => '')
    .replace(/<link\s+rel="stylesheet"\s+href="\/css\/student\.css"\s*\/?>/i, () => inlineStyles)
    .replace(/<script\s+src="\/socket\.io\/socket\.io\.js"><\/script>/i, () => '')
    .replace(/<script\s+src="\/shared\/products\.js"><\/script>/i, () => '')
    .replace(/<script\s+src="\/js\/illustrations\.js"><\/script>/i, () => '')
    .replace(/<script\s+src="\/js\/sound\.js"><\/script>/i, () => '')
    .replace(/<script\s+src="\/js\/student\.js"><\/script>/i, () => inlineScripts);

  const rawBuf = Buffer.from(html, 'utf8');
  const gzipBuf = zlib.gzipSync(rawBuf, { level: 9 });
  const brBuf = zlib.brotliCompressSync(rawBuf, {
    params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 6 }
  });

  studentBundleCache = {
    rawBuf,
    gzipBuf,
    brBuf,
    rawKB: (rawBuf.length / 1024).toFixed(1),
    gzipKB: (gzipBuf.length / 1024).toFixed(1),
    brKB: (brBuf.length / 1024).toFixed(1)
  };
  return studentBundleCache;
}

try {
  const b = buildStudentBundle();
  console.log(`📦 학생 화면(/play) 단일 인라인 번들 준비 (원본 ${b.rawKB}KB → Gzip ${b.gzipKB}KB / Brotli ${b.brKB}KB)`);
} catch (err) {
  console.error('⚠️ 학생 번들 빌드 실패:', err.message);
}

app.use('/shared', express.static(path.join(__dirname, 'shared'), { etag: true, maxAge: 0 }));
app.use(express.static(path.join(__dirname, 'public'), { etag: true, maxAge: 0 }));

// 클라우드(Render/Koyeb) 헬스체크
app.get('/healthz', (req, res) => {
  res.status(200).json({ ok: true, uptimeSec: Math.round(process.uptime()) });
});

app.get('/', (req, res) => res.sendFile(path.join(__dirname, 'public', 'master.html')));
app.get('/master', (req, res) => res.sendFile(path.join(__dirname, 'public', 'master.html')));

app.get('/play', (req, res) => {
  if (!studentBundleCache) {
    return res.sendFile(path.join(__dirname, 'public', 'student.html'));
  }
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
  res.setHeader('Vary', 'Accept-Encoding');

  const acceptEnc = String(req.headers['accept-encoding'] || '');
  if (acceptEnc.includes('br')) {
    res.setHeader('Content-Encoding', 'br');
    res.setHeader('Content-Length', studentBundleCache.brBuf.length);
    return res.end(studentBundleCache.brBuf);
  }
  if (acceptEnc.includes('gzip')) {
    res.setHeader('Content-Encoding', 'gzip');
    res.setHeader('Content-Length', studentBundleCache.gzipBuf.length);
    return res.end(studentBundleCache.gzipBuf);
  }
  res.setHeader('Content-Length', studentBundleCache.rawBuf.length);
  return res.end(studentBundleCache.rawBuf);
});

// ========================
// 클라우드 실제 도메인 자동 인식 QR 생성 (로컬 테스트 시 LAN IP 폴백)
// ========================
function getLocalIPv4Address() {
  const interfaces = os.networkInterfaces();
  const candidates = [];
  for (const [name, addrs] of Object.entries(interfaces)) {
    if (!addrs) continue;
    for (const addr of addrs) {
      if (addr.family !== 'IPv4' || addr.internal) continue;
      if (addr.address.startsWith('169.254.')) continue;
      const lower = name.toLowerCase();
      const isVirtual = /virtual|vmware|vbox|vethernet|wsl|docker|tailscale|bluetooth|loopback/.test(lower);
      const isWifi = /wi-fi|wifi|wireless|wlan/.test(lower);
      candidates.push({ address: addr.address, priority: isVirtual ? 3 : isWifi ? 1 : 2 });
    }
  }
  candidates.sort((a, b) => a.priority - b.priority);
  return candidates.length > 0 ? candidates[0].address : 'localhost';
}

const qrCache = new Map();
async function getQrDataUrl(joinUrl) {
  if (qrCache.has(joinUrl)) return qrCache.get(joinUrl);
  const dataUrl = await QRCode.toDataURL(joinUrl, {
    width: 420,
    margin: 2,
    color: { dark: '#4A2E1B', light: '#FFFFFF' }
  });
  if (qrCache.size > 20) qrCache.clear();
  qrCache.set(joinUrl, dataUrl);
  return dataUrl;
}

app.get('/api/qr', async (req, res) => {
  let origin = typeof req.query.origin === 'string' ? req.query.origin.trim().replace(/\/+$/, '') : '';
  const isLocalHost = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin);

  let mode = 'cloud';
  if (!origin) {
    const proto = req.headers['x-forwarded-proto'] || req.protocol || 'http';
    const host = req.headers['x-forwarded-host'] || req.get('host');
    origin = `${proto}://${host}`;
  }
  if (isLocalHost || /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin)) {
    mode = 'local';
    const lanIp = getLocalIPv4Address();
    origin = `http://${lanIp}:${PORT}`;
  }

  const joinUrl = origin.endsWith('/play') ? origin : `${origin}/play`;
  try {
    const qrDataUrl = await getQrDataUrl(joinUrl);
    res.json({ joinUrl, qrDataUrl, mode });
  } catch (err) {
    res.status(500).json({ error: 'QR 생성 실패' });
  }
});

// ========================
// 게임 상태 관리 (24개 상품 · 새 게임 랜덤 가격 · 세션 복구 · 타임스탬프 동기화)
// ========================
function createSessionId() {
  return `sess_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

const DEFAULT_GRID_MODE = '8x3';
const initialPrices = generateRandomPriceMap(DEFAULT_GRID_MODE);

const game = {
  sessionId: createSessionId(),
  gridMode: DEFAULT_GRID_MODE, // '8x4' (32개) | '8x3' (24개)
  phase: 'lobby', // lobby | intro | stage_ready | playing | round_result | mid_result | stage_result | comparison | lesson
  stage: null,
  round: 0,
  roundToken: 0,
  isFinishingRound: false,
  timeLimit: STAGE_TIME_LIMITS[1],
  countdownMs: COUNTDOWN_MS,
  readyEndTime: null,
  roundEndTime: null,
  priceMap: initialPrices,
  priceVersion: 1,
  layouts: {
    1: generateRandomLayout(DEFAULT_GRID_MODE),
    2: generateOrganizedLayout(initialPrices, DEFAULT_GRID_MODE)
  },
  missions: {
    1: generateStageMissions(initialPrices, DEFAULT_GRID_MODE),
    2: generateStageMissions(initialPrices, DEFAULT_GRID_MODE)
  },
  currentRoundResults: [],
  completedStages: { 1: false, 2: false },
  stageSnapshots: { 1: null, 2: null }
};

function randomizePricesForNewGame() {
  const mode = game.gridMode;
  const newPrices = generateRandomPriceMap(mode);
  game.priceMap = newPrices;
  game.priceVersion += 1;
  game.layouts[1] = generateRandomLayout(mode);
  game.layouts[2] = generateOrganizedLayout(newPrices, mode);
  game.missions[1] = generateStageMissions(newPrices, mode);
  game.missions[2] = generateStageMissions(newPrices, mode);
}

const players = new Map();
const socketToPlayerId = new Map();

let roundEndTimer = null;
let earlyEndTimer = null;
let masterFlushTimer = null;
const MASTER_COALESCE_MS = 50;
const lastSoundCueAt = {};

function emitMasterSoundThrottled(type, minGapMs = 0) {
  const now = Date.now();
  if (minGapMs > 0 && lastSoundCueAt[type] && now - lastSoundCueAt[type] < minGapMs) {
    return;
  }
  lastSoundCueAt[type] = now;
  io.to('masters').emit('sound:cue', { type });
}

function clearTimers() {
  if (roundEndTimer) {
    clearTimeout(roundEndTimer);
    roundEndTimer = null;
  }
  if (earlyEndTimer) {
    clearTimeout(earlyEndTimer);
    earlyEndTimer = null;
  }
}

function getCurrentMission() {
  if (!game.stage || game.round < 1 || game.round > TOTAL_ROUNDS) return null;
  return game.missions[game.stage][game.round - 1] || null;
}

function getPlayerStageRecords(player, stage) {
  return stage === 1 ? player.stage1Rounds : player.stage2Rounds;
}

function computePlayerStageTotal(player, stage, upToRound = TOTAL_ROUNDS) {
  const limit = STAGE_TIME_LIMITS[stage];
  const penaltyTime = Number((limit + PENALTY_EXTRA_SECONDS).toFixed(2));
  const records = getPlayerStageRecords(player, stage);
  const playedKeys = Object.keys(records);

  let totalSec = 0;
  let correctCount = 0;
  let penaltyCount = 0;
  for (let r = 1; r <= upToRound; r++) {
    const rec = records[r];
    if (rec) {
      totalSec += rec.timeSec;
      if (rec.isPenalty) penaltyCount++;
      else correctCount++;
    } else {
      totalSec += penaltyTime;
      penaltyCount++;
    }
  }
  return {
    playedCount: playedKeys.length,
    totalSec: Number(totalSec.toFixed(2)),
    avgSec: Number((totalSec / upToRound).toFixed(2)),
    correctCount,
    penaltyCount
  };
}

function computeCumulativeLeaderboard(stage, upToRound) {
  const list = [];
  for (const player of players.values()) {
    const records = getPlayerStageRecords(player, stage);
    if (Object.keys(records).length === 0 && !player.connected) continue;
    const stats = computePlayerStageTotal(player, stage, upToRound);
    list.push({
      playerId: player.id,
      nickname: player.nickname,
      avatarColor: player.avatarColor,
      connected: player.connected,
      totalSec: stats.totalSec,
      avgSec: stats.avgSec,
      correctCount: stats.correctCount,
      penaltyCount: stats.penaltyCount
    });
  }

  list.sort((a, b) => a.totalSec - b.totalSec || b.correctCount - a.correctCount || a.nickname.localeCompare(b.nickname));
  return list.map((item, idx) => ({ ...item, rank: idx + 1 }));
}

function computeStageSummary(stage) {
  const leaderboard = computeCumulativeLeaderboard(stage, TOTAL_ROUNDS);
  const playerCount = leaderboard.length;
  const totalTimeSec = Number(
    leaderboard.reduce((acc, item) => acc + item.totalSec, 0).toFixed(2)
  );
  const avgPerPlayerSec = playerCount > 0 ? Number((totalTimeSec / playerCount).toFixed(2)) : 0;
  const avgPerRoundSec =
    playerCount > 0 ? Number((totalTimeSec / (playerCount * TOTAL_ROUNDS)).toFixed(2)) : 0;
  const totalCorrect = leaderboard.reduce((acc, item) => acc + item.correctCount, 0);
  const totalAttempts = playerCount * TOTAL_ROUNDS;
  const accuracyPct = totalAttempts > 0 ? Number(((totalCorrect / totalAttempts) * 100).toFixed(1)) : 0;

  return {
    stage,
    playerCount,
    totalTimeSec,
    avgPerPlayerSec,
    avgPerRoundSec,
    accuracyPct,
    leaderboard
  };
}

function computeCombinedRankings() {
  const entries = [];
  for (const player of players.values()) {
    const s1Keys = Object.keys(player.stage1Rounds || {});
    const s2Keys = Object.keys(player.stage2Rounds || {});
    if (s1Keys.length === 0 && s2Keys.length === 0 && !player.connected) continue;

    const s1 = computePlayerStageTotal(player, 1, TOTAL_ROUNDS);
    const s2 = computePlayerStageTotal(player, 2, TOTAL_ROUNDS);
    const combinedTotalSec = Number((s1.totalSec + s2.totalSec).toFixed(2));
    const savedSec = Number((s1.totalSec - s2.totalSec).toFixed(2));
    const reductionPct =
      s1.totalSec > 0 ? Number(((savedSec / s1.totalSec) * 100).toFixed(1)) : 0;

    entries.push({
      playerId: player.id,
      nickname: player.nickname,
      avatarColor: player.avatarColor,
      connected: player.connected,
      stage1TotalSec: s1.totalSec,
      stage2TotalSec: s2.totalSec,
      stage1Correct: s1.correctCount,
      stage2Correct: s2.correctCount,
      stage1PlayedCount: s1.playedCount,
      stage2PlayedCount: s2.playedCount,
      combinedTotalSec,
      savedSec,
      reductionPct
    });
  }

  const combinedLeaderboard = [...entries]
    .sort(
      (a, b) =>
        a.combinedTotalSec - b.combinedTotalSec ||
        a.stage2TotalSec - b.stage2TotalSec ||
        a.nickname.localeCompare(b.nickname)
    )
    .map((item, idx) => ({ ...item, rank: idx + 1 }));

  const savedLeaderboard = [...entries]
    .sort(
      (a, b) =>
        b.savedSec - a.savedSec ||
        a.combinedTotalSec - b.combinedTotalSec ||
        a.nickname.localeCompare(b.nickname)
    )
    .map((item, idx) => ({ ...item, rank: idx + 1 }));

  return {
    totalPlayers: entries.length,
    combinedLeaderboard,
    savedLeaderboard
  };
}

function getComparisonData() {
  const s1 = game.stageSnapshots[1] || computeStageSummary(1);
  const s2 = game.stageSnapshots[2] || computeStageSummary(2);
  const savedTotalSec = Number((s1.totalTimeSec - s2.totalTimeSec).toFixed(2));
  const savedPerPlayerSec = Number((s1.avgPerPlayerSec - s2.avgPerPlayerSec).toFixed(2));
  const reductionPct =
    s1.totalTimeSec > 0 ? Number(((savedTotalSec / s1.totalTimeSec) * 100).toFixed(1)) : 0;
  const rankings = computeCombinedRankings();

  return {
    stage1: s1,
    stage2: s2,
    savedTotalSec,
    savedPerPlayerSec,
    reductionPct,
    totalRankedPlayers: rankings.totalPlayers,
    combinedLeaderboard: rankings.combinedLeaderboard,
    savedLeaderboard: rankings.savedLeaderboard
  };
}

function computePersonalComparison(player, precomputedComp) {
  if (!player) return null;
  const comp = precomputedComp || getComparisonData();
  const foundCombined = comp.combinedLeaderboard.find((item) => item.playerId === player.id);
  const foundSaved = comp.savedLeaderboard.find((item) => item.playerId === player.id);

  if (foundCombined) {
    return {
      nickname: player.nickname,
      stage1TotalSec: foundCombined.stage1TotalSec,
      stage2TotalSec: foundCombined.stage2TotalSec,
      stage1Correct: foundCombined.stage1Correct,
      stage2Correct: foundCombined.stage2Correct,
      stage1PlayedCount: foundCombined.stage1PlayedCount,
      stage2PlayedCount: foundCombined.stage2PlayedCount,
      combinedTotalSec: foundCombined.combinedTotalSec,
      combinedRank: foundCombined.rank,
      savedSec: foundCombined.savedSec,
      savedRank: foundSaved ? foundSaved.rank : null,
      reductionPct: foundCombined.reductionPct,
      totalPlayers: comp.totalRankedPlayers
    };
  }

  const s1 = computePlayerStageTotal(player, 1, TOTAL_ROUNDS);
  const s2 = computePlayerStageTotal(player, 2, TOTAL_ROUNDS);
  const combinedTotalSec = Number((s1.totalSec + s2.totalSec).toFixed(2));
  const savedSec = Number((s1.totalSec - s2.totalSec).toFixed(2));
  const reductionPct =
    s1.totalSec > 0 ? Number(((savedSec / s1.totalSec) * 100).toFixed(1)) : 0;

  return {
    nickname: player.nickname,
    stage1TotalSec: s1.totalSec,
    stage2TotalSec: s2.totalSec,
    stage1Correct: s1.correctCount,
    stage2Correct: s2.correctCount,
    stage1PlayedCount: s1.playedCount,
    stage2PlayedCount: s2.playedCount,
    combinedTotalSec,
    combinedRank: null,
    savedSec,
    savedRank: null,
    reductionPct,
    totalPlayers: comp.totalRankedPlayers
  };
}

function serializePlayersForMaster() {
  const list = [];
  for (const p of players.values()) {
    list.push({
      playerId: p.id,
      nickname: p.nickname,
      avatarColor: p.avatarColor,
      connected: p.connected,
      joinedAt: p.joinedAt
    });
  }
  return list;
}

function buildMasterState() {
  const mission = getCurrentMission();
  let connectedCount = 0;
  for (const p of players.values()) {
    if (p.connected) connectedCount++;
  }
  let solvedCount = 0;
  for (const r of game.currentRoundResults) {
    if (!r.isPenalty) solvedCount++;
  }

  let midLeaderboard = null;
  let stageSummary = null;
  let comparison = null;

  if (game.phase === 'mid_result' && game.stage) {
    midLeaderboard = computeCumulativeLeaderboard(game.stage, 4);
  }
  if (game.phase === 'stage_result' && game.stage) {
    stageSummary = game.stageSnapshots[game.stage] || computeStageSummary(game.stage);
  }
  if (game.phase === 'comparison' || game.phase === 'lesson') {
    comparison = getComparisonData();
  }

  return {
    serverTime: Date.now(),
    sessionId: game.sessionId,
    gridMode: game.gridMode,
    phase: game.phase,
    stage: game.stage,
    round: game.round,
    totalRounds: TOTAL_ROUNDS,
    timeLimit: game.timeLimit,
    countdownMs: game.countdownMs,
    readyEndTime: game.readyEndTime,
    roundEndTime: game.roundEndTime,
    priceVersion: game.priceVersion,
    priceMap: game.priceMap,
    layout: game.stage ? game.layouts[game.stage] : null,
    mission: mission
      ? {
          round: mission.round,
          category: mission.category,
          categoryLabel: mission.categoryLabel,
          price: mission.price,
          priceBand: mission.priceBand,
          missionText: mission.missionText,
          revealProduct:
            game.phase === 'round_result' ? getProductById(mission.productId, game.priceMap) : null
        }
      : null,
    players: serializePlayersForMaster(),
    connectedCount,
    solvedCount,
    roundResults: game.currentRoundResults,
    midLeaderboard,
    stageSummary,
    completedStages: game.completedStages,
    comparison
  };
}

function buildSharedStudentBase(includeCatalog = true) {
  const mission = getCurrentMission();
  const base = {
    serverTime: Date.now(),
    sessionId: game.sessionId,
    gridMode: game.gridMode,
    phase: game.phase,
    stage: game.stage,
    round: game.round,
    totalRounds: TOTAL_ROUNDS,
    timeLimit: game.timeLimit,
    countdownMs: game.countdownMs,
    penaltyExtra: PENALTY_EXTRA_SECONDS,
    readyEndTime: game.readyEndTime,
    roundEndTime: game.roundEndTime,
    priceVersion: game.priceVersion,
    mission: mission
      ? {
          round: mission.round,
          category: mission.category,
          categoryLabel: mission.categoryLabel,
          price: mission.price,
          priceBand: mission.priceBand,
          missionText: mission.missionText
        }
      : null
  };
  if (includeCatalog) {
    base.priceMap = game.priceMap;
    base.layout = game.stage ? game.layouts[game.stage] : null;
  }
  return base;
}

function buildStudentState(playerId, sharedBase, precomputedLbInfo, precomputedComp) {
  const base = sharedBase || buildSharedStudentBase(true);
  const player = playerId ? players.get(playerId) : null;
  const myRoundRecord =
    player && game.stage && game.round >= 1
      ? getPlayerStageRecords(player, game.stage)[game.round] || null
      : null;

  let myRoundRank = null;
  const roundTotalPlayers = game.currentRoundResults.length;
  if (player && (game.phase === 'playing' || game.phase === 'round_result')) {
    const foundRound = game.currentRoundResults.find((r) => r.playerId === player.id);
    if (foundRound) {
      myRoundRank = foundRound.rank;
    }
  }

  let myStageRank = null;
  let myStageTotalSec = null;
  let myStageTotalPlayers = 0;
  if (player && game.stage && (game.phase === 'mid_result' || game.phase === 'stage_result')) {
    if (precomputedLbInfo) {
      myStageTotalPlayers = precomputedLbInfo.total;
      const found = precomputedLbInfo.map.get(player.id);
      if (found) {
        myStageRank = found.rank;
        myStageTotalSec = found.totalSec;
      }
    } else {
      const upTo = game.phase === 'mid_result' ? 4 : TOTAL_ROUNDS;
      const lb = computeCumulativeLeaderboard(game.stage, upTo);
      myStageTotalPlayers = lb.length;
      const found = lb.find((item) => item.playerId === player.id);
      if (found) {
        myStageRank = found.rank;
        myStageTotalSec = found.totalSec;
      }
    }
  }

  let myComparison = null;
  if (player && (game.phase === 'comparison' || game.phase === 'lesson')) {
    myComparison = computePersonalComparison(player, precomputedComp);
  }

  return {
    ...base,
    myRoundRecord,
    myRoundRank,
    roundTotalPlayers,
    myStageRank,
    myStageTotalSec,
    myStageTotalPlayers,
    myComparison
  };
}

function scheduleMasterBroadcast() {
  if (masterFlushTimer) return;
  masterFlushTimer = setTimeout(() => {
    masterFlushTimer = null;
    io.to('masters').emit('master:state', buildMasterState());
  }, MASTER_COALESCE_MS);
}

function flushMasterBroadcastNow() {
  if (masterFlushTimer) {
    clearTimeout(masterFlushTimer);
    masterFlushTimer = null;
  }
  io.to('masters').emit('master:state', buildMasterState());
}

function broadcastAllStatesNow(includeCatalog = true) {
  flushMasterBroadcastNow();

  const sharedBase = buildSharedStudentBase(includeCatalog);
  let lbInfo = null;
  if (game.stage && (game.phase === 'mid_result' || game.phase === 'stage_result')) {
    const upTo = game.phase === 'mid_result' ? 4 : TOTAL_ROUNDS;
    const lb = computeCumulativeLeaderboard(game.stage, upTo);
    lbInfo = {
      total: lb.length,
      map: new Map(lb.map((item) => [item.playerId, item]))
    };
  }

  let compData = null;
  if (game.phase === 'comparison' || game.phase === 'lesson') {
    compData = getComparisonData();
  }

  for (const [sockId, pId] of socketToPlayerId.entries()) {
    const sock = io.sockets.sockets.get(sockId);
    if (sock) {
      sock.emit('student:state', buildStudentState(pId, sharedBase, lbInfo, compData));
    }
  }
}

function finishCurrentRound(expectedToken) {
  if (game.phase !== 'playing' || game.isFinishingRound) return;
  if (typeof expectedToken === 'number' && expectedToken !== game.roundToken) return;

  game.isFinishingRound = true;
  clearTimers();

  const stage = game.stage;
  const round = game.round;
  const penaltyTime = Number((game.timeLimit + PENALTY_EXTRA_SECONDS).toFixed(2));
  const now = Date.now();
  const existingIds = new Set(game.currentRoundResults.map((r) => r.playerId));

  for (const player of players.values()) {
    const records = getPlayerStageRecords(player, stage);
    const hasParticipated = player.connected || Object.keys(records).length > 0;
    if (hasParticipated && !records[round]) {
      records[round] = {
        timeSec: penaltyTime,
        isPenalty: true,
        submittedAt: now
      };
    }
    if (records[round] && !existingIds.has(player.id)) {
      existingIds.add(player.id);
      game.currentRoundResults.push({
        playerId: player.id,
        nickname: player.nickname,
        avatarColor: player.avatarColor,
        timeSec: records[round].timeSec,
        isPenalty: records[round].isPenalty,
        submittedAt: records[round].submittedAt
      });
    }
  }

  game.currentRoundResults.sort((a, b) => {
    if (a.isPenalty !== b.isPenalty) return a.isPenalty ? 1 : -1;
    if (a.timeSec !== b.timeSec) return a.timeSec - b.timeSec;
    return a.submittedAt - b.submittedAt;
  });
  game.currentRoundResults = game.currentRoundResults.map((item, idx) => ({
    ...item,
    rank: idx + 1
  }));

  game.phase = 'round_result';

  if (round === TOTAL_ROUNDS) {
    game.completedStages[stage] = true;
    game.stageSnapshots[stage] = computeStageSummary(stage);
  }

  game.isFinishingRound = false;
  broadcastAllStatesNow(false);
  io.emit('sound:cue', { type: 'round_end' });
}

function startNextRoundSynced() {
  if (!game.stage) return;
  if (game.round >= TOTAL_ROUNDS) return;
  if (game.phase === 'playing') return;

  clearTimers();
  game.roundToken += 1;
  const activeToken = game.roundToken;

  const now = Date.now();
  game.round += 1;
  game.currentRoundResults = [];
  game.phase = 'playing';
  game.readyEndTime = now + game.countdownMs;
  game.roundEndTime = game.readyEndTime + game.timeLimit * 1000;
  game.isFinishingRound = false;

  broadcastAllStatesNow(game.round === 1);

  const totalWaitMs = Math.max(100, game.roundEndTime - Date.now() + 150);
  roundEndTimer = setTimeout(() => {
    finishCurrentRound(activeToken);
  }, totalWaitMs);
}

// ========================
// Socket.IO 이벤트 핸들러
// ========================
io.on('connection', (socket) => {
  socket.on('clock:sync', (payload, ack) => {
    if (typeof ack === 'function') {
      ack({
        clientSentAt: payload && payload.clientSentAt ? payload.clientSentAt : 0,
        serverTime: Date.now()
      });
    }
  });

  socket.on('master:join', () => {
    socket.join('masters');
    socket.emit('master:state', buildMasterState());
  });

  // 대기실 진열대 규격 선택 ('8x4' | '8x3')
  socket.on('master:set_grid_mode', ({ gridMode }) => {
    if (gridMode !== '8x4' && gridMode !== '8x3') return;
    if (game.phase !== 'lobby') return;
    game.gridMode = gridMode;
    randomizePricesForNewGame();
    broadcastAllStatesNow(true);
  });

  socket.on('master:kick_player', ({ playerId }) => {
    const p = players.get(playerId);
    if (!p) return;
    if (p.socketId) {
      const s = io.sockets.sockets.get(p.socketId);
      if (s) {
        s.emit('student:kicked', { reason: '선생님에 의해 퇴장되었습니다.' });
        s.disconnect(true);
      }
      socketToPlayerId.delete(p.socketId);
    }
    players.delete(playerId);
    scheduleMasterBroadcast();
  });

  socket.on('master:kick_all_players', () => {
    game.sessionId = createSessionId();
    for (const p of players.values()) {
      if (p.socketId) {
        const s = io.sockets.sockets.get(p.socketId);
        if (s) {
          s.emit('student:kicked', { reason: '선생님이 모든 참여자를 내보냈습니다.' });
          s.disconnect(true);
        }
      }
    }
    players.clear();
    socketToPlayerId.clear();
    flushMasterBroadcastNow();
  });

  socket.on('master:show_intro', () => {
    clearTimers();
    game.roundToken += 1;
    game.isFinishingRound = false;
    randomizePricesForNewGame();
    game.phase = 'intro';
    game.stage = null;
    game.round = 0;
    game.readyEndTime = null;
    game.roundEndTime = null;
    game.currentRoundResults = [];
    game.completedStages = { 1: false, 2: false };
    game.stageSnapshots = { 1: null, 2: null };
    for (const p of players.values()) {
      p.stage1Rounds = {};
      p.stage2Rounds = {};
    }
    broadcastAllStatesNow(true);
  });

  socket.on('master:start_stage', ({ stage, freshPrices } = {}) => {
    const targetStage = stage === 2 ? 2 : 1;
    clearTimers();
    game.roundToken += 1;
    game.isFinishingRound = false;

    if (freshPrices || (game.phase === 'lobby' && targetStage === 1)) {
      randomizePricesForNewGame();
    }

    game.stage = targetStage;
    game.round = 0;
    game.timeLimit = STAGE_TIME_LIMITS[targetStage];
    game.currentRoundResults = [];
    game.readyEndTime = null;
    game.roundEndTime = null;
    game.phase = 'stage_ready';

    if (targetStage === 1) {
      game.layouts[1] = generateRandomLayout(game.gridMode);
      game.missions[1] = generateStageMissions(game.priceMap, game.gridMode);
      game.completedStages[1] = false;
      game.stageSnapshots[1] = null;
      for (const p of players.values()) p.stage1Rounds = {};
    } else {
      game.layouts[2] = generateOrganizedLayout(game.priceMap, game.gridMode);
      game.missions[2] = generateStageMissions(game.priceMap, game.gridMode);
      game.completedStages[2] = false;
      game.stageSnapshots[2] = null;
      for (const p of players.values()) p.stage2Rounds = {};
    }

    broadcastAllStatesNow(true);
  });

  socket.on('master:start_next_round', () => {
    startNextRoundSynced();
  });

  socket.on('master:end_round_early', () => {
    if (game.phase === 'playing') {
      finishCurrentRound(game.roundToken);
    }
  });

  socket.on('master:show_mid_result', () => {
    if (game.phase === 'round_result' && game.round === 4) {
      game.phase = 'mid_result';
      broadcastAllStatesNow(false);
      io.to('masters').emit('sound:cue', { type: 'mid_result' });
    }
  });

  socket.on('master:show_stage_result', () => {
    if (game.phase === 'round_result' && game.round === TOTAL_ROUNDS) {
      game.completedStages[game.stage] = true;
      game.stageSnapshots[game.stage] = computeStageSummary(game.stage);
      game.phase = 'stage_result';
      broadcastAllStatesNow(false);
      io.to('masters').emit('sound:cue', { type: 'fanfare' });
    }
  });

  socket.on('master:show_comparison', () => {
    game.phase = 'comparison';
    broadcastAllStatesNow(false);
    io.to('masters').emit('sound:cue', { type: 'fanfare' });
  });

  socket.on('master:show_lesson', () => {
    game.phase = 'lesson';
    broadcastAllStatesNow(false);
    io.to('masters').emit('sound:cue', { type: 'mid_result' });
  });

  socket.on('master:reset_game', ({ keepPlayers } = {}) => {
    clearTimers();
    game.roundToken += 1;
    game.isFinishingRound = false;
    game.phase = 'lobby';
    game.stage = null;
    game.round = 0;
    game.readyEndTime = null;
    game.roundEndTime = null;
    game.currentRoundResults = [];
    game.completedStages = { 1: false, 2: false };
    game.stageSnapshots = { 1: null, 2: null };
    randomizePricesForNewGame();

    if (keepPlayers) {
      for (const p of players.values()) {
        p.stage1Rounds = {};
        p.stage2Rounds = {};
      }
    } else {
      game.sessionId = createSessionId();
      for (const p of players.values()) {
        if (p.socketId) {
          const s = io.sockets.sockets.get(p.socketId);
          if (s) s.emit('student:reset');
        }
      }
      players.clear();
      socketToPlayerId.clear();
    }
    broadcastAllStatesNow(true);
  });

  // 학생 새로고침/튕김 시 자동 세션 복구 전용 체크
  socket.on('student:restore', ({ playerId, sessionId }, ack) => {
    if (!playerId || sessionId !== game.sessionId) {
      if (ack) ack({ ok: false, sessionId: game.sessionId });
      return;
    }
    const existing = players.get(playerId);
    if (!existing) {
      if (ack) ack({ ok: false, sessionId: game.sessionId });
      return;
    }
    if (existing.socketId && existing.socketId !== socket.id) {
      socketToPlayerId.delete(existing.socketId);
    }
    existing.socketId = socket.id;
    existing.connected = true;
    socketToPlayerId.set(socket.id, existing.id);

    if (ack) {
      ack({
        ok: true,
        sessionId: game.sessionId,
        playerId: existing.id,
        nickname: existing.nickname,
        avatarColor: existing.avatarColor,
        state: buildStudentState(existing.id, buildSharedStudentBase(true))
      });
    }
    scheduleMasterBroadcast();
  });

  // 학생 신규 입장 및 재접속
  socket.on('student:join', ({ playerId, nickname, avatarColor }, ack) => {
    const cleanName = String(nickname || '').trim().slice(0, 12);
    if (!cleanName) {
      if (ack) ack({ ok: false, error: '닉네임을 입력해 주세요!' });
      return;
    }

    const id =
      playerId && typeof playerId === 'string'
        ? playerId
        : `p_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    let existing = players.get(id);

    for (const p of players.values()) {
      if (p.id !== id && p.nickname.toLowerCase() === cleanName.toLowerCase() && p.connected) {
        if (ack) ack({ ok: false, error: '이미 사용 중인 닉네임이에요! 다른 이름을 써주세요.' });
        return;
      }
    }

    let isNew = false;
    if (existing) {
      if (existing.socketId && existing.socketId !== socket.id) {
        socketToPlayerId.delete(existing.socketId);
      }
      existing.socketId = socket.id;
      existing.nickname = cleanName;
      if (avatarColor) existing.avatarColor = avatarColor;
      existing.connected = true;
    } else {
      isNew = true;
      existing = {
        id,
        socketId: socket.id,
        nickname: cleanName,
        avatarColor: avatarColor || '#F47B20',
        connected: true,
        joinedAt: Date.now(),
        stage1Rounds: {},
        stage2Rounds: {}
      };
      players.set(id, existing);
    }

    socketToPlayerId.set(socket.id, id);

    if (ack) {
      ack({
        ok: true,
        sessionId: game.sessionId,
        playerId: id,
        nickname: existing.nickname,
        avatarColor: existing.avatarColor,
        state: buildStudentState(id, buildSharedStudentBase(true))
      });
    }

    scheduleMasterBroadcast();
    if (isNew) {
      emitMasterSoundThrottled('door_chime', 180);
    }
  });

  socket.on('student:submit', ({ productId }, ack) => {
    const playerId = socketToPlayerId.get(socket.id);
    if (!playerId) {
      if (ack) ack({ ok: false, error: '먼저 입장해 주세요.' });
      return;
    }
    if (game.phase !== 'playing' || game.isFinishingRound) {
      if (ack) ack({ ok: false, error: '지금은 제출 시간이 아닙니다.' });
      return;
    }

    const now = Date.now();
    if (game.readyEndTime && now < game.readyEndTime - 100) {
      if (ack) ack({ ok: false, error: '카운트다운이 끝난 뒤 제출해 주세요.' });
      return;
    }

    const player = players.get(playerId);
    const mission = getCurrentMission();
    if (!player || !mission) {
      if (ack) ack({ ok: false, error: '라운드 정보를 찾을 수 없습니다.' });
      return;
    }

    const records = getPlayerStageRecords(player, game.stage);
    if (records[game.round]) {
      if (ack) ack({ ok: true, alreadySolved: true, correct: true, timeSec: records[game.round].timeSec });
      return;
    }

    if (productId !== mission.productId) {
      if (ack) {
        ack({
          ok: true,
          correct: false,
          message: '다시 찾아보세요!'
        });
      }
      return;
    }

    const rawElapsed = (now - (game.readyEndTime || now)) / 1000;
    const clampedSec = Number(Math.max(0.05, Math.min(game.timeLimit, rawElapsed)).toFixed(2));

    records[game.round] = {
      timeSec: clampedSec,
      isPenalty: false,
      submittedAt: now
    };

    game.currentRoundResults.push({
      playerId: player.id,
      nickname: player.nickname,
      avatarColor: player.avatarColor,
      timeSec: clampedSec,
      isPenalty: false,
      submittedAt: now
    });

    game.currentRoundResults.sort((a, b) => {
      if (a.timeSec !== b.timeSec) return a.timeSec - b.timeSec;
      return a.submittedAt - b.submittedAt;
    });
    game.currentRoundResults = game.currentRoundResults.map((item, idx) => ({
      ...item,
      rank: idx + 1
    }));

    const myEntry = game.currentRoundResults.find((r) => r.playerId === player.id);

    if (ack) {
      ack({
        ok: true,
        correct: true,
        timeSec: clampedSec,
        rank: myEntry ? myEntry.rank : 1
      });
    }

    socket.emit('student:state', buildStudentState(player.id, buildSharedStudentBase(false)));
    scheduleMasterBroadcast();
    emitMasterSoundThrottled('scan_soft', 80);

    let activeCount = 0;
    let allSolved = true;
    for (const p of players.values()) {
      if (p.connected) {
        activeCount++;
        if (!getPlayerStageRecords(p, game.stage)[game.round]) {
          allSolved = false;
          break;
        }
      }
    }

    if (activeCount > 0 && allSolved && !earlyEndTimer) {
      const activeToken = game.roundToken;
      earlyEndTimer = setTimeout(() => {
        earlyEndTimer = null;
        finishCurrentRound(activeToken);
      }, EARLY_END_DELAY_MS);
    }
  });

  socket.on('disconnect', () => {
    const playerId = socketToPlayerId.get(socket.id);
    if (playerId) {
      socketToPlayerId.delete(socket.id);
      const p = players.get(playerId);
      if (p && p.socketId === socket.id) {
        p.connected = false;
        p.socketId = null;
      }
      scheduleMasterBroadcast();
    }
  });
});

server.listen(PORT, '0.0.0.0', () => {
  console.log('\n======================================================');
  console.log('  🏪 편의점 습격: 내 물건 어디 갔어? (클라우드/웹 멀티플레이어 서버)');
  console.log('======================================================');
  console.log(`  ▶ Listening on port : ${PORT}`);
  console.log(`  ▶ 교사(마스터) 화면 : http://localhost:${PORT}/master`);
  console.log(`  ▶ 학생(모바일) 화면 : http://localhost:${PORT}/play`);
  console.log('======================================================\n');
});
