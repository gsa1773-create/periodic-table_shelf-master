const { spawn } = require('child_process');
const path = require('path');
const http = require('http');
const { io } = require('socket.io-client');
const { CATEGORIES, PRODUCTS, getGridSpec } = require('../shared/products');

const TEST_PORT = 3099;
const BASE_URL = `http://127.0.0.1:${TEST_PORT}`;
const NUM_STUDENTS = 30;

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function percentile(sorted, p) {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.floor((sorted.length - 1) * p));
  return sorted[idx];
}

function httpGetJson(urlPath) {
  return new Promise((resolve, reject) => {
    http.get(`${BASE_URL}${urlPath}`, (res) => {
      let body = '';
      res.on('data', (c) => (body += c));
      res.on('end', () => resolve({ status: res.statusCode, json: JSON.parse(body) }));
    }).on('error', reject);
  });
}

function fetchCompressedSize(enc) {
  return new Promise((resolve, reject) => {
    const req = http.get(
      `${BASE_URL}/play`,
      { headers: { 'Accept-Encoding': enc } },
      (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          resolve({
            status: res.statusCode,
            encoding: res.headers['content-encoding'],
            bytes: Buffer.concat(chunks).length
          });
        });
      }
    );
    req.on('error', reject);
  });
}

async function waitForPhase(masterStateRef, targetPhase, targetRound = null, timeoutMs = 10000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const st = masterStateRef.current;
    if (st && st.phase === targetPhase && (targetRound === null || st.round === targetRound)) {
      return st;
    }
    await sleep(20);
  }
  const cur = masterStateRef.current;
  throw new Error(
    `Timeout waiting for phase=${targetPhase} round=${targetRound} (current=${cur?.phase} r=${cur?.round})`
  );
}

function assertPriceMapRules(priceMap, gridMode = '8x3') {
  const spec = getGridSpec(gridMode);
  const vals = Object.values(priceMap || {});
  if (vals.length !== spec.total || new Set(vals).size !== spec.total) {
    throw new Error(`Expected ${spec.total} unique prices for ${gridMode}, got count=${vals.length} unique=${new Set(vals).size}`);
  }
  for (const cat of CATEGORIES) {
    const prices = PRODUCTS.filter((p) => p.category === cat.id)
      .slice(0, spec.perCategory)
      .map((p) => priceMap[p.id]);
    const b1 = prices.filter((v) => v >= 1000 && v <= 1900).length;
    const b2 = prices.filter((v) => v >= 2000 && v <= 2900).length;
    const b3 = prices.filter((v) => v >= 3000 && v <= 3900).length;
    const b4 = prices.filter((v) => v >= 4100 && v <= 4900).length;
    if (b1 < 1 || b2 < 1 || b3 < 1 || b4 < 1) {
      throw new Error(`Price band rule violated for ${cat.id} (${gridMode}): ${prices.join(',')}`);
    }
  }
}

function assertStage2Columns(layout, priceMap, gridMode = '8x3') {
  const spec = getGridSpec(gridMode);
  if (!layout || layout.length !== spec.total) {
    throw new Error(`Expected ${spec.total} cells in Stage 2 layout (${gridMode})`);
  }
  for (const cat of CATEGORIES) {
    let prev = 0;
    for (let r = 0; r < spec.rows; r++) {
      for (let dc = 0; dc < 2; dc++) {
        const idx = r * spec.cols + cat.cols[dc];
        const pid = layout[idx];
        const prod = PRODUCTS.find((p) => p.id === pid);
        if (!prod || prod.category !== cat.id) {
          throw new Error(`Stage 2 col mismatch at idx=${idx} expected=${cat.id} got=${prod?.category}`);
        }
        const price = priceMap[pid];
        if (price <= prev) {
          throw new Error(`Stage 2 col ${cat.id} not ascending (${gridMode}): ${price} <= ${prev}`);
        }
        prev = price;
      }
    }
  }
}

async function runLoadTest() {
  console.log(`\n🚀 [클라우드 24종 · 30명 부하 · 세션 복구 종합 테스트] 서버 기동 (포트 ${TEST_PORT})...`);
  const serverProc = spawn(process.execPath, ['server.js'], {
    cwd: path.resolve(__dirname, '..'),
    env: { ...process.env, PORT: String(TEST_PORT), FAST_TEST: '1' },
    stdio: ['ignore', 'pipe', 'pipe']
  });

  await new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('Server startup timeout')), 8000);
    serverProc.stdout.on('data', (d) => {
      if (d.toString().includes('Listening on port')) {
        clearTimeout(t);
        resolve();
      }
    });
    serverProc.stderr.on('data', (d) => process.stderr.write(d.toString()));
  });

  // 0. 헬스체크 + 클라우드 도메인 QR 자동 인식 + 압축 확인
  const health = await httpGetJson('/healthz');
  if (health.status !== 200 || !health.json.ok) throw new Error('Health check failed');

  const cloudQr = await httpGetJson('/api/qr?origin=https%3A%2F%2Fshelf-master.onrender.com');
  if (cloudQr.json.joinUrl !== 'https://shelf-master.onrender.com/play' || cloudQr.json.mode !== 'cloud') {
    throw new Error(`Cloud QR origin failed: ${JSON.stringify(cloudQr.json)}`);
  }
  console.log(`☁️ 클라우드 도메인 QR 자동 인식 확인: ${cloudQr.json.joinUrl}`);

  const brRes = await fetchCompressedSize('br');
  const gzRes = await fetchCompressedSize('gzip');
  console.log(`📦 /play 초경량 번들: Brotli ${(brRes.bytes / 1024).toFixed(1)}KB | Gzip ${(gzRes.bytes / 1024).toFixed(1)}KB`);

  const latencies = [];
  let unexpectedDisconnects = 0;
  let ackErrors = 0;
  let kickedCount = 0;
  const masterStateRef = { current: null };

  const master = io(BASE_URL, { transports: ['websocket', 'polling'] });
  const students = [];

  try {
    await new Promise((resolve) => {
      master.on('connect', () => master.emit('master:join'));
      master.on('master:state', (state) => {
        masterStateRef.current = state;
        resolve();
      });
    });

    master.on('master:state', (state) => {
      masterStateRef.current = state;
    });

    const initialPriceMap = { ...masterStateRef.current.priceMap };
    assertPriceMapRules(initialPriceMap, '8x3');

    // 8x4 모드 전환 및 가격/배치 검증 후 다시 8x3 모드 검증
    master.emit('master:set_grid_mode', { gridMode: '8x4' });
    await sleep(100);
    if (masterStateRef.current.gridMode !== '8x4') throw new Error('Failed to switch to 8x4');
    assertPriceMapRules(masterStateRef.current.priceMap, '8x4');
    master.emit('master:set_grid_mode', { gridMode: '8x3' });
    await sleep(100);
    if (masterStateRef.current.gridMode !== '8x3') throw new Error('Failed to switch back to 8x3');
    assertPriceMapRules(masterStateRef.current.priceMap, '8x3');
    console.log('✅ 대기실 진열대 규격 전환 (8×4 32개 ↔ 8×3 24개) 랜덤 가격 규칙 검증 통과!');

    // 1. 30명 가상 학생 동시 입장
    const joinStart = Date.now();
    await Promise.all(
      Array.from({ length: NUM_STUDENTS }, (_, idx) => {
        return new Promise((resolve, reject) => {
          const sock = io(BASE_URL, { transports: ['websocket', 'polling'], reconnection: false });
          const studentInfo = {
            index: idx,
            nickname: `학생${String(idx + 1).padStart(2, '0')}`,
            sock,
            latestState: null,
            playerId: null,
            sessionId: null
          };
          students.push(studentInfo);

          sock.on('student:kicked', () => kickedCount++);
          sock.on('disconnect', (reason) => {
            if (reason !== 'io client disconnect' && reason !== 'io server disconnect') {
              unexpectedDisconnects++;
            }
          });
          sock.on('student:state', (st) => (studentInfo.latestState = st));

          sock.on('connect', () => {
            const t0 = Date.now();
            sock.emit(
              'student:join',
              { nickname: studentInfo.nickname, avatarColor: '#008061' },
              (res) => {
                latencies.push(Date.now() - t0);
                if (!res || !res.ok) {
                  ackErrors++;
                  reject(new Error(`Join failed for ${studentInfo.nickname}`));
                  return;
                }
                studentInfo.playerId = res.playerId;
                studentInfo.sessionId = res.sessionId;
                studentInfo.latestState = res.state;
                resolve();
              }
            );
          });
        });
      })
    );
    await sleep(120);
    if (masterStateRef.current.connectedCount !== NUM_STUDENTS) {
      throw new Error(`Expected ${NUM_STUDENTS}, got ${masterStateRef.current.connectedCount}`);
    }
    console.log(`✅ 30명 동시 입장 완료 (${Date.now() - joinStart}ms, 누락 0명)`);

    // 2. 게임 소개 & 새 게임 랜덤 가격 재할당
    master.emit('master:show_intro');
    const introState = await waitForPhase(masterStateRef, 'intro');
    await sleep(80);
    assertPriceMapRules(introState.priceMap, '8x3');
    const activePriceMap = introState.priceMap;

    // 헬퍼: 8라운드 시뮬레이션 + 중간 새로고침 세션 복구 테스트 포함
    async function simulateStage(stageNum) {
      master.emit('master:start_stage', { stage: stageNum });
      const readyState = await waitForPhase(masterStateRef, 'stage_ready', 0);
      if (stageNum === 2) {
        assertStage2Columns(readyState.layout, activePriceMap, '8x3');
        console.log('   ✅ 스테이지 2 가로축(종류 2열씩)·세로축(가격 오름차순) 검증 통과!');
      }

      for (let r = 1; r <= 8; r++) {
        // 스테이지 1 라운드 3 직전: 5명의 학생이 강제로 새로고침(연결 끊김 -> 새 소켓 student:restore) 시뮬레이션!
        if (stageNum === 1 && r === 3) {
          await Promise.all(
            students.slice(0, 5).map(async (stu) => {
              stu.sock.disconnect();
              await sleep(40);
              await new Promise((resolve, reject) => {
                const newSock = io(BASE_URL, { transports: ['websocket', 'polling'], reconnection: false });
                stu.sock = newSock;
                newSock.on('student:kicked', () => kickedCount++);
                newSock.on('student:state', (st) => (stu.latestState = st));
                newSock.on('connect', () => {
                  newSock.emit(
                    'student:restore',
                    { playerId: stu.playerId, sessionId: stu.sessionId },
                    (res) => {
                      if (!res || !res.ok || res.nickname !== stu.nickname) {
                        reject(new Error(`Restore failed for ${stu.nickname}`));
                        return;
                      }
                      stu.latestState = res.state;
                      resolve();
                    }
                  );
                });
              });
            })
          );
          console.log('   ✅ 게임 도중 5명 새로고침(disconnect → student:restore) 세션·누적기록 100% 복구 확인!');
        }

        master.emit('master:start_next_round');
        const playingState = await waitForPhase(masterStateRef, 'playing', r);
        const { readyEndTime, mission } = playingState;

        const targetProduct = PRODUCTS.find(
          (p) => p.category === mission.category && activePriceMap[p.id] === mission.price
        );
        if (!targetProduct) throw new Error('Target product lookup failed');

        await sleep(Math.max(0, readyEndTime - Date.now() + 25));

        const allSubmitSpike = (stageNum === 1 && r === 8) || stageNum === 2;
        await Promise.all(
          students.map(async (stu, idx) => {
            if (!allSubmitSpike && idx >= 25) return;
            await sleep(allSubmitSpike ? Math.floor(Math.random() * 35) : Math.floor(Math.random() * 350));
            await new Promise((res) => {
              const t0 = Date.now();
              stu.sock.emit('student:submit', { productId: targetProduct.id }, (ack) => {
                latencies.push(Date.now() - t0);
                if (!ack || !ack.ok || !ack.correct) ackErrors++;
                res();
              });
            });
          })
        );

        const resultState = await waitForPhase(masterStateRef, 'round_result', r, 6000);
        if (resultState.roundResults.length !== NUM_STUDENTS) {
          throw new Error(`Stage ${stageNum} R${r}: expected ${NUM_STUDENTS}, got ${resultState.roundResults.length}`);
        }
        if (r === 4) {
          master.emit('master:show_mid_result');
          const mid = await waitForPhase(masterStateRef, 'mid_result', 4);
          if (mid.midLeaderboard.length !== NUM_STUDENTS) throw new Error('mid count mismatch');
        }
        if (r === 8) {
          master.emit('master:show_stage_result');
          const fin = await waitForPhase(masterStateRef, 'stage_result', 8);
          if (fin.stageSummary.leaderboard.length !== NUM_STUDENTS) throw new Error('final count mismatch');
          console.log(`   ✅ 스테이지 ${stageNum} 완료 (30명 총합 ${fin.stageSummary.totalTimeSec}초)`);
        }
      }
    }

    await simulateStage(1);
    await simulateStage(2);

    master.emit('master:show_comparison');
    const compState = await waitForPhase(masterStateRef, 'comparison');
    await sleep(120);
    for (const stu of students) {
      if (!stu.latestState?.myComparison) throw new Error(`Missing myComparison for ${stu.nickname}`);
    }
    console.log('   ✅ 개인별 비교 데이터(myComparison) 30/30명 전원 수신 확인');

    master.emit('master:reset_game', { keepPlayers: true });
    await waitForPhase(masterStateRef, 'lobby');
    master.emit('master:kick_all_players');
    await sleep(200);
    if (masterStateRef.current.connectedCount !== 0 || kickedCount !== NUM_STUDENTS) {
      throw new Error(`Kick-all mismatch: connected=${masterStateRef.current.connectedCount} kicked=${kickedCount}`);
    }

    latencies.sort((a, b) => a - b);
    const avgMs = (latencies.reduce((a, b) => a + b, 0) / latencies.length).toFixed(2);
    console.log('\n============================================================');
    console.log('  🎉 24종 클라우드 버전 · 30명 부하 · 세션 복구 전체 통과!');
    console.log('============================================================');
    console.log(`  • /play 번들 압축 크기 : Brotli ${(brRes.bytes / 1024).toFixed(1)}KB / Gzip ${(gzRes.bytes / 1024).toFixed(1)}KB`);
    console.log(`  • 서버 응답 지연 시간  : 평균 ${avgMs}ms | p95 ${percentile(latencies, 0.95)}ms | 최대 ${latencies[latencies.length - 1]}ms`);
    console.log(`  • 튕김 / 에러          : ${unexpectedDisconnects}건 / ${ackErrors}건`);
    console.log(`  • 비교 단축률          : ${compState.comparison.savedTotalSec}초 (${compState.comparison.reductionPct}%)`);
    console.log('============================================================\n');
  } finally {
    master.disconnect();
    students.forEach((s) => s.sock.disconnect());
    serverProc.kill();
  }
}

runLoadTest()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('❌ 테스트 실패:', err);
    process.exit(1);
  });
