class AudioManager {
    constructor() {
        this.bgm = new Audio('sounds/bgm-jazz.mp3');
        this.bgm.loop = true;
        this.bgm.preload = 'auto';
        this.bgm.volume = 0.22;
        this.bgmStarted = false;
        this.isMuted = false;

        this.soundSources = [
            'sounds/coin1.mp3',
            'sounds/coin2.mp3',
            'sounds/coin3.mp3'
        ];

        // cloneNode()を毎回生成しないための固定リングバッファプール
        this.poolSizePerSound = 4;
        this.soundPools = this.soundSources.map((src) => {
            const items = [];
            for (let i = 0; i < this.poolSizePerSound; i++) {
                const audio = new Audio(src);
                audio.preload = 'auto';
                audio.volume = 0.45;
                items.push(audio);
            }
            return { items, index: 0 };
        });

        this.lastPlayTime = 0;

        this.audioCtx = null;
        this.buffers = [];
        this.useWebAudio = false;
        this.initWebAudio();
    }

    initWebAudio() {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return;

        try {
            this.audioCtx = new AudioCtx();
            if (location.protocol === 'file:') return;

            Promise.all(
                this.soundSources.map((src) =>
                    fetch(src)
                        .then((res) => (res.ok ? res.arrayBuffer() : null))
                        .then((buf) => (buf ? this.audioCtx.decodeAudioData(buf) : null))
                        .catch(() => null)
                )
            ).then((decoded) => {
                if (decoded.every((b) => b !== null)) {
                    this.buffers = decoded;
                    this.useWebAudio = true;
                }
            });
        } catch (e) {
            this.useWebAudio = false;
        }
    }

    unlock() {
        if (this.audioCtx && this.audioCtx.state === 'suspended') {
            this.audioCtx.resume().catch(() => {});
        }
        this.startBgm();
    }

    startBgm() {
        if (this.bgmStarted || this.isMuted) return;
        this.bgmStarted = true;
        this.bgm.play().catch(() => {
            this.bgmStarted = false;
        });
    }

    toggleMute() {
        this.isMuted = !this.isMuted;
        this.bgm.muted = this.isMuted;
        if (!this.isMuted) {
            this.unlock();
        }
        return this.isMuted;
    }

    playCoin(volume = 0.45, force = false) {
        if (this.isMuted) return;

        const now = performance.now();
        if (!force && now - this.lastPlayTime < 45) return;
        this.lastPlayTime = now;

        const variant = Math.floor(Math.random() * this.soundSources.length);
        const rate = 0.95 + Math.random() * 0.1;

        if (this.useWebAudio && this.audioCtx && this.buffers[variant]) {
            if (this.audioCtx.state === 'suspended') {
                this.audioCtx.resume().catch(() => {});
            }
            const source = this.audioCtx.createBufferSource();
            const gain = this.audioCtx.createGain();
            source.buffer = this.buffers[variant];
            source.playbackRate.value = rate;
            gain.gain.value = volume;
            source.connect(gain);
            gain.connect(this.audioCtx.destination);
            source.start(0);
            return;
        }

        const pool = this.soundPools[variant];
        const audio = pool.items[pool.index];
        pool.index = (pool.index + 1) % this.poolSizePerSound;
        audio.currentTime = 0;
        audio.volume = volume;
        audio.playbackRate = rate;
        audio.play().catch(() => {});
    }

    playTone(freq, duration = 0.1, type = 'triangle', volume = 0.12, delaySec = 0) {
        if (this.isMuted || !this.audioCtx) return;
        if (this.audioCtx.state === 'suspended') {
            this.audioCtx.resume().catch(() => {});
        }

        const startAt = this.audioCtx.currentTime + delaySec;
        const osc = this.audioCtx.createOscillator();
        const gain = this.audioCtx.createGain();

        osc.type = type;
        osc.frequency.setValueAtTime(freq, startAt);

        gain.gain.setValueAtTime(0.001, startAt);
        gain.gain.exponentialRampToValueAtTime(volume, startAt + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.001, startAt + duration);

        osc.connect(gain);
        gain.connect(this.audioCtx.destination);

        osc.start(startAt);
        osc.stop(startAt + duration + 0.02);
    }

    playSlotStart() {
        this.playTone(523.25, 0.09, 'sawtooth', 0.08, 0);
        this.playTone(659.25, 0.09, 'sawtooth', 0.08, 0.06);
        this.playTone(783.99, 0.12, 'sawtooth', 0.09, 0.12);
    }

    playSlotStop(reelIndex) {
        const freqs = [440, 523.25, 659.25];
        this.playTone(freqs[reelIndex] || 523.25, 0.11, 'square', 0.1, 0);
    }

    playSlotReach() {
        this.playTone(783.99, 0.12, 'triangle', 0.13, 0);
        this.playTone(1046.5, 0.22, 'triangle', 0.15, 0.1);
    }

    playSlotWin(isJackpot = false) {
        if (isJackpot) {
            const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98];
            for (let i = 0; i < notes.length; i++) {
                this.playTone(notes[i], 0.22, 'triangle', 0.16, i * 0.075);
            }
        } else {
            this.playTone(587.33, 0.14, 'triangle', 0.13, 0);
            this.playTone(783.99, 0.14, 'triangle', 0.13, 0.09);
            this.playTone(1046.5, 0.24, 'triangle', 0.15, 0.18);
        }
    }

    playSlotMiss() {
        this.playTone(260, 0.14, 'sawtooth', 0.09, 0);
        this.playTone(180, 0.26, 'sawtooth', 0.09, 0.12);
    }
}