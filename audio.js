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

        // Web Audio API (http/https環境で有効化し、遅延とGC負荷を最小化)
        this.audioCtx = null;
        this.buffers = [];
        this.useWebAudio = false;
        this.initWebAudio();
    }

    initWebAudio() {
        if (location.protocol === 'file:') return;
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return;

        try {
            this.audioCtx = new AudioCtx();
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
}