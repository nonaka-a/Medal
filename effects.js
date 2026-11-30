class ArcadeEffects {
    constructor(scene, camera) {
        this.scene = scene;
        this.camera = camera;
        this.baseCamPos = new THREE.Vector3(0, 9.2, 8.0);
        this.shakeIntensity = 0;

        // 1. 動的バックパネル用 CanvasTexture（低解像度512x256で軽量維持）
        this.canvas = document.createElement('canvas');
        this.canvas.width = 512;
        this.canvas.height = 256;
        this.ctx = this.canvas.getContext('2d');
        this.panelTexture = new THREE.CanvasTexture(this.canvas);
        this.panelTexture.minFilter = THREE.LinearFilter;
        this.panelTexture.magFilter = THREE.LinearFilter;

        this.lastPanelDraw = 0;
        this.bannerText = 'CYBER FANTASY PUSHER';
        this.bannerColor = '#00f0ff';
        this.bannerExpire = 0;
        this.phase = 0;

        // ルーレット状態管理
        this.rouletteSegments = [
            { id: 'drop15', label: '+15 DROP', color: '#00f0ff' },
            { id: 'shield', label: 'SHIELD', color: '#38d9ff' },
            { id: 'drop30', label: '+30 DROP', color: '#ff2aa5' },
            { id: 'giant', label: 'GIANT', color: '#14ff8c' },
            { id: 'jackpot', label: 'JP +50', color: '#ffd859' },
            { id: 'fever', label: 'FEVER!', color: '#c44dff' }
        ];
        this.rouletteActive = false;
        this.rouletteResolved = false;
        this.rouletteQueue = [];
        this.rouletteStartTime = 0;
        this.rouletteDuration = 3000;
        this.rouletteHoldEnd = 0;
        this.rouletteAngle = 0;
        this.rouletteStartAngle = 0;
        this.rouletteTargetAngle = 0;
        this.rouletteTargetIndex = 0;
        this.rouletteCallback = null;

        // 2. 固定バッファの3Dパーティクル（生成・破棄ゼロでGC負荷を排除）
        this.maxParticles = 120;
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
            size: 0.22,
            vertexColors: true,
            transparent: true,
            opacity: 0.92,
            blending: THREE.AdditiveBlending,
            depthWrite: false
        });

        this.particleSystem = new THREE.Points(pGeom, pMat);
        this.particleSystem.frustumCulled = false;
        this.scene.add(this.particleSystem);

        this.drawBackPanel(0, 500, false, 0);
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

    startRoulette(onComplete) {
        if (this.rouletteActive) {
            this.rouletteQueue.push(onComplete);
            return;
        }
        this.beginRouletteSpin(onComplete);
    }

    beginRouletteSpin(onComplete) {
        this.rouletteActive = true;
        this.rouletteResolved = false;
        this.rouletteCallback = onComplete;
        this.rouletteStartTime = performance.now();

        const segCount = this.rouletteSegments.length;
        const sliceAngle = (Math.PI * 2) / segCount;
        this.rouletteTargetIndex = Math.floor(Math.random() * segCount);

        // 上側ポインター(-PI/2)にターゲットセクター中央が一致する目標角度を算出
        const centerOffset = (this.rouletteTargetIndex + 0.5) * sliceAngle;
        const desiredMod = ((-Math.PI / 2 - centerOffset) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
        const currentMod = ((this.rouletteAngle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
        let delta = desiredMod - currentMod;
        if (delta <= 0) delta += Math.PI * 2;

        this.rouletteStartAngle = this.rouletteAngle;
        this.rouletteTargetAngle = this.rouletteStartAngle + delta + Math.PI * 2 * 5;
    }

    spawnBurst(x, y, z, hexColor = 0x00f0ff, count = 14) {
        const color = new THREE.Color(hexColor);
        for (let i = 0; i < count; i++) {
            const idx = this.particleIndex;
            this.particleIndex = (this.particleIndex + 1) % this.maxParticles;

            const i3 = idx * 3;
            this.positions[i3] = x + (Math.random() - 0.5) * 0.3;
            this.positions[i3 + 1] = y + Math.random() * 0.2;
            this.positions[i3 + 2] = z + (Math.random() - 0.5) * 0.3;

            const angle = Math.random() * Math.PI * 2;
            const speed = 0.03 + Math.random() * 0.07;
            this.velocities[i3] = Math.cos(angle) * speed;
            this.velocities[i3 + 1] = 0.05 + Math.random() * 0.09;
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

        // ルーレット回転＆結果確定処理
        if (this.rouletteActive) {
            if (!this.rouletteResolved) {
                const t = Math.min(1, (now - this.rouletteStartTime) / this.rouletteDuration);
                const easeOut = 1 - Math.pow(1 - t, 3);
                this.rouletteAngle = this.rouletteStartAngle + (this.rouletteTargetAngle - this.rouletteStartAngle) * easeOut;

                if (t >= 1) {
                    this.rouletteAngle = this.rouletteTargetAngle;
                    this.rouletteResolved = true;
                    this.rouletteHoldEnd = now + 1100;
                    const chosen = this.rouletteSegments[this.rouletteTargetIndex];
                    if (this.rouletteCallback) {
                        this.rouletteCallback(chosen);
                    }
                }
            } else if (now >= this.rouletteHoldEnd) {
                this.rouletteActive = false;
                this.rouletteResolved = false;
                if (this.rouletteQueue.length > 0) {
                    const nextCb = this.rouletteQueue.shift();
                    this.beginRouletteSpin(nextCb);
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

        // パーティクル更新
        let hasActiveParticle = false;
        for (let i = 0; i < this.maxParticles; i++) {
            if (this.lifetimes[i] > 0) {
                hasActiveParticle = true;
                const i3 = i * 3;
                this.positions[i3] += this.velocities[i3];
                this.positions[i3 + 1] += this.velocities[i3 + 1];
                this.positions[i3 + 2] += this.velocities[i3 + 2];
                this.velocities[i3 + 1] -= 0.003;
                this.lifetimes[i] -= 0.035;

                if (this.lifetimes[i] <= 0) {
                    this.positions[i3 + 1] = -999;
                    this.lifetimes[i] = 0;
                }
            }
        }
        if (hasActiveParticle) {
            this.particleSystem.geometry.attributes.position.needsUpdate = true;
        }

        // ルーレット回転中のみ約30fps、通常時は約10fpsで描画して負荷軽減
        const drawInterval = this.rouletteActive ? 33 : 100;
        if (now - this.lastPanelDraw >= drawInterval) {
            this.lastPanelDraw = now;
            if (this.rouletteActive) {
                this.drawRoulettePanel(now);
            } else {
                this.drawBackPanel(now, score, sideGuardActive, guardRemainingSec);
            }
        }
    }

    drawRoulettePanel(now) {
        const ctx = this.ctx;
        const w = this.canvas.width;
        const h = this.canvas.height;

        const grad = ctx.createLinearGradient(0, 0, 0, h);
        grad.addColorStop(0, '#14052e');
        grad.addColorStop(1, '#06152c');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);

        const cx = w / 2;
        const cy = h / 2 + 10;
        const radius = 92;
        const segCount = this.rouletteSegments.length;
        const sliceAngle = (Math.PI * 2) / segCount;

        // ルーレット円盤描画
        for (let i = 0; i < segCount; i++) {
            const seg = this.rouletteSegments[i];
            const start = this.rouletteAngle + i * sliceAngle;
            const end = start + sliceAngle;
            const isWinner = this.rouletteResolved && i === this.rouletteTargetIndex;

            ctx.beginPath();
            ctx.moveTo(cx, cy);
            ctx.arc(cx, cy, radius, start, end);
            ctx.closePath();
            ctx.fillStyle = isWinner
                ? (Math.floor(now / 110) % 2 === 0 ? '#ffffff' : seg.color)
                : (i % 2 === 0 ? '#18144a' : '#261348');
            ctx.fill();

            ctx.strokeStyle = seg.color;
            ctx.lineWidth = 2.5;
            ctx.stroke();

            // セクターラベル
            ctx.save();
            ctx.translate(cx, cy);
            ctx.rotate(start + sliceAngle / 2);
            ctx.textAlign = 'right';
            ctx.font = 'bold 14px sans-serif';
            ctx.fillStyle = isWinner ? '#09091a' : seg.color;
            ctx.fillText(seg.label, radius - 10, 5);
            ctx.restore();
        }

        // 中央ハブ
        ctx.beginPath();
        ctx.arc(cx, cy, 22, 0, Math.PI * 2);
        ctx.fillStyle = '#090e2b';
        ctx.fill();
        ctx.strokeStyle = '#ffd859';
        ctx.lineWidth = 3;
        ctx.stroke();

        // 上側インジケーター針
        ctx.beginPath();
        ctx.moveTo(cx, cy - radius + 6);
        ctx.lineTo(cx - 11, cy - radius - 12);
        ctx.lineTo(cx + 11, cy - radius - 12);
        ctx.closePath();
        ctx.fillStyle = '#ffd859';
        ctx.fill();

        // 上部タイトル / 当選結果
        ctx.textAlign = 'center';
        ctx.font = 'bold 20px sans-serif';
        if (this.rouletteResolved) {
            const won = this.rouletteSegments[this.rouletteTargetIndex];
            ctx.fillStyle = won.color;
            ctx.fillText(`WIN : ${won.label}!`, cx, 26);
        } else {
            ctx.fillStyle = '#e08aff';
            ctx.fillText('★ ARCANA ROULETTE ★', cx, 26);
        }

        ctx.strokeStyle = '#c44dff';
        ctx.lineWidth = 6;
        ctx.strokeRect(4, 4, w - 8, h - 8);

        this.panelTexture.needsUpdate = true;
    }

    drawBackPanel(now, score, sideGuardActive, guardRemainingSec) {
        const ctx = this.ctx;
        const w = this.canvas.width;
        const h = this.canvas.height;

        const grad = ctx.createLinearGradient(0, 0, 0, h);
        grad.addColorStop(0, '#070a24');
        grad.addColorStop(0.5, '#120b38');
        grad.addColorStop(1, '#051526');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);

        ctx.strokeStyle = 'rgba(0, 240, 255, 0.16)';
        ctx.lineWidth = 1;
        for (let x = 0; x <= w; x += 32) {
            ctx.beginPath();
            ctx.moveTo(x, 0);
            ctx.lineTo(x, h);
            ctx.stroke();
        }
        for (let y = 0; y <= h; y += 32) {
            ctx.beginPath();
            ctx.moveTo(0, y);
            ctx.lineTo(w, y);
            ctx.stroke();
        }

        const cx = w / 2;
        const cy = h / 2;
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(this.phase * 0.35);
        ctx.strokeStyle = 'rgba(255, 42, 165, 0.45)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, 86, 0, Math.PI * 2);
        ctx.stroke();

        ctx.setLineDash([12, 8]);
        ctx.strokeStyle = 'rgba(0, 240, 255, 0.7)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, 72, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();

        ctx.textAlign = 'center';
        ctx.font = 'bold 22px sans-serif';
        ctx.fillStyle = '#a8f8ff';
        ctx.fillText('NEON ARCANA ★ PUSHER', cx, 36);

        const activeBanner = now < this.bannerExpire;
        ctx.font = 'bold 34px sans-serif';
        ctx.fillStyle = activeBanner ? this.bannerColor : '#ffd859';
        ctx.shadowColor = activeBanner ? this.bannerColor : '#ff2aa5';
        ctx.shadowBlur = 12;
        const mainText = activeBanner
            ? this.bannerText
            : `CREDIT : ${String(score).padStart(4, '0')}`;
        ctx.fillText(mainText, cx, 136);
        ctx.shadowBlur = 0;

        ctx.font = 'bold 18px sans-serif';
        if (sideGuardActive) {
            ctx.fillStyle = '#38d9ff';
            ctx.fillText(`SIDE SHIELD ACTIVE : ${guardRemainingSec}s`, cx, 214);
        } else {
            ctx.fillStyle = '#ff6fe2';
            ctx.fillText('PURPLE:ROULETTE  RED:+20  GREEN:100  BLUE:SHIELD', cx, 214);
        }

        ctx.strokeStyle = '#00f0ff';
        ctx.lineWidth = 6;
        ctx.strokeRect(4, 4, w - 8, h - 8);

        this.panelTexture.needsUpdate = true;
    }
}