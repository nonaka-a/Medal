class ArcadeEffects {
    constructor(scene, camera) {
        this.scene = scene;
        this.camera = camera;
        this.baseCamPos = new THREE.Vector3(0, 8.93, 12.79);
        this.shakeIntensity = 0;

        // 1. 動的バックパネル用 CanvasTexture（640x320で鮮明かつ軽量維持）
        this.canvas = document.createElement('canvas');
        this.canvas.width = 640;
        this.canvas.height = 320;
        this.ctx = this.canvas.getContext('2d');
        this.panelTexture = new THREE.CanvasTexture(this.canvas);
        this.panelTexture.minFilter = THREE.LinearFilter;
        this.panelTexture.magFilter = THREE.LinearFilter;

        this.lastPanelDraw = 0;
        this.bannerText = 'ネオン アルカナ プッシャー';
        this.bannerColor = '#00f0ff';
        this.bannerExpire = 0;
        this.phase = 0;

        // 2. スロット図柄＆役定義
        this.slotSymbols = [
            { id: 'seven',   label: '777 ジャックポット!!', rewardId: 'jackpot', color: '#ff3366', weight: 12 },
            { id: 'crown',   label: 'ビッグメダル!!',       rewardId: 'giant',   color: '#ffd859', weight: 14 },
            { id: 'diamond', label: 'サイドガード 20びょう!', rewardId: 'shield', color: '#00e5ff', weight: 18 },
            { id: 'bell',    label: '＋30 コインシャワー!', rewardId: 'drop30',  color: '#ffaa22', weight: 18 },
            { id: 'coin',    label: '＋15 コインシャワー!', rewardId: 'drop15',  color: '#ffe066', weight: 20 },
            { id: 'cherry',  label: 'フィーバーミックス!!', rewardId: 'fever',   color: '#ff4da6', weight: 18 }
        ];

        // 起動時に1回だけ各図柄をオフスクリーンCanvasへキャッシュ（描画負荷を極小化）
        this.symbolSprites = {};
        this.buildSymbolSprites();

        // スロット状態管理
        this.slotActive = false;
        this.slotResolved = false;
        this.slotIsWin = false;
        this.slotQueue = [];
        this.slotStartTime = 0;
        this.slotHoldEnd = 0;
        this.slotWinnerIndex = 0;
        this.slotCallback = null;
        this.slotAudio = null;
        this.reelStopTimes = [950, 1700, 2850];
        this.reelStopped = [false, false, false];
        this.reelStartOffsets = [0, 2, 4];
        this.reelCurrentPos = [0, 2, 4];
        this.reelTargetPos = [0, 0, 0];
        this.reelTargets = [0, 0, 0];
        this.reachPlayed = false;

        // スロット当選時の2D紙吹雪バッファ
        this.confetti = Array.from({ length: 22 }, () => ({
            x: 0, y: 0, vx: 0, vy: 0, size: 6, color: '#ffd859', rot: 0
        }));

        // 3. 固定バッファの3Dパーティクル（生成・破棄ゼロでGC負荷を排除）
        this.maxParticles = 140;
        this.particleIndex = 0;
        this.positions = new Float32Array(this.maxParticles * 3);
        this.colors = new Float32Array(this.maxParticles * 3);
        this.velocities = new Float32Array(this.maxParticles * 3);
        this.lifetimes = new Float32Array(this.maxParticles);

        for (let i = 0; i < this.maxParticles; i++) {
            this.positions[i * 3 + 1] = -999;
            this.lifetimes[i] = 0;
        }

        const pGeom = new THREE.BufferGeometry();
        pGeom.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
        pGeom.setAttribute('color', new THREE.BufferAttribute(this.colors, 3));

        const pMat = new THREE.PointsMaterial({
            size: 0.24,
            vertexColors: true,
            transparent: true,
            opacity: 0.94,
            blending: THREE.AdditiveBlending,
            depthWrite: false
        });

        this.particleSystem = new THREE.Points(pGeom, pMat);
        this.particleSystem.frustumCulled = false;
        this.scene.add(this.particleSystem);

        this.drawBackPanel(0, 500, false, 0);
    }

    get rouletteActive() {
        return this.slotActive;
    }

    getPanelTexture() {
        return this.panelTexture;
    }

    setBaseCameraPos(x, y, z) {
        this.baseCamPos.set(x, y, z);
    }

    setBanner(text, color = '#00f0ff', durationMs = 4000) {
        this.bannerText = text;
        this.bannerColor = color;
        this.bannerExpire = performance.now() + durationMs;
    }

    triggerShake(amount = 0.18) {
        this.shakeIntensity = Math.min(0.4, Math.max(this.shakeIntensity, amount));
    }

    startRoulette(onComplete, audioManager = null) {
        this.startSlot(onComplete, audioManager);
    }

    startSlot(onComplete, audioManager = null) {
        if (this.slotActive) {
            this.slotQueue.push({ onComplete, audioManager });
            return;
        }
        this.beginSlotSpin(onComplete, audioManager);
    }

    pickWeightedWinner() {
        let total = 0;
        for (let i = 0; i < this.slotSymbols.length; i++) {
            total += this.slotSymbols[i].weight;
        }
        let r = Math.random() * total;
        for (let i = 0; i < this.slotSymbols.length; i++) {
            r -= this.slotSymbols[i].weight;
            if (r <= 0) return i;
        }
        return 0;
    }

    beginSlotSpin(onComplete, audioManager) {
        this.slotActive = true;
        this.slotResolved = false;
        this.slotCallback = onComplete;
        this.slotAudio = audioManager;
        this.slotStartTime = performance.now();
        this.reelStopped = [false, false, false];
        this.reachPlayed = false;

        const count = this.slotSymbols.length;

        // 約72%で当たり、約28%でハズレ（うち7割は惜しいリーチハズレ）
        if (Math.random() < 0.72) {
            this.slotIsWin = true;
            this.slotWinnerIndex = this.pickWeightedWinner();
            this.reelTargets = [this.slotWinnerIndex, this.slotWinnerIndex, this.slotWinnerIndex];
        } else {
            this.slotIsWin = false;
            this.slotWinnerIndex = 0;
            if (Math.random() < 0.7) {
                const r0 = Math.floor(Math.random() * count);
                const r2 = (r0 + 1 + Math.floor(Math.random() * (count - 1))) % count;
                this.reelTargets = [r0, r0, r2];
            } else {
                const r0 = Math.floor(Math.random() * count);
                const r1 = (r0 + 1 + Math.floor(Math.random() * (count - 1))) % count;
                const r2 = (r1 + 1 + Math.floor(Math.random() * (count - 1))) % count;
                this.reelTargets = [r0, r1, r2];
            }
        }

        const isReachSpin = this.reelTargets[0] === this.reelTargets[1];
        const isSuper = isReachSpin && this.reelTargets[0] <= 1;
        this.reelStopTimes = [950, 1700, isSuper ? 3150 : (isReachSpin ? 2700 : 2300)];

        const loops = [3, 5, isSuper ? 9 : (isReachSpin ? 7 : 6)];
        for (let i = 0; i < 3; i++) {
            const startMod = ((Math.round(this.reelCurrentPos[i]) % count) + count) % count;
            this.reelStartOffsets[i] = startMod;
            this.reelTargetPos[i] = loops[i] * count + this.reelTargets[i];
        }

        if (this.slotAudio && this.slotAudio.playSlotStart) {
            this.slotAudio.playSlotStart();
        }
    }

    resetConfetti() {
        const colors = ['#ffd859', '#ff2aa5', '#00f0ff', '#14ff8c', '#ffffff'];
        for (let i = 0; i < this.confetti.length; i++) {
            const c = this.confetti[i];
            c.x = 320 + (Math.random() - 0.5) * 140;
            c.y = 160 + (Math.random() - 0.5) * 60;
            const angle = Math.random() * Math.PI * 2;
            const spd = 4 + Math.random() * 7;
            c.vx = Math.cos(angle) * spd;
            c.vy = Math.sin(angle) * spd - 2.5;
            c.size = 5 + Math.random() * 6;
            c.color = colors[i % colors.length];
            c.rot = Math.random() * Math.PI * 2;
        }
    }

    spawnBurst(x, y, z, hexColor = 0x00f0ff, count = 14) {
        const color = new THREE.Color(hexColor);
        for (let i = 0; i < count; i++) {
            const idx = this.particleIndex;
            this.particleIndex = (this.particleIndex + 1) % this.maxParticles;

            const i3 = idx * 3;
            this.positions[i3] = x + (Math.random() - 0.5) * 0.35;
            this.positions[i3 + 1] = y + Math.random() * 0.25;
            this.positions[i3 + 2] = z + (Math.random() - 0.5) * 0.35;

            const angle = Math.random() * Math.PI * 2;
            const speed = 0.03 + Math.random() * 0.075;
            this.velocities[i3] = Math.cos(angle) * speed;
            this.velocities[i3 + 1] = 0.05 + Math.random() * 0.095;
            this.velocities[i3 + 2] = Math.sin(angle) * speed;

            this.colors[i3] = color.r;
            this.colors[i3 + 1] = color.g;
            this.colors[i3 + 2] = color.b;

            this.lifetimes[idx] = 1.0;
        }
        this.particleSystem.geometry.attributes.position.needsUpdate = true;
        this.particleSystem.geometry.attributes.color.needsUpdate = true;
    }

    update(score, sideGuardActive, guardRemainingSec) {
        const now = performance.now();
        this.phase += 0.04;

        // スロット状態更新
        if (this.slotActive) {
            const elapsed = now - this.slotStartTime;

            if (!this.slotResolved) {
                for (let i = 0; i < 3; i++) {
                    const t = Math.min(1, elapsed / this.reelStopTimes[i]);
                    const eased = 1 - Math.pow(1 - t, 3);
                    this.reelCurrentPos[i] =
                        this.reelStartOffsets[i] +
                        (this.reelTargetPos[i] - this.reelStartOffsets[i]) * eased;

                    if (t >= 1 && !this.reelStopped[i]) {
                        this.reelStopped[i] = true;
                        this.reelCurrentPos[i] = this.reelTargetPos[i];
                        if (this.slotAudio && this.slotAudio.playSlotStop) {
                            this.slotAudio.playSlotStop(i);
                        }
                        if (i === 1 && !this.reachPlayed && this.reelTargets[0] === this.reelTargets[1]) {
                            this.reachPlayed = true;
                            if (this.slotAudio && this.slotAudio.playSlotReach) {
                                this.slotAudio.playSlotReach();
                            }
                        }
                    }
                }

                if (this.reelStopped[0] && this.reelStopped[1] && this.reelStopped[2]) {
                    this.slotResolved = true;

                    if (this.slotIsWin) {
                        this.slotHoldEnd = now + 1700;
                        this.resetConfetti();

                        const sym = this.slotSymbols[this.slotWinnerIndex];
                        if (this.slotAudio && this.slotAudio.playSlotWin) {
                            this.slotAudio.playSlotWin(sym.id === 'seven' || sym.id === 'crown');
                        }
                        if (this.slotCallback) {
                            this.slotCallback({
                                isMiss: false,
                                id: sym.rewardId,
                                symbolId: sym.id,
                                label: sym.label,
                                color: sym.color
                            });
                        }
                    } else {
                        this.slotHoldEnd = now + 1200;
                        if (this.slotAudio && this.slotAudio.playSlotMiss) {
                            this.slotAudio.playSlotMiss();
                        }
                        if (this.slotCallback) {
                            this.slotCallback({ isMiss: true });
                        }
                    }
                }
            } else {
                // 当選時のみ紙吹雪の更新
                if (this.slotIsWin) {
                    for (let i = 0; i < this.confetti.length; i++) {
                        const c = this.confetti[i];
                        c.x += c.vx;
                        c.y += c.vy;
                        c.vy += 0.25;
                        c.rot += 0.15;
                    }
                }

                if (now >= this.slotHoldEnd) {
                    this.slotActive = false;
                    this.slotResolved = false;
                    if (this.slotQueue.length > 0) {
                        const next = this.slotQueue.shift();
                        this.beginSlotSpin(next.onComplete, next.audioManager);
                    }
                }
            }
        }

        // カメラシェイク更新
        if (this.shakeIntensity > 0.002) {
            this.camera.position.set(
                this.baseCamPos.x + (Math.random() - 0.5) * this.shakeIntensity,
                this.baseCamPos.y + (Math.random() - 0.5) * this.shakeIntensity,
                this.baseCamPos.z + (Math.random() - 0.5) * this.shakeIntensity * 0.5
            );
            this.shakeIntensity *= 0.88;
        } else if (this.shakeIntensity !== 0) {
            this.shakeIntensity = 0;
            this.camera.position.copy(this.baseCamPos);
        }

        // 3Dパーティクル更新
        let hasActiveParticle = false;
        for (let i = 0; i < this.maxParticles; i++) {
            if (this.lifetimes[i] > 0) {
                hasActiveParticle = true;
                const i3 = i * 3;
                this.positions[i3] += this.velocities[i3];
                this.positions[i3 + 1] += this.velocities[i3 + 1];
                this.positions[i3 + 2] += this.velocities[i3 + 2];
                this.velocities[i3 + 1] -= 0.003;
                this.lifetimes[i] -= 0.032;

                if (this.lifetimes[i] <= 0) {
                    this.positions[i3 + 1] = -999;
                    this.lifetimes[i] = 0;
                }
            }
        }
        if (hasActiveParticle) {
            this.particleSystem.geometry.attributes.position.needsUpdate = true;
        }

        // スロット中のみ約30fps、通常時は約10fpsでCanvas再描画
        const drawInterval = this.slotActive ? 33 : 100;
        if (now - this.lastPanelDraw >= drawInterval) {
            this.lastPanelDraw = now;
            if (this.slotActive) {
                this.drawSlotPanel(now);
            } else {
                this.drawBackPanel(now, score, sideGuardActive, guardRemainingSec);
            }
        }
    }

    drawRoundRectPath(ctx, x, y, w, h, r) {
        ctx.beginPath();
        ctx.moveTo(x + r, y);
        ctx.arcTo(x + w, y, x + w, y + h, r);
        ctx.arcTo(x + w, y + h, x, y + h, r);
        ctx.arcTo(x, y + h, x, y, r);
        ctx.arcTo(x, y, x + w, y, r);
        ctx.closePath();
    }

    buildSymbolSprites() {
        const size = 96;
        for (let i = 0; i < this.slotSymbols.length; i++) {
            const sym = this.slotSymbols[i];
            const c = document.createElement('canvas');
            c.width = size;
            c.height = size;
            const g = c.getContext('2d');
            this.renderSymbolArtwork(g, sym.id, size / 2, size / 2);
            this.symbolSprites[sym.id] = c;
        }
    }

    renderSymbolArtwork(g, id, cx, cy) {
        g.save();
        g.translate(cx, cy);

        if (id === 'seven') {
            g.shadowColor = '#ff2a55';
            g.shadowBlur = 10;
            g.font = '900 72px Impact, Arial Black, sans-serif';
            g.textAlign = 'center';
            g.textBaseline = 'middle';
            g.lineWidth = 10;
            g.strokeStyle = '#ffd859';
            g.strokeText('7', 0, 3);
            const grad = g.createLinearGradient(0, -34, 0, 34);
            grad.addColorStop(0, '#ff88a8');
            grad.addColorStop(0.5, '#ff1744');
            grad.addColorStop(1, '#990024');
            g.fillStyle = grad;
            g.fillText('7', 0, 3);
            g.shadowBlur = 0;
            g.fillStyle = '#ffffff';
            g.beginPath();
            g.arc(16, -24, 4, 0, Math.PI * 2);
            g.fill();
        } else if (id === 'crown') {
            const grad = g.createLinearGradient(0, -28, 0, 28);
            grad.addColorStop(0, '#fff4a8');
            grad.addColorStop(0.5, '#ffd038');
            grad.addColorStop(1, '#b87600');
            g.fillStyle = grad;
            g.strokeStyle = '#5c3300';
            g.lineWidth = 3;
            g.beginPath();
            g.moveTo(-30, 22);
            g.lineTo(-34, -14);
            g.lineTo(-14, 4);
            g.lineTo(0, -24);
            g.lineTo(14, 4);
            g.lineTo(34, -14);
            g.lineTo(30, 22);
            g.closePath();
            g.fill();
            g.stroke();

            const tips = [[-34, -16], [0, -26], [34, -16]];
            g.fillStyle = '#fff5b8';
            for (let i = 0; i < tips.length; i++) {
                g.beginPath();
                g.arc(tips[i][0], tips[i][1], 5, 0, Math.PI * 2);
                g.fill();
            }
            g.fillStyle = '#ff2a55';
            g.beginPath();
            g.arc(0, 10, 6, 0, Math.PI * 2);
            g.fill();
            g.fillStyle = '#00e5ff';
            g.beginPath();
            g.arc(-16, 12, 4.5, 0, Math.PI * 2);
            g.arc(16, 12, 4.5, 0, Math.PI * 2);
            g.fill();
        } else if (id === 'bell') {
            const grad = g.createLinearGradient(-24, -26, 24, 24);
            grad.addColorStop(0, '#fff3a1');
            grad.addColorStop(0.5, '#f5b822');
            grad.addColorStop(1, '#9c5a00');
            g.fillStyle = grad;
            g.strokeStyle = '#5c3400';
            g.lineWidth = 3;
            g.beginPath();
            g.moveTo(-26, 18);
            g.quadraticCurveTo(-24, -18, 0, -26);
            g.quadraticCurveTo(24, -18, 26, 18);
            g.lineTo(32, 24);
            g.lineTo(-32, 24);
            g.closePath();
            g.fill();
            g.stroke();

            g.fillStyle = '#ffd859';
            g.beginPath();
            g.arc(0, -29, 5, 0, Math.PI * 2);
            g.fill();
            g.fillStyle = '#d98200';
            g.beginPath();
            g.arc(0, 28, 7, 0, Math.PI * 2);
            g.fill();
            g.strokeStyle = 'rgba(255,255,255,0.75)';
            g.lineWidth = 3;
            g.beginPath();
            g.arc(-6, -4, 12, Math.PI * 1.1, Math.PI * 1.45);
            g.stroke();
        } else if (id === 'diamond') {
            const grad = g.createLinearGradient(0, -30, 0, 32);
            grad.addColorStop(0, '#e0ffff');
            grad.addColorStop(0.45, '#00e5ff');
            grad.addColorStop(1, '#0066aa');
            g.fillStyle = grad;
            g.strokeStyle = '#b8f8ff';
            g.lineWidth = 2.5;
            g.beginPath();
            g.moveTo(-20, -24);
            g.lineTo(20, -24);
            g.lineTo(34, -4);
            g.lineTo(0, 32);
            g.lineTo(-34, -4);
            g.closePath();
            g.fill();
            g.stroke();

            g.strokeStyle = 'rgba(255,255,255,0.65)';
            g.lineWidth = 1.8;
            g.beginPath();
            g.moveTo(-34, -4);
            g.lineTo(34, -4);
            g.moveTo(-20, -24);
            g.lineTo(-10, -4);
            g.lineTo(0, 32);
            g.moveTo(20, -24);
            g.lineTo(10, -4);
            g.lineTo(0, 32);
            g.stroke();
        } else if (id === 'coin') {
            const grad = g.createRadialGradient(-8, -8, 4, 0, 0, 32);
            grad.addColorStop(0, '#fff6b0');
            grad.addColorStop(0.6, '#f0b828');
            grad.addColorStop(1, '#9c6200');
            g.fillStyle = grad;
            g.strokeStyle = '#ffe985';
            g.lineWidth = 3;
            g.beginPath();
            g.arc(0, 0, 30, 0, Math.PI * 2);
            g.fill();
            g.stroke();

            g.strokeStyle = '#8c5200';
            g.lineWidth = 2;
            g.beginPath();
            g.arc(0, 0, 23, 0, Math.PI * 2);
            g.stroke();

            g.fillStyle = '#361c00';
            g.font = 'bold 28px serif';
            g.textAlign = 'center';
            g.textBaseline = 'middle';
            g.fillText('♠', 0, 2);
        } else if (id === 'cherry') {
            g.strokeStyle = '#38e86b';
            g.lineWidth = 4;
            g.beginPath();
            g.moveTo(-14, 10);
            g.quadraticCurveTo(-4, -14, 6, -26);
            g.moveTo(16, 14);
            g.quadraticCurveTo(14, -10, 6, -26);
            g.stroke();

            g.fillStyle = '#14ff8c';
            g.beginPath();
            g.ellipse(14, -22, 11, 5, -0.4, 0, Math.PI * 2);
            g.fill();

            const drawBerry = (bx, by) => {
                const bg = g.createRadialGradient(bx - 4, by - 4, 2, bx, by, 14);
                bg.addColorStop(0, '#ff99bb');
                bg.addColorStop(0.45, '#ff1755');
                bg.addColorStop(1, '#7a0024');
                g.fillStyle = bg;
                g.beginPath();
                g.arc(bx, by, 13, 0, Math.PI * 2);
                g.fill();
                g.fillStyle = 'rgba(255,255,255,0.8)';
                g.beginPath();
                g.arc(bx - 4, by - 5, 3.2, 0, Math.PI * 2);
                g.fill();
            };
            drawBerry(-15, 14);
            drawBerry(15, 17);
        }

        g.restore();
    }

    drawSlotPanel(now) {
        const ctx = this.ctx;
        const w = this.canvas.width;
        const h = this.canvas.height;
        const elapsed = now - this.slotStartTime;

        const isReach = this.reelStopped[0] && this.reelStopped[1] && !this.reelStopped[2] && (this.reelTargets[0] === this.reelTargets[1]);
        const isSuper = isReach && this.reelTargets[0] <= 1;
        const isWinResolved = this.slotResolved && this.slotIsWin;

        const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
        bgGrad.addColorStop(0, '#180536');
        bgGrad.addColorStop(0.5, '#0b1038');
        bgGrad.addColorStop(1, '#1a062c');
        ctx.fillStyle = bgGrad;
        ctx.fillRect(0, 0, w, h);

        if (isWinResolved || (isReach && isSuper)) {
            ctx.save();
            ctx.translate(w / 2, h / 2 + 12);
            ctx.rotate(now * 0.0025);
            const rayCount = 16;
            const flashColor = isWinResolved
                ? this.slotSymbols[this.slotWinnerIndex].color
                : this.slotSymbols[this.reelTargets[0]].color;
            ctx.fillStyle = isWinResolved ? 'rgba(255, 216, 89, 0.22)' : 'rgba(255, 42, 165, 0.16)';
            for (let i = 0; i < rayCount; i++) {
                const a = (i / rayCount) * Math.PI * 2;
                ctx.beginPath();
                ctx.moveTo(0, 0);
                ctx.arc(0, 0, 380, a, a + (Math.PI / rayCount));
                ctx.closePath();
                ctx.fill();
            }
            ctx.restore();

            if (Math.floor(now / 90) % 2 === 0) {
                ctx.strokeStyle = flashColor;
                ctx.lineWidth = 10;
                ctx.strokeRect(5, 5, w - 10, h - 10);
            }
        }

        const frameX = 46;
        const frameY = 58;
        const frameW = w - 92;
        const frameH = 216;

        this.drawRoundRectPath(ctx, frameX, frameY, frameW, frameH, 16);
        ctx.fillStyle = '#090b20';
        ctx.fill();
        ctx.lineWidth = 5;
        ctx.strokeStyle = isWinResolved ? '#ffd859' : (this.slotResolved ? '#5b6999' : '#00f0ff');
        ctx.stroke();

        const bulbCount = 14;
        const chaseStep = Math.floor(now / 85) % 3;
        for (let i = 0; i < bulbCount; i++) {
            const bx = frameX + 22 + (i * (frameW - 44)) / (bulbCount - 1);
            const lit = isWinResolved || (!this.slotResolved && i % 3 === chaseStep);
            const bulbColor = i % 2 === 0 ? '#ffd859' : '#ff2aa5';
            ctx.fillStyle = lit ? bulbColor : '#282d4d';
            ctx.beginPath();
            ctx.arc(bx, frameY - 12, 5.5, 0, Math.PI * 2);
            ctx.arc(bx, frameY + frameH + 12, 5.5, 0, Math.PI * 2);
            ctx.fill();
        }

        const reelW = 158;
        const reelH = 186;
        const reelGap = 18;
        const startX = (w - (reelW * 3 + reelGap * 2)) / 2;
        const reelY = frameY + 15;
        const cellH = 88;
        const count = this.slotSymbols.length;

        for (let r = 0; r < 3; r++) {
            const rx = startX + r * (reelW + reelGap);

            ctx.save();
            this.drawRoundRectPath(ctx, rx, reelY, reelW, reelH, 10);
            ctx.clip();

            const drumGrad = ctx.createLinearGradient(0, reelY, 0, reelY + reelH);
            drumGrad.addColorStop(0, '#b5bfd9');
            drumGrad.addColorStop(0.5, '#ffffff');
            drumGrad.addColorStop(1, '#b5bfd9');
            ctx.fillStyle = drumGrad;
            ctx.fillRect(rx, reelY, reelW, reelH);

            let bouncePx = 0;
            if (this.reelStopped[r]) {
                const sinceStop = elapsed - this.reelStopTimes[r];
                if (sinceStop >= 0 && sinceStop < 180) {
                    bouncePx = Math.sin((sinceStop / 180) * Math.PI) * 11;
                }
            }

            const pos = this.reelCurrentPos[r];
            const baseIndex = Math.floor(pos);
            const frac = pos - baseIndex;
            const centerY = reelY + reelH / 2 + bouncePx;

            for (let offset = -1; offset <= 2; offset++) {
                const symIdx = (((baseIndex + offset) % count) + count) % count;
                const sym = this.slotSymbols[symIdx];
                const drawY = centerY + (offset - frac) * cellH;
                if (drawY < reelY - cellH || drawY > reelY + reelH + cellH) continue;

                const sprite = this.symbolSprites[sym.id];
                let scale = 1.0;
                if (isWinResolved && offset === 0) {
                    scale = 1.08 + Math.sin(now * 0.015) * 0.08;
                }
                const drawSize = 84 * scale;
                ctx.drawImage(
                    sprite,
                    rx + reelW / 2 - drawSize / 2,
                    drawY - drawSize / 2,
                    drawSize,
                    drawSize
                );
            }

            const shadeTop = ctx.createLinearGradient(0, reelY, 0, reelY + 42);
            shadeTop.addColorStop(0, 'rgba(6, 10, 30, 0.72)');
            shadeTop.addColorStop(1, 'rgba(6, 10, 30, 0)');
            ctx.fillStyle = shadeTop;
            ctx.fillRect(rx, reelY, reelW, 42);

            const shadeBot = ctx.createLinearGradient(0, reelY + reelH - 42, 0, reelY + reelH);
            shadeBot.addColorStop(0, 'rgba(6, 10, 30, 0)');
            shadeBot.addColorStop(1, 'rgba(6, 10, 30, 0.72)');
            ctx.fillStyle = shadeBot;
            ctx.fillRect(rx, reelY + reelH - 42, reelW, 42);

            ctx.restore();

            this.drawRoundRectPath(ctx, rx, reelY, reelW, reelH, 10);
            ctx.lineWidth = this.reelStopped[r] ? 3.5 : 2.5;
            ctx.strokeStyle = this.reelStopped[r] ? '#ffd859' : '#00f0ff';
            ctx.stroke();
        }

        const payY = reelY + reelH / 2;
        ctx.strokeStyle = isWinResolved ? '#ffd859' : 'rgba(255, 42, 165, 0.85)';
        ctx.lineWidth = isWinResolved ? 4 : 2;
        ctx.beginPath();
        ctx.moveTo(frameX + 8, payY);
        ctx.lineTo(startX - 4, payY);
        ctx.moveTo(startX + reelW * 3 + reelGap * 2 + 4, payY);
        ctx.lineTo(frameX + frameW - 8, payY);
        ctx.stroke();

        // 上部ヘッダーテキスト（カタカナ）
        ctx.textAlign = 'center';
        ctx.font = 'bold 24px sans-serif';
        if (isWinResolved) {
            const won = this.slotSymbols[this.slotWinnerIndex];
            ctx.fillStyle = won.color;
            ctx.shadowColor = won.color;
            ctx.shadowBlur = 12;
            ctx.fillText(`★ ${won.label} ★`, w / 2, 34);
            ctx.shadowBlur = 0;

            for (let i = 0; i < this.confetti.length; i++) {
                const c = this.confetti[i];
                ctx.save();
                ctx.translate(c.x, c.y);
                ctx.rotate(c.rot);
                ctx.fillStyle = c.color;
                ctx.fillRect(-c.size / 2, -c.size / 3, c.size, c.size * 0.65);
                ctx.restore();
            }
        } else if (this.slotResolved) {
            ctx.fillStyle = '#a3b5dc';
            ctx.fillText('ざんねん… ハズレ！', w / 2, 34);
        } else if (isReach) {
            ctx.fillStyle = Math.floor(now / 110) % 2 === 0 ? '#ffd859' : '#ff2aa5';
            ctx.fillText(isSuper ? '⚡ スーパーリーチ!! ⚡' : '★ チャンスリーチ! ★', w / 2, 34);
        } else {
            ctx.fillStyle = '#00f0ff';
            ctx.fillText('★ アルカナ スロット ★', w / 2, 34);
        }

        ctx.strokeStyle = '#c44dff';
        ctx.lineWidth = 6;
        ctx.strokeRect(3, 3, w - 6, h - 6);

        this.panelTexture.needsUpdate = true;
    }

    drawBackPanel(now, score, sideGuardActive, guardRemainingSec) {
        const ctx = this.ctx;
        const w = this.canvas.width;
        const h = this.canvas.height;

        const grad = ctx.createLinearGradient(0, 0, 0, h);
        grad.addColorStop(0, '#070a24');
        grad.addColorStop(0.5, '#130b3d');
        grad.addColorStop(1, '#051526');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);

        ctx.strokeStyle = 'rgba(0, 240, 255, 0.14)';
        ctx.lineWidth = 1;
        for (let x = 0; x <= w; x += 40) {
            ctx.beginPath();
            ctx.moveTo(x, 0);
            ctx.lineTo(x, h);
            ctx.stroke();
        }
        for (let y = 0; y <= h; y += 40) {
            ctx.beginPath();
            ctx.moveTo(0, y);
            ctx.lineTo(w, y);
            ctx.stroke();
        }

        ctx.globalAlpha = 0.85;
        ctx.drawImage(this.symbolSprites.seven, 28, 108, 72, 72);
        ctx.drawImage(this.symbolSprites.crown, w - 100, 108, 72, 72);
        ctx.globalAlpha = 1.0;

        const cx = w / 2;
        const cy = h / 2 + 4;
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(this.phase * 0.35);
        ctx.strokeStyle = 'rgba(255, 42, 165, 0.48)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, 104, 0, Math.PI * 2);
        ctx.stroke();

        ctx.setLineDash([14, 10]);
        ctx.strokeStyle = 'rgba(0, 240, 255, 0.72)';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(0, 0, 88, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();

        ctx.textAlign = 'center';
        ctx.font = 'bold 24px sans-serif';
        ctx.fillStyle = '#a8f8ff';
        ctx.fillText('ネオン アルカナ ★ スロット', cx, 40);

        const activeBanner = now < this.bannerExpire;
        ctx.font = 'bold 38px sans-serif';
        ctx.fillStyle = activeBanner ? this.bannerColor : '#ffd859';
        ctx.shadowColor = activeBanner ? this.bannerColor : '#ff2aa5';
        ctx.shadowBlur = 14;
        const mainText = activeBanner
            ? this.bannerText
            : `クレジット : ${String(score).padStart(4, '0')}`;
        ctx.fillText(mainText, cx, 168);
        ctx.shadowBlur = 0;

        ctx.font = 'bold 17px sans-serif';
        if (sideGuardActive) {
            ctx.fillStyle = '#38d9ff';
            ctx.fillText(`🛡 サイドガード：あと ${guardRemainingSec}びょう`, cx, 276);
        } else {
            ctx.fillStyle = '#ff85e6';
            ctx.fillText('パープル:スロット  レッド:+20  グリーン:ビッグ  ブルー:ガード', cx, 276);
        }

        ctx.strokeStyle = '#00f0ff';
        ctx.lineWidth = 6;
        ctx.strokeRect(3, 3, w - 6, h - 6);

        this.panelTexture.needsUpdate = true;
    }
}