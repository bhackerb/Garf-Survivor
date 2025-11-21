
let audioCtx: AudioContext | null = null;
let musicInterval: number | null = null;
let sfxEnabled = true;
let musicEnabled = true;
let currentStep = 0;

const getCtx = () => {
    if (!audioCtx) {
        audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
    }
    return audioCtx;
};

export const initAudio = () => {
    const ctx = getCtx();
    if (ctx.state === 'suspended') {
        ctx.resume();
    }
};

export const setSfxEnabled = (enabled: boolean) => {
    sfxEnabled = enabled;
};

export const setMusicEnabled = (enabled: boolean) => {
    musicEnabled = enabled;
    if (enabled) {
        startMusic();
    } else {
        stopMusic();
    }
};

// Complex Music Sequencer (32 steps for variation)
// Frequencies for C Minor Pentatonic / Blues
const NOTES = {
    C2: 65.41, D2: 73.42, Eb2: 77.78, F2: 87.31, G2: 98.00, Bb2: 116.54,
    C3: 130.81, Eb3: 155.56, F3: 174.61, G3: 196.00, Bb3: 233.08,
    C4: 261.63, D4: 293.66, Eb4: 311.13, F4: 349.23, G4: 392.00, Bb4: 466.16,
    C5: 523.25, Eb5: 622.25, F5: 698.46, G5: 783.99, Bb5: 932.33
};

// Bass Line (Square wave)
const BASS_PATTERN = [
    NOTES.C2, 0, NOTES.C2, 0, NOTES.Eb2, 0, NOTES.F2, NOTES.G2,
    NOTES.C2, 0, NOTES.C2, 0, NOTES.Bb2, NOTES.G2, NOTES.F2, NOTES.Eb2,
    NOTES.C2, 0, NOTES.C2, 0, NOTES.Eb2, 0, NOTES.F2, NOTES.G2,
    NOTES.F2, NOTES.F2, NOTES.Eb2, NOTES.Eb2, NOTES.D2, NOTES.D2, NOTES.G2, NOTES.G2
];

// Lead Line (Sawtooth)
const LEAD_PATTERN = [
    0, 0, 0, NOTES.C5, 0, NOTES.Eb5, NOTES.G5, 0,
    0, NOTES.F5, NOTES.Eb5, NOTES.C5, NOTES.Bb4, 0, 0, 0,
    0, 0, NOTES.C5, NOTES.C5, 0, NOTES.Eb5, NOTES.G5, NOTES.Bb5,
    NOTES.C5, 0, NOTES.Bb4, NOTES.G4, NOTES.F4, NOTES.Eb4, NOTES.C4, 0
];

// Arpeggio (Triangle)
const ARP_PATTERN = [
    NOTES.C4, NOTES.Eb4, NOTES.G4, NOTES.Bb4, NOTES.C5, NOTES.Bb4, NOTES.G4, NOTES.Eb4,
    NOTES.C4, NOTES.Eb4, NOTES.F4, NOTES.G4, NOTES.F4, NOTES.Eb4, NOTES.D4, NOTES.Eb4,
    NOTES.C4, NOTES.Eb4, NOTES.G4, NOTES.C5, NOTES.Eb5, NOTES.C5, NOTES.G4, NOTES.Eb4,
    NOTES.F4, NOTES.G4, NOTES.Bb4, NOTES.C5, NOTES.Eb5, NOTES.F5, NOTES.G5, NOTES.Bb5
];

export const startMusic = () => {
    if (musicInterval) return; // Already playing
    if (!musicEnabled) return;

    const ctx = getCtx();
    const tempo = 130; // ms per 16th note

    musicInterval = window.setInterval(() => {
        if (ctx.state === 'suspended') ctx.resume();
        
        const step = currentStep % 32;

        // 1. Bass Voice (Punchy Square)
        const bassNote = BASS_PATTERN[step];
        if (bassNote) {
            playTone(bassNote, 'square', 0.15, 0.15, true);
        }

        // 2. Lead Voice (Sustained Sawtooth)
        const leadNote = LEAD_PATTERN[step];
        if (leadNote) {
            playTone(leadNote, 'sawtooth', 0.2, 0.05, true);
        }

        // 3. Arp Voice (Fast Triangle)
        const arpNote = ARP_PATTERN[step];
        if (arpNote) {
             playTone(arpNote, 'triangle', 0.1, 0.05, true);
        }

        // 4. Drums (Noise)
        // Kick on 0, 4, 8... (Every 4 steps = quarter note)
        if (step % 4 === 0) {
            playDrum('kick');
        }
        // Snare on 4, 12, 20... (Backbeat)
        if (step % 8 === 4) {
            playDrum('snare');
        }
        // Hi-hat every off beat
        if (step % 2 === 0) {
            playDrum('hat');
        }

        currentStep++;
    }, tempo);
};

export const stopMusic = () => {
    if (musicInterval) {
        clearInterval(musicInterval);
        musicInterval = null;
    }
};

const playDrum = (type: 'kick' | 'snare' | 'hat') => {
    if (!musicEnabled) return;
    const ctx = getCtx();
    const t = ctx.currentTime;

    if (type === 'kick') {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.frequency.setValueAtTime(150, t);
        osc.frequency.exponentialRampToValueAtTime(0.01, t + 0.5);
        gain.gain.setValueAtTime(0.5, t);
        gain.gain.exponentialRampToValueAtTime(0.01, t + 0.5);
        osc.start(t);
        osc.stop(t + 0.5);
    } else if (type === 'snare') {
        const noise = ctx.createBufferSource();
        const buffer = ctx.createBuffer(1, ctx.sampleRate * 0.1, ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1);
        noise.buffer = buffer;
        
        const filter = ctx.createBiquadFilter();
        filter.type = 'highpass';
        filter.frequency.value = 1000;
        
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.3, t);
        gain.gain.exponentialRampToValueAtTime(0.01, t + 0.1);
        
        noise.connect(filter);
        filter.connect(gain);
        gain.connect(ctx.destination);
        noise.start(t);
    } else {
        // Hat
        const noise = ctx.createBufferSource();
        const buffer = ctx.createBuffer(1, ctx.sampleRate * 0.05, ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1);
        noise.buffer = buffer;
        
        const filter = ctx.createBiquadFilter();
        filter.type = 'highpass';
        filter.frequency.value = 5000;
        
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.1, t);
        gain.gain.exponentialRampToValueAtTime(0.01, t + 0.05);
        
        noise.connect(filter);
        filter.connect(gain);
        gain.connect(ctx.destination);
        noise.start(t);
    }
}

const playTone = (freq: number, type: OscillatorType, duration: number, vol: number = 0.1, isMusic: boolean = false) => {
    if (isMusic && !musicEnabled) return;
    if (!isMusic && !sfxEnabled) return;

    const ctx = getCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    
    gain.gain.setValueAtTime(vol, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
    
    osc.connect(gain);
    gain.connect(ctx.destination);
    
    osc.start();
    osc.stop(ctx.currentTime + duration);
};

export const playShootSound = () => {
    if (!sfxEnabled) return;
    const ctx = getCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    // Quick chirp
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(600, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(100, ctx.currentTime + 0.1);

    gain.gain.setValueAtTime(0.05, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.1);

    osc.start();
    osc.stop(ctx.currentTime + 0.1);
};

export const playEatSound = () => {
    if (!sfxEnabled) return;
    const ctx = getCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    // Low gulp/crunch
    osc.type = 'sine';
    osc.frequency.setValueAtTime(200, ctx.currentTime);
    osc.frequency.linearRampToValueAtTime(50, ctx.currentTime + 0.15);

    gain.gain.setValueAtTime(0.2, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.15);

    osc.start();
    osc.stop(ctx.currentTime + 0.15);
};

export const playEnemyHitSound = () => {
    playTone(150, 'square', 0.05, 0.03);
};

export const playEnemyDeathSound = () => {
    playTone(100, 'sawtooth', 0.1, 0.04);
};

export const playPlayerDamageSound = () => {
    if (!sfxEnabled) return;
    const ctx = getCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    // Low jarring buzz
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(150, ctx.currentTime);
    osc.frequency.linearRampToValueAtTime(50, ctx.currentTime + 0.2);

    gain.gain.setValueAtTime(0.1, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.2);

    osc.start();
    osc.stop(ctx.currentTime + 0.2);
};

export const playLevelUpSound = () => {
    if (!sfxEnabled) return;
    const ctx = getCtx();
    const now = ctx.currentTime;
    // Happy major arpeggio
    [523.25, 659.25, 783.99, 1046.50].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.connect(gain);
        gain.connect(ctx.destination);
        
        osc.type = 'square';
        osc.frequency.value = freq;
        
        gain.gain.setValueAtTime(0.05, now + i * 0.1);
        gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.1 + 0.2);
        
        osc.start(now + i * 0.1);
        osc.stop(now + i * 0.1 + 0.2);
    });
};

export const playXpSound = () => {
    playTone(880, 'sine', 0.05, 0.02);
};

export const playHealSound = () => {
    if (!sfxEnabled) return;
    const ctx = getCtx();
    const now = ctx.currentTime;
    // Rising gentle sine waves
    [440, 554, 659].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.connect(gain);
        gain.connect(ctx.destination);
        
        osc.type = 'sine';
        osc.frequency.value = freq;
        
        gain.gain.setValueAtTime(0.1, now + i * 0.1);
        gain.gain.linearRampToValueAtTime(0, now + i * 0.1 + 0.3);
        
        osc.start(now + i * 0.1);
        osc.stop(now + i * 0.1 + 0.3);
    });
};

export const playGameOverSound = () => {
    if (!sfxEnabled) return;
    const ctx = getCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    
    // Sad descending slide
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(200, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(10, ctx.currentTime + 1.5);
    
    gain.gain.setValueAtTime(0.2, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(0, ctx.currentTime + 1.5);
    
    osc.start();
    osc.stop(ctx.currentTime + 1.5);
};

export const playDashSound = () => {
    if (!sfxEnabled) return;
    const ctx = getCtx();
    // Filtered noise "woosh"
    const bufferSize = ctx.sampleRate * 0.2; // 0.2 seconds
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    
    for (let i = 0; i < bufferSize; i++) {
        data[i] = Math.random() * 2 - 1;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(200, ctx.currentTime);
    filter.frequency.linearRampToValueAtTime(1000, ctx.currentTime + 0.1);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.3, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.2);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);

    noise.start();
};
