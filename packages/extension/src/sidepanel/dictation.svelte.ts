// Dictation as Nova AI Desktop has it (its client/dictation.svelte.ts): record until stopped, then
// Nova's speech-to-text model writes it down. The desktop app's audio ducking is left out.
import { t } from '../lib/i18n/core';

/** As Nova AI Desktop: a recording stops by itself after five minutes. */
export const MAXIMUM_DICTATION_SECONDS = 300;

/** Whether this page can record from a microphone at all. */
export const canRecord = () =>
    typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined';

/** Chromium records Opus in WebM; it goes to Nova as it is. */
const recordingType = () =>
    ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'].find((type) => MediaRecorder.isTypeSupported(type)) ?? '';

let chimes: AudioContext | null = null;

/** A soft two-note blip: rising when recording starts, falling when it stops. No sound files. */
function chime(start: boolean) {
    try {
        chimes ??= new AudioContext();
        const now = chimes.currentTime;
        const notes = start ? [660, 990] : [990, 660];
        notes.forEach((frequency, index) => {
            const at = now + index * 0.08;
            const tone = chimes!.createOscillator();
            const gain = chimes!.createGain();
            tone.type = 'sine';
            tone.frequency.value = frequency;
            gain.gain.setValueAtTime(0, at);
            gain.gain.linearRampToValueAtTime(0.06, at + 0.01);
            gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.12);
            tone.connect(gain).connect(chimes!.destination);
            tone.start(at);
            tone.stop(at + 0.13);
        });
    } catch {
        // The chime is a nicety; recording works without it.
    }
}

/**
 * The side panel cannot show Chrome's microphone prompt: the request is dismissed at once. A page
 * of the extension in a tab can, and what it is given holds for the side panel too.
 */
async function microphoneState(): Promise<PermissionState | undefined> {
    try {
        return (await navigator.permissions.query({ name: 'microphone' as PermissionName })).state;
    } catch {
        return undefined;
    }
}

function askInTab() {
    void chrome.tabs.create({ url: chrome.runtime.getURL('src/microphone/index.html') });
}

/** Why the microphone could not be used, in words for the user. */
function microphoneProblem(problem: unknown) {
    const name = problem instanceof DOMException ? problem.name : '';
    if (name === 'NotAllowedError' || name === 'SecurityError') return t.panel.dictation.notAllowed;
    if (name === 'NotFoundError') return t.panel.dictation.noMicrophone;
    return t.panel.dictation.microphoneFailed(problem instanceof Error ? problem.message : String(problem));
}

/**
 * Records from the microphone until stopped, then `transcribe` turns the recording into text.
 * One recording at a time; the microphone is released as soon as the recording ends.
 */
export class Dictation {
    status = $state<'idle' | 'starting' | 'recording' | 'transcribing'>('idle');
    /** Seconds recorded so far. */
    seconds = $state(0);
    /** How loud the microphone is while recording, 0–1, for the wave. */
    level = $state(0);

    private recorder: MediaRecorder | null = null;
    private chunks: Blob[] = [];
    private timer: ReturnType<typeof setInterval> | null = null;
    private finished: ((blob: Blob | null) => void) | null = null;
    private meter: { context: AudioContext; timer: ReturnType<typeof setInterval> } | null = null;

    constructor(
        /** Turns a recording into text. */
        private readonly transcribe: (audio: Blob) => Promise<string>,
        /** Receives the text once it is ready. */
        private readonly onText: (text: string) => void,
        /** Receives what went wrong, ready to show. */
        private readonly onProblem: (message: string) => void
    ) {}

    get active() {
        return this.status !== 'idle';
    }

    async start() {
        if (this.status !== 'idle') return;
        this.status = 'starting';
        if (await microphoneState() === 'prompt') {
            this.status = 'idle';
            askInTab();
            return;
        }
        let stream: MediaStream;
        try {
            stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        } catch (problem) {
            this.status = 'idle';
            this.onProblem(microphoneProblem(problem));
            return;
        }
        // Cancelled while the microphone was starting.
        if (this.status !== 'starting') {
            for (const track of stream.getTracks()) track.stop();
            return;
        }
        const type = recordingType();
        const recorder = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
        this.recorder = recorder;
        this.chunks = [];
        recorder.ondataavailable = (event) => {
            if (event.data.size) this.chunks.push(event.data);
        };
        recorder.onstop = () => {
            for (const track of stream.getTracks()) track.stop();
            const blob = new Blob(this.chunks, { type: recorder.mimeType || type || 'audio/webm' });
            this.finished?.(blob);
        };
        recorder.start(1_000);
        this.measure(stream);
        this.seconds = 0;
        this.status = 'recording';
        chime(true);
        this.timer = setInterval(() => {
            this.seconds++;
            if (this.seconds >= MAXIMUM_DICTATION_SECONDS) void this.stop();
        }, 1_000);
    }

    /** Stops recording and turns it into text. */
    async stop() {
        const blob = await this.end();
        if (!blob) return;
        if (blob.size < 1_000 || this.seconds < 1) {
            this.status = 'idle';
            return;
        }
        this.status = 'transcribing';
        try {
            const text = await this.transcribe(blob);
            if (text) this.onText(text);
            else this.onProblem(t.panel.dictation.nothingHeard);
        } catch (problem) {
            this.onProblem(t.panel.dictation.transcribeFailed(problem instanceof Error ? problem.message : String(problem)));
        } finally {
            this.status = 'idle';
        }
    }

    /** Stops recording and throws the recording away. */
    async cancel() {
        await this.end();
        this.status = 'idle';
    }

    /** Measures the loudness about 15 times a second, only while recording. */
    private measure(stream: MediaStream) {
        try {
            const context = new AudioContext();
            const analyser = context.createAnalyser();
            analyser.fftSize = 512;
            context.createMediaStreamSource(stream).connect(analyser);
            const samples = new Float32Array(analyser.fftSize);
            const timer = setInterval(() => {
                analyser.getFloatTimeDomainData(samples);
                let sum = 0;
                for (const sample of samples) sum += sample * sample;
                this.level = Math.min(1, Math.sqrt(sum / samples.length) * 4);
            }, 66);
            this.meter = { context, timer };
        } catch {
            // The level is a nicety; recording works without it.
        }
    }

    private end(): Promise<Blob | null> {
        if (this.timer) clearInterval(this.timer);
        this.timer = null;
        if (this.status === 'recording') chime(false);
        if (this.meter) {
            clearInterval(this.meter.timer);
            void this.meter.context.close().catch(() => {});
            this.meter = null;
            this.level = 0;
        }
        const recorder = this.recorder;
        this.recorder = null;
        if (!recorder || recorder.state === 'inactive') {
            if (this.status === 'recording' || this.status === 'starting') this.status = 'idle';
            return Promise.resolve(null);
        }
        return new Promise((resolve) => {
            this.finished = (blob) => {
                this.finished = null;
                resolve(blob);
            };
            recorder.stop();
        });
    }
}
