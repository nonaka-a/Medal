// ネオン・サイバー／ファンタジー 3Dメダルプッシャー コア制御
let scene, camera, renderer;
let coinManager, audioManager, effects;
let cabinet;
let medals = [];
let pusher;

const pusherSpeed = 0.0075;
const pusherRange = 1.0;
const pusherCenterZ = -1.5;
let pusherCurrentZ = -1.5;
let pusherDirection = 1;

let medalScore = 500;
const scoreEl = document.getElementById('medal-count');
const effectContainer = document.getElementById('effect-container');
const shieldTimerEl = document.getElementById('shield-timer');
const shieldBarEl = document.getElementById('shield-bar');

// テーブルと物理領域サイズ
const tableWidthBack = 4.0;
const tableWidthFront = 5.2;
const tableLength = 6.5;
const pusherWidth = 3.96;
const pusherLength = 3.5;
const pusherHeight = 0.95;

// 固定壁・穴の境界情報
const backWallZ = -1.8;
const splitZ = -1.2;
const holeStartZ = 0.5;

let lastTargetXRatio = 0;

// 特殊効果・フィーバー状態管理
let sideGuardActive = false;
let sideGuardEndTime = 0;
const sideGuardDurationMs = 20000;
let feverEndTime = 0;
let leftGuardMesh, rightGuardMesh;

// 連射・AUTO状態管理
let isAutoMode = false;
let isHoldingShoot = false;
let lastAutoShootTime = 0;

// カメラワーク制御（筐体全体が画面内に綺麗に収まるデフォルト角度）
const camTarget = new THREE.Vector3(0, 0.35, 0.25);
const baseCamDistance = 15.2;
const defaultCamYaw = 0;
const defaultCamPitch = 0.60;
let camYaw = defaultCamYaw;
let camPitch = defaultCamPitch;

const raycaster = new THREE.Raycaster();
const _pointerNDC = new THREE.Vector2();
let dragPointerId = null;
let dragStartX = 0;
let dragStartY = 0;
let dragStartYaw = 0;
let dragStartPitch = 0;
let hasDraggedCamera = false;

// 空間グリッド（GCゼロの固定配列で近隣メダル判定を高速化）
const GRID_CELL_SIZE = 1.2;
const GRID_COLS = 8;
const GRID_ROWS = 8;
const GRID_MIN_X = -4.8;
const GRID_MIN_Z = -3.6;
const spatialGrid = Array.from({ length: GRID_COLS * GRID_ROWS }, () => []);

// スクリーン座標変換用の再利用ベクトル
const _projVec = new THREE.Vector3();

function init() {
    const container = document.getElementById('canvas-container');

    scene = new THREE.Scene();
    scene.background = null;
    scene.fog = new THREE.FogExp2(0x05081d, 0.012);

    camera = new THREE.PerspectiveCamera(40, window.innerWidth / window.innerHeight, 0.1, 100);

    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    renderer.setClearColor(0x000000, 0);
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.35;
    container.appendChild(renderer.domElement);

    audioManager = new AudioManager();
    effects = new ArcadeEffects(scene, camera);
    updateCameraTransform();

    coinManager = new CoinManager();
    coinManager.attachToScene(scene);

    setupLighting();

    cabinet = createRichCabinet(scene, effects.getPanelTexture());
    leftGuardMesh = cabinet.userData.leftSideGuard;
    rightGuardMesh = cabinet.userData.rightSideGuard;

    createPusher();
    spawnInitialCoins(100);
    bindEvents();

    animate();
}

function getEffectiveCamDistance() {
    const aspect = window.innerWidth / Math.max(1, window.innerHeight);
    return aspect < 0.85 ? baseCamDistance * 1.28 : baseCamDistance;
}

function updateCameraTransform() {
    const dist = getEffectiveCamDistance();
    const x = camTarget.x + dist * Math.cos(camPitch) * Math.sin(camYaw);
    const y = camTarget.y + dist * Math.sin(camPitch);
    const z = camTarget.z + dist * Math.cos(camPitch) * Math.cos(camYaw);

    camera.position.set(x, y, z);
    camera.lookAt(camTarget);
    if (effects) {
        effects.setBaseCameraPos(x, y, z);
    }
}

function isPointerOnCabinet(clientX, clientY) {
    _pointerNDC.set(
        (clientX / window.innerWidth) * 2 - 1,
        -(clientY / window.innerHeight) * 2 + 1
    );
    raycaster.setFromCamera(_pointerNDC, camera);
    const targets = [];
    if (cabinet) targets.push(cabinet);
    if (pusher) targets.push(pusher);
    return raycaster.intersectObjects(targets, true).length > 0;
}

function bindEvents() {
    window.addEventListener('resize', onWindowResize);

    window.addEventListener('pointerdown', (e) => {
        audioManager.unlock();
        if (
            e.target.tagName === 'BUTTON' ||
            e.target.closest('.controls-area') ||
            e.target.closest('.header') ||
            e.target.closest('.slot-list-window')
        ) {
            return;
        }

        if (isPointerOnCabinet(e.clientX, e.clientY)) {
            lastTargetXRatio = Math.max(-1, Math.min(1, (e.clientX / window.innerWidth) * 2 - 1));
            shootCoin();
        } else {
            dragPointerId = e.pointerId;
            dragStartX = e.clientX;
            dragStartY = e.clientY;
            dragStartYaw = camYaw;
            dragStartPitch = camPitch;
            hasDraggedCamera = false;
        }
    });

    window.addEventListener('pointermove', (e) => {
        if (dragPointerId === e.pointerId) {
            const dx = e.clientX - dragStartX;
            const dy = e.clientY - dragStartY;
            if (!hasDraggedCamera && Math.hypot(dx, dy) > 5) {
                hasDraggedCamera = true;
            }
            if (hasDraggedCamera) {
                camYaw = Math.max(-0.68, Math.min(0.68, dragStartYaw - dx * 0.0045));
                camPitch = Math.max(0.34, Math.min(1.15, dragStartPitch + dy * 0.0038));
                updateCameraTransform();
            }
            return;
        }

        if (e.target.tagName !== 'BUTTON') {
            lastTargetXRatio = Math.max(-1, Math.min(1, (e.clientX / window.innerWidth) * 2 - 1));
        }
    });

    const handlePointerFinish = (e) => {
        if (dragPointerId !== e.pointerId) return;
        if (!hasDraggedCamera) {
            lastTargetXRatio = Math.max(-1, Math.min(1, (e.clientX / window.innerWidth) * 2 - 1));
            shootCoin();
        }
        dragPointerId = null;
        hasDraggedCamera = false;
    };

    window.addEventListener('pointerup', handlePointerFinish);
    window.addEventListener('pointercancel', handlePointerFinish);

    window.addEventListener('dblclick', (e) => {
        if (
            e.target.tagName === 'BUTTON' ||
            e.target.closest('.controls-area') ||
            e.target.closest('.header') ||
            e.target.closest('.slot-list-window')
        ) {
            return;
        }
        if (!isPointerOnCabinet(e.clientX, e.clientY)) {
            camYaw = defaultCamYaw;
            camPitch = defaultCamPitch;
            updateCameraTransform();
        }
    });

    const shootBtn = document.getElementById('shoot-button');
    if (shootBtn) {
        shootBtn.addEventListener('pointerdown', (e) => {
            e.stopPropagation();
            audioManager.unlock();
            isHoldingShoot = true;
            shootCoin();
            lastAutoShootTime = performance.now();
        });
        window.addEventListener('pointerup', () => {
            isHoldingShoot = false;
        });
        shootBtn.addEventListener('pointerleave', () => {
            isHoldingShoot = false;
        });
    }

    const autoBtn = document.getElementById('auto-button');
    if (autoBtn) {
        autoBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            audioManager.unlock();
            isAutoMode = !isAutoMode;
            autoBtn.classList.toggle('active', isAutoMode);
            autoBtn.textContent = isAutoMode ? 'オート オン' : 'オート オフ';
        });
    }

    const muteBtn = document.getElementById('mute-button');
    if (muteBtn) {
        muteBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            const muted = audioManager.toggleMute();
            muteBtn.classList.toggle('muted', muted);
            muteBtn.textContent = muted ? '🔇 ミュート' : '🔊 サウンド';
        });
    }

    const slotListWin = document.getElementById('slot-list-window');
    const slotListToggle = document.getElementById('slot-list-toggle');
    if (slotListWin && slotListToggle) {
        slotListToggle.addEventListener('click', (e) => {
            e.stopPropagation();
            const collapsed = slotListWin.classList.toggle('collapsed');
            slotListToggle.textContent = collapsed ? 'ひらく' : 'とじる';
        });
    }
}

function setupLighting() {
    const ambientLight = new THREE.AmbientLight(0xd8e8ff, 1.85);
    scene.add(ambientLight);

    const dirLight = new THREE.DirectionalLight(0xfff5e8, 3.8);
    dirLight.position.set(3, 16, 5);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.width = 1024;
    dirLight.shadow.mapSize.height = 1024;
    dirLight.shadow.camera.near = 0.5;
    dirLight.shadow.camera.far = 30;
    dirLight.shadow.camera.left = -5;
    dirLight.shadow.camera.right = 5;
    dirLight.shadow.camera.top = 5;
    dirLight.shadow.camera.bottom = -5;
    dirLight.shadow.bias = -0.0002;
    scene.add(dirLight);

    const cyanLight = new THREE.PointLight(0x00f0ff, 3.0, 12);
    cyanLight.position.set(-3.2, 2.6, -1.5);
    scene.add(cyanLight);

    const magentaLight = new THREE.PointLight(0xff2aa5, 3.0, 12);
    magentaLight.position.set(3.2, 2.6, -1.5);
    scene.add(magentaLight);

    const centerGoldLight = new THREE.PointLight(0xffd859, 3.2, 10);
    centerGoldLight.position.set(0, 2.2, 1.8);
    scene.add(centerGoldLight);
}

function createPusher() {
    const pusherGeo = new THREE.BoxGeometry(pusherWidth, pusherHeight, pusherLength);
    const pusherMat = new THREE.MeshStandardMaterial({
        color: 0x161d3f,
        roughness: 0.25,
        metalness: 0.8
    });
    pusher = new THREE.Mesh(pusherGeo, pusherMat);
    pusher.position.set(0, pusherHeight / 2, pusherCenterZ);
    pusher.castShadow = true;
    pusher.receiveShadow = true;

    const neonGeo = new THREE.BoxGeometry(pusherWidth - 0.1, 0.09, 0.08);
    const neonMat = new THREE.MeshBasicMaterial({ color: 0x00f0ff });
    const neon = new THREE.Mesh(neonGeo, neonMat);
    neon.position.set(0, 0.34, pusherLength / 2 + 0.04);
    pusher.add(neon);

    const goldBarGeo = new THREE.BoxGeometry(pusherWidth - 0.08, 0.06, 0.06);
    const goldBarMat = new THREE.MeshBasicMaterial({ color: 0xffd859 });
    const goldBar = new THREE.Mesh(goldBarGeo, goldBarMat);
    goldBar.position.set(0, -0.4, pusherLength / 2 + 0.03);
    pusher.add(goldBar);

    scene.add(pusher);
}

function createMedalData(x, y, z, rx, ry, rz, onPusher, type = 'gold', isGiant = false) {
    const scale = isGiant ? 3.0 : 1.0;
    return {
        type,
        isGiant,
        x, y, z,
        rx, ry, rz,
        vx: 0, vy: 0, vz: 0,
        vrx: 0, vry: 0, vrz: 0,
        targetRotX: 0,
        targetRotZ: 0,
        radius: coinManager.baseRadius * scale,
        height: coinManager.baseThickness * scale,
        isDead: false,
        onPusher,
        isFalling: false,
        isWinFalling: false
    };
}

function spawnInitialCoins(count) {
    for (let i = 0; i < count; i++) {
        const onPusher = Math.random() > 0.45;
        let x, y, z;
        let rx = 0;
        let rz = 0;

        if (onPusher) {
            x = (Math.random() - 0.5) * (pusherWidth - 0.6);
            const zRange = (pusherCurrentZ + pusherLength / 2) - backWallZ;
            z = backWallZ + Math.random() * zRange;
            y = pusherHeight + coinManager.baseThickness / 2 + Math.random() * 0.3;
        } else {
            z = 0.2 + Math.random() * 2.5;
            let currentHalfWidth = tableWidthBack / 2;
            if (z >= splitZ) {
                const zProgress = (z - splitZ) / (3.25 - splitZ);
                const clampedProgress = Math.max(0, Math.min(1, zProgress));
                currentHalfWidth = (tableWidthBack + clampedProgress * (tableWidthFront - tableWidthBack)) / 2;
            }
            x = (Math.random() - 0.5) * (currentHalfWidth * 2 - 0.6);
            y = coinManager.baseThickness / 2 + Math.random() * 0.4;
            rx = (Math.random() - 0.5) * 0.5;
            rz = (Math.random() - 0.5) * 0.5;
        }

        medals.push(createMedalData(x, y, z, rx, 0, rz, onPusher, 'gold', false));
    }
}

function shootCoin() {
    if (medalScore <= 0) return;

    medalScore--;
    updateUI();
    audioManager.playCoin(0.34, true);

    // 特殊メダル出現抽選（赤1.0%、緑0.5%、青0.8%、紫1.2%：合計3.5%）
    let type = 'gold';
    const rand = Math.random();
    if (rand < 0.010) {
        type = 'red';
    } else if (rand < 0.015) {
        type = 'green';
    } else if (rand < 0.023) {
        type = 'blue';
    } else if (rand < 0.035) {
        type = 'purple';
    }

    const maxSpawnX = (tableWidthBack / 2) - 0.3;
    const spawnX = lastTargetXRatio * maxSpawnX;
    const spawnY = 2.88;
    const spawnZ = backWallZ + 0.3;

    const medal = createMedalData(
        spawnX, spawnY, spawnZ,
        Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI,
        false, type, false
    );
    medal.vx = (Math.random() - 0.5) * 0.01;
    medal.vy = -0.04;
    medal.vz = 0.03;
    medal.vrx = (Math.random() - 0.5) * 0.4;
    medal.vry = (Math.random() - 0.5) * 0.4;
    medal.vrz = (Math.random() - 0.5) * 0.4;

    medals.push(medal);
}

function dropCoinShower(count, intervalMs = 80, includeSpecial = false) {
    const specialPool = ['red', 'green', 'blue', 'purple'];
    for (let i = 0; i < count; i++) {
        setTimeout(() => {
            const spawnX = (Math.random() - 0.5) * (tableWidthBack - 0.8);
            const spawnZ = backWallZ + 0.5 + Math.random() * 0.8;
            let dropType = 'gold';
            if (includeSpecial && i % 4 === 0) {
                dropType = specialPool[Math.floor(Math.random() * specialPool.length)];
            }
            const medal = createMedalData(
                spawnX, 3.0 + Math.random() * 0.35, spawnZ,
                Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI,
                false, dropType, false
            );
            medal.vx = (Math.random() - 0.5) * 0.005;
            medal.vy = -0.035;
            medal.vz = 0.02;
            medals.push(medal);
        }, i * intervalMs);
    }
}

// 赤メダル効果：20枚の通常メダルを一気に降らせる
function triggerRedEffect() {
    feverEndTime = Math.max(feverEndTime, Date.now() + 3000);
    effects.setBanner('レッドシャワー ＋20！', '#ff2a55', 4000);
    effects.triggerShake(0.14);
    dropCoinShower(20, 80, false);
}

// 緑メダル効果：100枚分の価値がある巨大メダルをフィールド上部から降らせる
function triggerGreenEffect() {
    feverEndTime = Math.max(feverEndTime, Date.now() + 3000);
    effects.setBanner('ビッグメダル とうじょう！', '#14ff8c', 4500);
    effects.triggerShake(0.2);

    const spawnX = (Math.random() - 0.5) * 1.0;
    const spawnZ = pusherCenterZ + pusherLength / 2 + 0.4;
    const medal = createMedalData(
        spawnX, 3.5, spawnZ,
        Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI,
        false, 'gold', true
    );
    medal.vx = 0;
    medal.vy = -0.04;
    medal.vz = 0.01;
    medals.push(medal);
}

// 青メダル効果：20秒間サイドアウトの穴を塞ぐサイドガードを作動させる
function triggerBlueEffect() {
    sideGuardActive = true;
    sideGuardEndTime = Date.now() + sideGuardDurationMs;
    effects.setBanner('サイドガード はつどう！', '#00d9ff', 3500);
}

// 紫メダル効果：ディスプレイで3リールスロットを回し結果に応じて豪華報酬発動
function triggerPurpleEffect() {
    feverEndTime = Math.max(feverEndTime, Date.now() + 5000);
    effects.startSlot((result) => {
        applySlotReward(result);
    }, audioManager);
}

function applySlotReward(result) {
    if (result.isMiss) {
        effects.setBanner('ハズレ… つぎに きたい！', '#8da4d0', 2400);
        return;
    }

    feverEndTime = Math.max(feverEndTime, Date.now() + 4000);

    switch (result.id) {
        case 'jackpot':
            medalScore += 100;
            updateUI();
            effects.setBanner('★ 777 ジャックポット ＋100!! ★', result.color, 5000);
            effects.triggerShake(0.32);
            effects.spawnBurst(0, 1.8, 2.2, 0xffd859, 36);
            effects.spawnBurst(-1.5, 2.2, 0.5, 0xff2aa5, 24);
            effects.spawnBurst(1.5, 2.2, 0.5, 0x00f0ff, 24);
            triggerWinEffect('777 ジャックポット ＋100！', window.innerWidth * 0.5, window.innerHeight * 0.34, '#ff3366');
            break;
        case 'giant':
            triggerGreenEffect();
            break;
        case 'shield':
            triggerBlueEffect();
            break;
        case 'drop30':
            effects.setBanner('スロット：＋30 まい！', result.color, 4000);
            effects.triggerShake(0.18);
            effects.spawnBurst(0, 2.0, -1.0, 0xffaa22, 24);
            dropCoinShower(30, 60, false);
            break;
        case 'drop15':
            effects.setBanner('スロット：＋15 まい！', result.color, 3500);
            effects.spawnBurst(0, 2.0, -1.0, 0xffe066, 18);
            dropCoinShower(15, 75, false);
            break;
        case 'fever':
            effects.setBanner('スロット：フィーバーミックス!!', result.color, 4500);
            effects.triggerShake(0.22);
            effects.spawnBurst(0, 2.0, 0.0, 0xff4da6, 26);
            dropCoinShower(12, 95, true);
            break;
        default:
            break;
    }
}

function updateUI() {
    if (scoreEl) {
        scoreEl.textContent = medalScore;
    }
}

function triggerWinEffect(text, x, y, color = '#ffd859') {
    if (!effectContainer) return;

    const floating = document.createElement('div');
    floating.className = 'floating-text';
    floating.textContent = text;
    floating.style.left = `${x}px`;
    floating.style.top = `${y}px`;
    floating.style.color = color;
    floating.style.textShadow = `0 0 10px ${color}, -1px -1px 0 #000, 1px -1px 0 #000, -1px 1px 0 #000, 1px 1px 0 #000`;
    effectContainer.appendChild(floating);

    spawnSparkleBurst(x, y, color);

    setTimeout(() => {
        floating.remove();
    }, 1000);
}

function spawnSparkleBurst(x, y, color) {
    const sparkleCount = 8;
    for (let i = 0; i < sparkleCount; i++) {
        const sparkle = document.createElement('span');
        const angle = (Math.PI * 2 * i) / sparkleCount + Math.random() * 0.35;
        const distance = 24 + Math.random() * 40;

        sparkle.className = 'sparkle';
        sparkle.style.left = `${x}px`;
        sparkle.style.top = `${y}px`;
        sparkle.style.background = color;
        sparkle.style.setProperty('--spark-x', `${Math.cos(angle) * distance}px`);
        sparkle.style.setProperty('--spark-y', `${Math.sin(angle) * distance}px`);

        effectContainer.appendChild(sparkle);

        setTimeout(() => {
            sparkle.remove();
        }, 650);
    }
}

function onWindowResize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
    updateCameraTransform();
}

function buildSpatialGrid() {
    for (let i = 0; i < spatialGrid.length; i++) {
        spatialGrid[i].length = 0;
    }
    for (let i = 0; i < medals.length; i++) {
        const m = medals[i];
        if (m.isDead || m.isFalling || m.isWinFalling) continue;
        const col = Math.max(0, Math.min(GRID_COLS - 1, Math.floor((m.x - GRID_MIN_X) / GRID_CELL_SIZE)));
        const row = Math.max(0, Math.min(GRID_ROWS - 1, Math.floor((m.z - GRID_MIN_Z) / GRID_CELL_SIZE)));
        spatialGrid[row * GRID_COLS + col].push(i);
    }
}

function updatePhysics() {
    pusherCurrentZ += pusherSpeed * pusherDirection;
    if (pusherCurrentZ > pusherCenterZ + pusherRange) {
        pusherCurrentZ = pusherCenterZ + pusherRange;
        pusherDirection = -1;
    } else if (pusherCurrentZ < pusherCenterZ) {
        pusherCurrentZ = pusherCenterZ;
        pusherDirection = 1;
    }
    pusher.position.z = pusherCurrentZ;

    const pusherFrontEdge = pusherCurrentZ + pusherLength / 2;
    const pusherBackEdge = pusherCurrentZ - pusherLength / 2;
    const pusherLeftEdge = -pusherWidth / 2;
    const pusherRightEdge = pusherWidth / 2;

    const nowMs = Date.now();
    let guardRemainingSec = 0;
    if (sideGuardActive) {
        const remainingMs = sideGuardEndTime - nowMs;
        if (remainingMs <= 0) {
            sideGuardActive = false;
        } else {
            guardRemainingSec = Math.ceil(remainingMs / 1000);
        }
        if (leftGuardMesh && leftGuardMesh.position.y < 0.2) {
            leftGuardMesh.position.y += 0.05;
            rightGuardMesh.position.y += 0.05;
        }
    } else {
        if (leftGuardMesh && leftGuardMesh.position.y > -2.0) {
            leftGuardMesh.position.y -= 0.05;
            rightGuardMesh.position.y -= 0.05;
        }
    }

    if (shieldTimerEl && shieldBarEl) {
        if (sideGuardActive) {
            shieldTimerEl.classList.add('active');
            const pct = Math.max(0, Math.min(100, ((sideGuardEndTime - nowMs) / sideGuardDurationMs) * 100));
            shieldBarEl.style.width = `${pct}%`;
            const textNode = shieldTimerEl.querySelector('.shield-sec');
            if (textNode) textNode.textContent = `${guardRemainingSec}びょう`;
        } else {
            shieldTimerEl.classList.remove('active');
        }
    }

    const subSteps = 3;

    for (let step = 0; step < subSteps; step++) {
        buildSpatialGrid();

        // 1. 支持判定・重力・プッシャー・壁境界
        for (let i = 0; i < medals.length; i++) {
            const m = medals[i];
            if (m.isDead) continue;

            let currentHalfWidth = tableWidthBack / 2;
            let clampedProgress = 0;
            if (m.z >= splitZ) {
                const zProgress = (m.z - splitZ) / (3.25 - splitZ);
                clampedProgress = Math.max(0, Math.min(1, zProgress));
                currentHalfWidth = (tableWidthBack + clampedProgress * (tableWidthFront - tableWidthBack)) / 2;
            }

            const isOverHole = !sideGuardActive && (m.x < -currentHalfWidth || m.x > currentHalfWidth) && (m.z >= holeStartZ);

            if (isOverHole && !m.isFalling && !m.isWinFalling) {
                m.isFalling = true;
                m.onPusher = false;
                m.vx += (m.x < 0 ? -0.018 : 0.018);
                m.vz += 0.012;
                m.vrx = (Math.random() - 0.5) * 0.8;
                m.vry = (Math.random() - 0.5) * 0.8;
                m.vrz = (Math.random() - 0.5) * 0.8;
            }

            const isOverPusher = (
                m.z <= pusherFrontEdge &&
                m.z >= pusherBackEdge &&
                m.x >= pusherLeftEdge &&
                m.x <= pusherRightEdge
            );

            let baseSurfaceY = 0;
            if (m.isFalling) {
                baseSurfaceY = -35.0;
            } else if (m.isWinFalling) {
                baseSurfaceY = -20.0;
            } else if (isOverPusher) {
                baseSurfaceY = pusherHeight;
            }

            let targetSurfaceY = baseSurfaceY + m.height / 2;
            let supportingCoin = null;

            if (!m.isFalling && !m.isWinFalling) {
                const mCol = Math.max(0, Math.min(GRID_COLS - 1, Math.floor((m.x - GRID_MIN_X) / GRID_CELL_SIZE)));
                const mRow = Math.max(0, Math.min(GRID_ROWS - 1, Math.floor((m.z - GRID_MIN_Z) / GRID_CELL_SIZE)));
                const span = m.isGiant ? 2 : 1;
                const rStart = Math.max(0, mRow - span);
                const rEnd = Math.min(GRID_ROWS - 1, mRow + span);
                const cStart = Math.max(0, mCol - span);
                const cEnd = Math.min(GRID_COLS - 1, mCol + span);

                for (let r = rStart; r <= rEnd; r++) {
                    for (let c = cStart; c <= cEnd; c++) {
                        const cell = spatialGrid[r * GRID_COLS + c];
                        for (let k = 0; k < cell.length; k++) {
                            const j = cell[k];
                            if (i === j) continue;
                            const other = medals[j];

                            const dx = other.x - m.x;
                            const dz = other.z - m.z;
                            const maxCheckDist = m.radius * 1.5;
                            if (dx * dx + dz * dz < maxCheckDist * maxCheckDist) {
                                if (other.y < m.y) {
                                    const candidateY = other.y + m.height;
                                    if (candidateY > targetSurfaceY) {
                                        targetSurfaceY = candidateY;
                                        supportingCoin = other;
                                    }
                                }
                            }
                        }
                    }
                }
            }

            if (m.y > targetSurfaceY + 0.001 || m.isFalling || m.isWinFalling) {
                const gravity = (m.isFalling || m.isWinFalling) ? 0.0068 / subSteps : 0.008 / subSteps;
                m.vy -= gravity;

                m.x += m.vx / subSteps;
                m.y += m.vy / subSteps;
                m.z += m.vz / subSteps;

                m.rx += m.vrx / subSteps;
                m.ry += m.vry / subSteps;
                m.rz += m.vrz / subSteps;

                if (m.isFalling || m.isWinFalling) {
                    m.vx *= 0.996;
                    m.vz *= 0.994;
                    m.rz += (m.vx < 0 ? 0.1 : -0.1) / subSteps;
                    m.rx += 0.12 / subSteps;
                } else {
                    m.vx *= 0.99;
                    m.vz *= 0.99;
                }
            } else {
                if (m.vy < -0.02) {
                    m.vy = -m.vy * 0.25;
                    m.vrx *= 0.5;
                    m.vry *= 0.5;
                    m.vrz *= 0.5;
                    m.vx += (Math.random() - 0.5) * 0.01;
                    m.vz += (Math.random() - 0.5) * 0.01;
                } else {
                    m.vy = 0;
                    m.y = targetSurfaceY;
                    m.vrx = 0;
                    m.vry = 0;
                    m.vrz = 0;
                    m.targetRotX = 0;
                    m.targetRotZ = 0;

                    if (supportingCoin) {
                        const relX = m.x - supportingCoin.x;
                        const relZ = m.z - supportingCoin.z;
                        const relDist = Math.sqrt(relX * relX + relZ * relZ);

                        if (relDist > 0.001) {
                            const tiltAngle = Math.min(Math.PI / 6, (relDist / m.radius) * 0.4);
                            m.targetRotX = (relZ / relDist) * tiltAngle;
                            m.targetRotZ = -(relX / relDist) * tiltAngle;

                            if (relDist < m.radius * 0.6) {
                                m.x += (relX / relDist) * 0.001;
                                m.z += (relZ / relDist) * 0.001;
                            }
                        } else {
                            const randAngle = Math.random() * Math.PI * 2;
                            m.x += Math.cos(randAngle) * 0.002;
                            m.z += Math.sin(randAngle) * 0.002;
                        }
                    }

                    m.rx += (m.targetRotX - m.rx) * 0.15;
                    m.rz += (m.targetRotZ - m.rz) * 0.15;
                    m.ry += m.vry / subSteps;
                    m.vry *= 0.9;
                }

                if (supportingCoin) {
                    const relativeDx = m.x - supportingCoin.x;
                    const relativeDz = m.z - supportingCoin.z;
                    const relativeDist = Math.sqrt(relativeDx * relativeDx + relativeDz * relativeDz);

                    if (relativeDist < m.radius * 2.0 - 0.01) {
                        m.vx = supportingCoin.vx;
                        m.vz = supportingCoin.vz;
                        m.onPusher = supportingCoin.onPusher;
                    }
                } else {
                    m.vx *= 0.8;
                    m.vz *= 0.8;
                    m.onPusher = isOverPusher;
                }
            }

            if (m.onPusher && m.y <= pusherHeight + m.height * 10) {
                m.z += (pusherSpeed * pusherDirection) / subSteps;
                if (m.z > pusherFrontEdge - m.radius) {
                    m.onPusher = false;
                    m.vz += 0.005;
                    m.vrx = 0.1;
                }
            } else if (!isOverPusher && !m.isFalling && !m.isWinFalling) {
                const pushLimit = pusherFrontEdge + m.radius;
                if (m.z < pushLimit && m.x > pusherLeftEdge && m.x < pusherRightEdge) {
                    if (pusherDirection === 1) {
                        m.z += ((pushLimit - m.z) * 0.6) / subSteps;
                        m.vz = pusherSpeed;
                    }
                }
            }

            if (!m.isFalling && !m.isWinFalling) {
                if (m.z < backWallZ + m.radius) {
                    m.z = backWallZ + m.radius;
                    m.vz = 0;
                }

                if (m.z < holeStartZ || sideGuardActive) {
                    const wallXLimit = currentHalfWidth - m.radius;
                    if (m.x < -wallXLimit) {
                        m.x = -wallXLimit;
                        m.vx = 0;
                    }
                    if (m.x > wallXLimit) {
                        m.x = wallXLimit;
                        m.vx = 0;
                    }
                } else {
                    const outerWallLimit = (3.2 + clampedProgress * 0.6) - m.radius;
                    if (m.x < -outerWallLimit) {
                        m.x = -outerWallLimit;
                        m.vx = 0;
                    }
                    if (m.x > outerWallLimit) {
                        m.x = outerWallLimit;
                        m.vx = 0;
                    }
                }
            }
        }

        // 2. 近隣グリッドでのメダル同士押し合い判定
        buildSpatialGrid();

        for (let i = 0; i < medals.length; i++) {
            const m1 = medals[i];
            if (m1.isDead || m1.isFalling || m1.isWinFalling) continue;

            const mCol = Math.max(0, Math.min(GRID_COLS - 1, Math.floor((m1.x - GRID_MIN_X) / GRID_CELL_SIZE)));
            const mRow = Math.max(0, Math.min(GRID_ROWS - 1, Math.floor((m1.z - GRID_MIN_Z) / GRID_CELL_SIZE)));
            const span = m1.isGiant ? 2 : 1;
            const rStart = Math.max(0, mRow - span);
            const rEnd = Math.min(GRID_ROWS - 1, mRow + span);
            const cStart = Math.max(0, mCol - span);
            const cEnd = Math.min(GRID_COLS - 1, mCol + span);

            for (let r = rStart; r <= rEnd; r++) {
                for (let c = cStart; c <= cEnd; c++) {
                    const cell = spatialGrid[r * GRID_COLS + c];
                    for (let k = 0; k < cell.length; k++) {
                        const j = cell[k];
                        if (j <= i && !medals[j].isGiant) continue;
                        if (j <= i && m1.isGiant && medals[j].isGiant) continue;
                        if (m1.isGiant && j < i) {
                            const m2Col = Math.floor((medals[j].x - GRID_MIN_X) / GRID_CELL_SIZE);
                            const m2Row = Math.floor((medals[j].z - GRID_MIN_Z) / GRID_CELL_SIZE);
                            if (Math.abs(m2Col - mCol) <= 1 && Math.abs(m2Row - mRow) <= 1) continue;
                        }

                        const m2 = medals[j];
                        const dx = m2.x - m1.x;
                        const dz = m2.z - m1.z;
                        const minDist = m1.radius + m2.radius - 0.01;
                        const distSq = dx * dx + dz * dz;

                        if (distSq < minDist * minDist) {
                            const dist = Math.sqrt(distSq);
                            const dy = Math.abs(m1.y - m2.y);
                            const overlap = minDist - dist;
                            const nx = dx / (dist || 1);
                            const nz = dz / (dist || 1);

                            if (dy < m1.height * 0.6) {
                                const force = overlap * 0.45;
                                m1.x -= nx * force;
                                m1.z -= nz * force;
                                m2.x += nx * force;
                                m2.z += nz * force;
                            } else if (dy < m1.height * 2.5) {
                                if (dist > 0.001) {
                                    const slide = (dist > m1.radius * 0.5) ? 0.005 : 0.0015;
                                    if (m1.y > m2.y) {
                                        m1.x -= nx * slide;
                                        m1.z -= nz * slide;
                                    } else {
                                        m2.x += nx * slide;
                                        m2.z += nz * slide;
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    // 3. 獲得＆消滅判定
    const tableFrontEdge = tableLength / 2;
    for (let i = 0; i < medals.length; i++) {
        const m = medals[i];
        if (m.isDead) continue;

        if (m.z > tableFrontEdge - 0.02 && !m.isFalling && !m.isWinFalling) {
            if (m.x >= -tableWidthFront / 2 && m.x <= tableWidthFront / 2) {
                const addScore = m.isGiant ? 100 : 1;
                medalScore += addScore;
                updateUI();

                const screenPos = getScreenPosition(m.x, m.y, m.z);
                let effectText = `＋${addScore}`;
                let effectColor = '#ffd859';
                let burstHex = 0xffd859;

                if (m.isGiant) {
                    effectText = '＋100 ジャックポット！';
                    effectColor = '#ffd859';
                    burstHex = 0xffd859;
                    feverEndTime = Math.max(feverEndTime, nowMs + 3500);
                    effects.setBanner('ジャックポット ＋100!!', '#ffd859', 4500);
                    effects.triggerShake(0.28);
                } else if (m.type === 'red') {
                    effectText = '＋1 レッドシャワー！';
                    effectColor = '#ff2a55';
                    burstHex = 0xff2a55;
                    triggerRedEffect();
                } else if (m.type === 'green') {
                    effectText = '＋1 ビッグメダル！';
                    effectColor = '#14ff8c';
                    burstHex = 0x14ff8c;
                    triggerGreenEffect();
                } else if (m.type === 'blue') {
                    effectText = '＋1 サイドガード！';
                    effectColor = '#00d9ff';
                    burstHex = 0x00d9ff;
                    triggerBlueEffect();
                } else if (m.type === 'purple') {
                    effectText = '＋1 スロットチャンス！';
                    effectColor = '#c44dff';
                    burstHex = 0xc44dff;
                    triggerPurpleEffect();
                }

                audioManager.playCoin(m.isGiant ? 0.65 : 0.48);
                triggerWinEffect(effectText, screenPos.x, screenPos.y, effectColor);
                effects.spawnBurst(m.x, m.y + 0.1, m.z, burstHex, m.isGiant ? 28 : 10);

                m.isWinFalling = true;
                m.onPusher = false;

                m.vy = 0.032;
                m.vz = 0.068 + Math.random() * 0.025;
                m.vx = (Math.random() - 0.5) * 0.015;
                m.vrx = 0.35 + Math.random() * 0.35;
                m.vry = (Math.random() - 0.5) * 0.4;
                m.vrz = (Math.random() - 0.5) * 0.4;
            }
        }

        if (m.y < -15.0) {
            m.isDead = true;
        }
    }

    medals = medals.filter((m) => !m.isDead);
    coinManager.syncMedals(medals);

    return guardRemainingSec;
}

function getScreenPosition(x, y, z) {
    _projVec.set(x, y, z);
    _projVec.project(camera);
    return {
        x: (_projVec.x * 0.5 + 0.5) * window.innerWidth,
        y: (-(_projVec.y * 0.5) + 0.5) * window.innerHeight
    };
}

function animate() {
    requestAnimationFrame(animate);

    const nowPerf = performance.now();
    if ((isAutoMode || isHoldingShoot) && nowPerf - lastAutoShootTime >= 250) {
        lastAutoShootTime = nowPerf;
        shootCoin();
    }

    const guardRemainingSec = updatePhysics();
    const isFever = sideGuardActive || Date.now() < feverEndTime || effects.slotActive;

    if (cabinet && cabinet.userData.updateCabinet) {
        cabinet.userData.updateCabinet(nowPerf * 0.001, lastTargetXRatio, isFever);
    }

    effects.update(medalScore, sideGuardActive, guardRemainingSec);
    camera.lookAt(camTarget);
    renderer.render(scene, camera);
}

window.onload = init;