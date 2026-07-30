// カジノロイヤル 3Dメダルゲーム コア制御（物理演算・サイドアウト落下演出・安定した自然なメダル崩れ・特殊メダル実装）
let scene, camera, renderer;
let coinManager;
let medals = [];
let pusher;

let pusherSpeed = 0.0075; 
const pusherRange = 1.0;
const pusherCenterZ = -1.5; 
let pusherCurrentZ = -1.5;
let pusherDirection = 1;

let medalScore = 500;
const scoreEl = document.getElementById('medal-count');
const effectContainer = document.getElementById('effect-container');
const medalSoundSources = [
    'sounds/coin1.mp3',
    'sounds/coin2.mp3',
    'sounds/coin3.mp3'
];
const medalSoundPool = medalSoundSources.map((src) => {
    const audio = new Audio(src);
    audio.preload = 'auto';
    audio.volume = 0.45;
    return audio;
});
let lastMedalSoundTime = 0;
const bgm = new Audio('sounds/bgm-jazz.mp3');
bgm.loop = true;
bgm.preload = 'auto';
bgm.volume = 0.22;
let bgmStarted = false;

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

// 特殊効果用の状態管理変数
let sideGuardActive = false;
let sideGuardEndTime = 0;
let leftGuardMesh, rightGuardMesh;

function init() {
    const container = document.getElementById('canvas-container');

    scene = new THREE.Scene();
    scene.background = null; 
    scene.fog = new THREE.FogExp2(0x020d04, 0.015);

    camera = new THREE.PerspectiveCamera(40, window.innerWidth / window.innerHeight, 0.1, 100);
    camera.position.set(0, 9.2, 8.0);
    camera.lookAt(0, -1.8, -0.3);

    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
    renderer.setClearColor(0x000000, 0);
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.4; 
    container.appendChild(renderer.domElement);

    coinManager = new CoinManager();
    setupLighting();
    
    const cabinet = createRichCabinet(scene);
    leftGuardMesh = cabinet.userData.leftSideGuard;
    rightGuardMesh = cabinet.userData.rightSideGuard;

    createPusher();
    
    spawnInitialCoins(100);

    window.addEventListener('resize', onWindowResize);
    
    window.addEventListener('pointerdown', (e) => {
        startBgm();
        if (e.target.tagName !== 'BUTTON' && e.target.id !== 'ui-layer') {
            lastTargetXRatio = (e.clientX / window.innerWidth) * 2 - 1;
            shootCoin();
        }
    });

    document.getElementById('shoot-button').addEventListener('click', (e) => {
        e.stopPropagation();
        startBgm();
        shootCoin();
    });

    animate();
}

function setupLighting() {
    const ambientLight = new THREE.AmbientLight(0xfffbf0, 2.0); 
    scene.add(ambientLight);

    const dirLight = new THREE.DirectionalLight(0xfff6e5, 4.5); 
    dirLight.position.set(3, 16, 5);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.width = 2048;
    dirLight.shadow.mapSize.height = 2048;
    dirLight.shadow.camera.near = 0.5;
    dirLight.shadow.camera.far = 30;
    dirLight.shadow.camera.left = -5;
    dirLight.shadow.camera.right = 5;
    dirLight.shadow.camera.top = 5;
    dirLight.shadow.camera.bottom = -5;
    dirLight.shadow.bias = -0.0001;
    scene.add(dirLight);

    const purpleLight = new THREE.PointLight(0x7c1f2e, 3.2, 12);
    purpleLight.position.set(-3.2, 2.5, -2.0);
    scene.add(purpleLight);

    const cyanLight = new THREE.PointLight(0xd6a53a, 3.2, 12);
    cyanLight.position.set(3.2, 2.5, -2.0);
    scene.add(cyanLight);

    const centerGoldLight = new THREE.PointLight(0xf0c66a, 3.6, 10);
    centerGoldLight.position.set(0, 2.0, 1.8);
    scene.add(centerGoldLight);
}

function createPusher() {
    const pusherGeo = new THREE.BoxGeometry(pusherWidth, pusherHeight, pusherLength);
    const pusherMat = new THREE.MeshStandardMaterial({
        color: 0x123822, 
        roughness: 0.2,
        metalness: 0.8,
        clearcoat: 0.8
    });
    pusher = new THREE.Mesh(pusherGeo, pusherMat);
    pusher.position.set(0, pusherHeight / 2, pusherCenterZ);
    pusher.castShadow = true;
    pusher.receiveShadow = true;
    
    const neonGeo = new THREE.BoxGeometry(pusherWidth - 0.1, 0.1, 0.1);
    const neonMat = new THREE.MeshBasicMaterial({ color: 0xd6a53a });
    const neon = new THREE.Mesh(neonGeo, neonMat);
    neon.position.set(0, 0.3, pusherLength / 2 + 0.05);
    pusher.add(neon);

    scene.add(pusher);
}

function playMedalSound(volume = 0.45, force = false) {
    const now = Date.now();
    if (!force && now - lastMedalSoundTime < 45) return;
    lastMedalSoundTime = now;

    const source = medalSoundPool[Math.floor(Math.random() * medalSoundPool.length)];
    const sound = source.cloneNode();
    sound.volume = volume;
    sound.playbackRate = 0.96 + Math.random() * 0.08;
    sound.play().catch(() => {});
}

function startBgm() {
    if (bgmStarted) return;
    bgmStarted = true;
    bgm.play().catch(() => {
        bgmStarted = false;
    });
}

function createMedalData(coin, onPusher, type = 'gold', isGiant = false) {
    const scale = isGiant ? 3.0 : 1.0;
    return {
        mesh: coin,
        type: type,
        isGiant: isGiant,
        vx: 0, vy: 0, vz: 0,
        vrx: 0, vry: 0, vrz: 0, 
        targetRotX: 0, targetRotZ: 0, 
        radius: coinManager.baseRadius * scale,
        height: coinManager.baseThickness * scale,
        isDead: false,
        onPusher: onPusher,
        isFalling: false,      
        isWinFalling: false    
    };
}

function spawnInitialCoins(count) {
    for (let i = 0; i < count; i++) {
        const onPusher = Math.random() > 0.45;
        const coin = coinManager.createInstance('gold');

        if (onPusher) {
            coin.position.x = (Math.random() - 0.5) * (pusherWidth - 0.6);
            const zRange = (pusherCurrentZ + pusherLength / 2) - backWallZ;
            coin.position.z = backWallZ + Math.random() * zRange; 
            coin.position.y = pusherHeight + coinManager.baseThickness / 2 + Math.random() * 0.3; 
        } else {
            coin.position.z = 0.2 + Math.random() * 2.5;
            
            let currentHalfWidth = tableWidthBack / 2;
            if (coin.position.z >= splitZ) {
                const zProgress = (coin.position.z - splitZ) / (3.25 - splitZ);
                const clampedProgress = Math.max(0, Math.min(1, zProgress));
                currentHalfWidth = (tableWidthBack + clampedProgress * (tableWidthFront - tableWidthBack)) / 2;
            }
            coin.position.x = (Math.random() - 0.5) * (currentHalfWidth * 2 - 0.6);
            coin.position.y = coinManager.baseThickness / 2 + Math.random() * 0.4; 
            
            coin.rotation.x = (Math.random() - 0.5) * 0.5;
            coin.rotation.z = (Math.random() - 0.5) * 0.5;
        }

        scene.add(coin);
        medals.push(createMedalData(coin, onPusher, 'gold'));
    }
}

function shootCoin() {
    if (medalScore <= 0) return;

    medalScore--;
    updateUI();
    playMedalSound(0.34, true);

    // 確率によって特殊メダルの出現を抽選（出現率を半分に調整：赤2.5%、緑1.5%、青2.0%）
    let type = 'gold';
    const rand = Math.random();
    if (rand < 0.025) {
        type = 'red';   // 2.5%の確率で赤メダル
    } else if (rand < 0.040) {
        type = 'green'; // 1.5%の確率で緑メダル
    } else if (rand < 0.060) {
        type = 'blue';  // 2.0%の確率で青メダル
    }

    const coin = coinManager.createInstance(type);
    
    const maxSpawnX = (tableWidthBack / 2) - 0.3; 
    const spawnX = lastTargetXRatio * maxSpawnX;
    const spawnY = 3.6;
    const spawnZ = backWallZ + 0.3;
    
    coin.position.set(spawnX, spawnY, spawnZ);
    coin.rotation.x = Math.random() * Math.PI;
    coin.rotation.z = Math.random() * Math.PI;

    scene.add(coin);

    const medal = createMedalData(coin, false, type);
    medal.vx = (Math.random() - 0.5) * 0.01;
    medal.vy = -0.05; 
    medal.vz = 0.03;
    medal.vrx = (Math.random() - 0.5) * 0.4;
    medal.vry = (Math.random() - 0.5) * 0.4;
    medal.vrz = (Math.random() - 0.5) * 0.4;

    medals.push(medal);
}

// 赤メダル効果：20枚の通常メダルを一気に降らせる
function triggerRedEffect() {
    for (let i = 0; i < 20; i++) {
        setTimeout(() => {
            const coin = coinManager.createInstance('gold');
            const spawnX = (Math.random() - 0.5) * (tableWidthBack - 0.8);
            const spawnZ = backWallZ + 0.5 + Math.random() * 0.8;
            coin.position.set(spawnX, 3.8 + Math.random() * 0.4, spawnZ);
            coin.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI);
            
            scene.add(coin);
            
            const medal = createMedalData(coin, false, 'gold');
            medal.vx = (Math.random() - 0.5) * 0.005;
            medal.vy = -0.04;
            medal.vz = 0.02;
            medals.push(medal);
        }, i * 80); // わずかにタイミングをズラして自然にする
    }
}

// 緑メダル効果：100枚分の価値がある巨大メダルをフィールド上部から降らせる
function triggerGreenEffect() {
    const coin = coinManager.createInstance('gold', true); // ゴールドの3倍サイズ巨大メダル
    const spawnX = (Math.random() - 0.5) * 1.0;
    const spawnZ = pusherCenterZ + pusherLength / 2 + 0.4; // プッシャーの直前付近
    coin.position.set(spawnX, 4.2, spawnZ);
    coin.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI);
    
    scene.add(coin);
    
    const medal = createMedalData(coin, false, 'gold', true);
    medal.vx = 0;
    medal.vy = -0.04;
    medal.vz = 0.01;
    medals.push(medal);
}

// 青メダル効果：1分間サイドアウトの穴を塞ぐサイドガードを作動させる
function triggerBlueEffect() {
    sideGuardActive = true;
    sideGuardEndTime = Date.now() + 20000; // 20秒後
}

function updateUI() {
    scoreEl.textContent = medalScore;
}

function triggerWinEffect(text, x, y, color = '#ffd700') {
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
    const sparkleCount = 10;
    for (let i = 0; i < sparkleCount; i++) {
        const sparkle = document.createElement('span');
        const angle = (Math.PI * 2 * i) / sparkleCount + Math.random() * 0.35;
        const distance = 24 + Math.random() * 42;

        sparkle.className = 'sparkle';
        sparkle.style.left = `${x}px`;
        sparkle.style.top = `${y}px`;
        sparkle.style.background = color;
        sparkle.style.setProperty('--spark-x', `${Math.cos(angle) * distance}px`);
        sparkle.style.setProperty('--spark-y', `${Math.sin(angle) * distance}px`);

        effectContainer.appendChild(sparkle);

        setTimeout(() => {
            sparkle.remove();
        }, 700);
    }
}

function onWindowResize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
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

    // 青メダル効果の有効期限監視とビジュアル演出制御
    if (sideGuardActive) {
        if (Date.now() > sideGuardEndTime) {
            sideGuardActive = false;
        }
        // ガードをせり上げる
        if (leftGuardMesh && leftGuardMesh.position.y < 0.2) {
            leftGuardMesh.position.y += 0.05;
            rightGuardMesh.position.y += 0.05;
        }
    } else {
        // ガードを元の位置へ引き下げる
        if (leftGuardMesh && leftGuardMesh.position.y > -2.0) {
            leftGuardMesh.position.y -= 0.05;
            rightGuardMesh.position.y -= 0.05;
        }
    }

    const subSteps = 3; 
    
    for (let step = 0; step < subSteps; step++) {
        for (let i = 0; i < medals.length; i++) {
            const m = medals[i];
            if (m.isDead) continue;

            let currentHalfWidth = tableWidthBack / 2;
            let clampedProgress = 0;
            if (m.mesh.position.z >= splitZ) {
                const zProgress = (m.mesh.position.z - splitZ) / (3.25 - splitZ);
                clampedProgress = Math.max(0, Math.min(1, zProgress));
                currentHalfWidth = (tableWidthBack + clampedProgress * (tableWidthFront - tableWidthBack)) / 2;
            }

            // サイドガード作動中は穴への落下判定を無効にする
            const isOverHole = !sideGuardActive && (m.mesh.position.x < -currentHalfWidth || m.mesh.position.x > currentHalfWidth) && (m.mesh.position.z >= holeStartZ);

            if (isOverHole && !m.isFalling && !m.isWinFalling) {
                m.isFalling = true;
                m.onPusher = false;
                m.vx += (m.mesh.position.x < 0 ? -0.015 : 0.015);
                m.vz += 0.01;
                m.vrx = (Math.random() - 0.5) * 0.8;
                m.vry = (Math.random() - 0.5) * 0.8;
                m.vrz = (Math.random() - 0.5) * 0.8;
            }

            const isOverPusher = (
                m.mesh.position.z <= pusherFrontEdge &&
                m.mesh.position.z >= pusherBackEdge && 
                m.mesh.position.x >= pusherLeftEdge && 
                m.mesh.position.x <= pusherRightEdge
            );

            let baseSurfaceY = 0;
            if (m.isFalling) {
                baseSurfaceY = -35.0; 
            } else if (m.isWinFalling) {
                baseSurfaceY = -12.0; 
            } else if (isOverPusher) {
                baseSurfaceY = pusherHeight;
            }

            let targetSurfaceY = baseSurfaceY + m.height / 2;
            let supportingCoin = null;

            if (!m.isFalling && !m.isWinFalling) {
                for (let j = 0; j < medals.length; j++) {
                    const other = medals[j];
                    if (i === j || other.isDead || other.isFalling || other.isWinFalling) continue;
                    
                    const dx = other.mesh.position.x - m.mesh.position.x;
                    const dz = other.mesh.position.z - m.mesh.position.z;
                    const dist2D = Math.sqrt(dx*dx + dz*dz);

                    if (dist2D < m.radius * 1.5) {
                        if (other.mesh.position.y < m.mesh.position.y) {
                            const candidateY = other.mesh.position.y + m.height;
                            if (candidateY > targetSurfaceY) {
                                targetSurfaceY = candidateY;
                                supportingCoin = other;
                            }
                        }
                    }
                }
            }

            if (m.mesh.position.y > targetSurfaceY + 0.001 || m.isFalling || m.isWinFalling) {
                const gravity = (m.isFalling || m.isWinFalling) ? 0.012 / subSteps : 0.008 / subSteps;
                m.vy -= gravity;
                
                m.mesh.position.x += m.vx / subSteps;
                m.mesh.position.y += m.vy / subSteps;
                m.mesh.position.z += m.vz / subSteps;

                m.mesh.rotation.x += m.vrx / subSteps;
                m.mesh.rotation.y += m.vry / subSteps;
                m.mesh.rotation.z += m.vrz / subSteps;
                
                if (m.isFalling || m.isWinFalling) {
                    m.vx *= 0.995;
                    m.vz *= 0.995;
                    m.mesh.rotation.z += (m.vx < 0 ? 0.12 : -0.12) / subSteps;
                    m.mesh.rotation.x += 0.10 / subSteps; 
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
                    m.mesh.position.y = targetSurfaceY;
                    m.vrx = 0; m.vry = 0; m.vrz = 0;
                    m.targetRotX = 0; m.targetRotZ = 0;
                    
                    if (supportingCoin) {
                        const relX = m.mesh.position.x - supportingCoin.mesh.position.x;
                        const relZ = m.mesh.position.z - supportingCoin.mesh.position.z;
                        const relDist = Math.sqrt(relX*relX + relZ*relZ);
                        
                        if (relDist > 0.001) {
                            const tiltAngle = Math.min(Math.PI / 6, (relDist / m.radius) * 0.4);
                            m.targetRotX = (relZ / relDist) * tiltAngle;
                            m.targetRotZ = -(relX / relDist) * tiltAngle;
                            
                            if (relDist < m.radius * 0.6) {
                                m.mesh.position.x += (relX / relDist) * 0.001;
                                m.mesh.position.z += (relZ / relDist) * 0.001;
                            }
                        } else {
                            const randAngle = Math.random() * Math.PI * 2;
                            m.mesh.position.x += Math.cos(randAngle) * 0.002;
                            m.mesh.position.z += Math.sin(randAngle) * 0.002;
                        }
                    }

                    m.mesh.rotation.x += (m.targetRotX - m.mesh.rotation.x) * 0.15;
                    m.mesh.rotation.z += (m.targetRotZ - m.mesh.rotation.z) * 0.15;
                    m.mesh.rotation.y += m.vry / subSteps; 
                    m.vry *= 0.9;
                }

                if (supportingCoin) {
                    const relativeDx = m.mesh.position.x - supportingCoin.mesh.position.x;
                    const relativeDz = m.mesh.position.z - supportingCoin.mesh.position.z;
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

            if (m.onPusher && m.mesh.position.y <= pusherHeight + m.height * 10) {
                m.mesh.position.z += (pusherSpeed * pusherDirection) / subSteps;
                if (m.mesh.position.z > pusherFrontEdge - m.radius) {
                    m.onPusher = false;
                    m.vz += 0.005; 
                    m.vrx = 0.1; 
                }
            } else if (!isOverPusher && !m.isFalling && !m.isWinFalling) {
                const pushLimit = pusherFrontEdge + m.radius;
                if (m.mesh.position.z < pushLimit && m.mesh.position.x > pusherLeftEdge && m.mesh.position.x < pusherRightEdge) {
                    if (pusherDirection === 1) {
                        m.mesh.position.z += ((pushLimit - m.mesh.position.z) * 0.6) / subSteps;
                        m.vz = pusherSpeed;
                    }
                }
            }

            if (!m.isFalling && !m.isWinFalling) {
                if (m.mesh.position.z < backWallZ + m.radius) {
                    m.mesh.position.z = backWallZ + m.radius;
                    m.vz = 0;
                }

                // ガード中は奥も手前も外側へ出ないようにブロックする
                if (m.mesh.position.z < holeStartZ || sideGuardActive) {
                    const wallXLimit = currentHalfWidth - m.radius;
                    if (m.mesh.position.x < -wallXLimit) {
                        m.mesh.position.x = -wallXLimit;
                        m.vx = 0;
                    }
                    if (m.mesh.position.x > wallXLimit) {
                        m.mesh.position.x = wallXLimit;
                        m.vx = 0;
                    }
                } else {
                    const outerWallLimit = (3.2 + clampedProgress * 0.6) - m.radius;
                    if (m.mesh.position.x < -outerWallLimit) {
                        m.mesh.position.x = -outerWallLimit;
                        m.vx = 0;
                    }
                    if (m.mesh.position.x > outerWallLimit) {
                        m.mesh.position.x = outerWallLimit;
                        m.vx = 0;
                    }
                }
            }
        }

        for (let i = 0; i < medals.length; i++) {
            const m1 = medals[i];
            if (m1.isDead || m1.isFalling || m1.isWinFalling) continue;

            for (let j = i + 1; j < medals.length; j++) {
                const m2 = medals[j];
                if (m2.isDead || m2.isFalling || m2.isWinFalling) continue;

                const dx = m2.mesh.position.x - m1.mesh.position.x;
                const dz = m2.mesh.position.z - m1.mesh.position.z;
                const dist = Math.sqrt(dx * dx + dz * dz);
                const minDist = m1.radius + m2.radius - 0.01;

                if (dist < minDist) {
                    const dy = Math.abs(m1.mesh.position.y - m2.mesh.position.y);
                    const overlap = minDist - dist;
                    const nx = dx / (dist || 1);
                    const nz = dz / (dist || 1);

                    if (dy < m1.height * 0.6) {
                        const force = overlap * 0.45; 
                        m1.mesh.position.x -= nx * force;
                        m1.mesh.position.z -= nz * force;
                        m2.mesh.position.x += nx * force;
                        m2.mesh.position.z += nz * force;
                    } else if (dy < m1.height * 2.5) {
                        if (dist > 0.001) {
                            let slide = 0;
                            if (dist > m1.radius * 0.5) {
                                slide = 0.005; 
                            } else {
                                slide = 0.0015; 
                            }
                            
                            if (m1.mesh.position.y > m2.mesh.position.y) {
                                m1.mesh.position.x -= nx * slide;
                                m1.mesh.position.z -= nz * slide;
                            } else {
                                m2.mesh.position.x += nx * slide;
                                m2.mesh.position.z += nz * slide;
                            }
                        }
                    }
                }
            }
        }
    } 

    const tableFrontEdge = tableLength / 2;
    for (let i = 0; i < medals.length; i++) {
        const m = medals[i];
        if (m.isDead) continue;

        if (m.mesh.position.z > tableFrontEdge - 0.1 && !m.isFalling && !m.isWinFalling) {
            if (m.mesh.position.x >= -tableWidthFront / 2 && m.mesh.position.x <= tableWidthFront / 2) {
                
                let addScore = m.isGiant ? 100 : 1;
                medalScore += addScore;
                updateUI();
                
                const screenPos = getScreenPosition(m.mesh.position);
                let effectText = `+${addScore}`;
                let effectColor = '#ffd700';

                if (m.isGiant) {
                    effectText = `+100 JACKPOT!`;
                } else if (m.type === 'red') {
                    effectText = `+1 RED CHANCE!`;
                    effectColor = '#c33a3f';
                    triggerRedEffect();
                } else if (m.type === 'green') {
                    effectText = `+1 GIANT DROP!`;
                    effectColor = '#2f8f62';
                    triggerGreenEffect();
                } else if (m.type === 'blue') {
                    effectText = `+1 SIDE GUARD!`;
                    effectColor = '#3f6f91';
                    triggerBlueEffect();
                }

                playMedalSound(m.isGiant ? 0.65 : 0.48);
                triggerWinEffect(effectText, screenPos.x, screenPos.y, effectColor);
                
                m.isWinFalling = true;
                m.onPusher = false;
                
                m.vy = -0.05;
                m.vz = 0.02 + Math.random() * 0.01;
                m.vx = (Math.random() - 0.5) * 0.01;
                m.vrx = Math.PI * (1 + Math.random());
                m.vry = (Math.random() - 0.5) * 0.5;
                m.vrz = (Math.random() - 0.5) * 0.5;
            }
        }
        
        if (m.mesh.position.y < -10.0) {
            m.isDead = true;
            scene.remove(m.mesh);
        }
    }

    medals = medals.filter(m => !m.isDead);
}

function getScreenPosition(position) {
    const vector = position.clone();
    vector.project(camera);
    const x = (vector.x * 0.5 + 0.5) * window.innerWidth;
    const y = (-(vector.y * 0.5) + 0.5) * window.innerHeight;
    return { x, y };
}

function animate() {
    requestAnimationFrame(animate);
    updatePhysics();
    renderer.render(scene, camera);
}

window.onload = init;
