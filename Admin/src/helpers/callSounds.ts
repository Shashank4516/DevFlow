/**
 * The sounds of a call, made in the browser, so there is no audio file to load.
 * Browsers keep a page silent until it has been clicked once; until then these do nothing.
 */

type Note = [hz: number, at: number, seconds: number];

/** One ring, in seconds from its start. Repeats every RING_EVERY. */
const RING: Note[] = [
  [659.25, 0, 0.5],
  [830.61, 0.14, 0.5],
  [987.77, 0.28, 0.9],
  [830.61, 0.7, 0.5],
  [987.77, 0.84, 0.5],
  [1318.51, 0.98, 1.1],
];
/** The dots on the incoming call card ripple at the same pace (_incoming-call.scss). */
const RING_EVERY_MS = 2600;
const ACCEPTED: Note[] = [
  [659.25, 0, 0.25],
  [987.77, 0.1, 0.5],
];
const DECLINED: Note[] = [
  [493.88, 0, 0.25],
  [329.63, 0.12, 0.45],
];

let context: AudioContext | null = null;

const getContext = () => {
  if (!context && typeof AudioContext !== "undefined") context = new AudioContext();
  return context;
};

/** Plays the notes into one volume control, and returns it so that they can be cut short. */
const play = (notes: Note[], volume: number) => {
  const audio = getContext();
  // While suspended the clock stands still, and every ring would pile up at the same moment.
  if (!audio || audio.state !== "running") return null;
  const output = audio.createGain();
  output.gain.value = volume;
  output.connect(audio.destination);
  notes.forEach(([hz, at, seconds]) => {
    // A soft bell: the note, and a quieter one an octave up that fades sooner.
    [
      { pitch: hz, loudness: 1, lasts: seconds },
      { pitch: hz * 2, loudness: 0.25, lasts: seconds * 0.5 },
    ].forEach(({ pitch, loudness, lasts }) => {
      const start = audio.currentTime + at;
      const tone = audio.createOscillator();
      const fade = audio.createGain();
      tone.frequency.value = pitch;
      fade.gain.setValueAtTime(0.0001, start);
      fade.gain.exponentialRampToValueAtTime(loudness, start + 0.012);
      fade.gain.exponentialRampToValueAtTime(0.0001, start + lasts);
      tone.connect(fade).connect(output);
      tone.start(start);
      tone.stop(start + lasts + 0.02);
    });
  });
  return output;
};

/** Rings until the returned function is called. */
export const startRingtone = () => {
  const audio = getContext();
  if (!audio) return () => {};
  let isStopped = false;
  let ringing: GainNode | null = null;
  let timer = 0;

  const ring = () => {
    window.clearInterval(timer);
    const next = () => {
      ringing = play(RING, 0.16);
    };
    next();
    timer = window.setInterval(next, RING_EVERY_MS);
  };
  const start = () =>
    audio
      .resume()
      .then(() => {
        if (!isStopped) ring();
      })
      .catch(() => {});

  // If the page may not make a sound yet, the first click or key anywhere lets it.
  const unlock = () => {
    if (audio.state !== "running") void audio.resume();
  };
  window.addEventListener("pointerdown", unlock);
  window.addEventListener("keydown", unlock);
  void start();

  return () => {
    isStopped = true;
    window.clearInterval(timer);
    window.removeEventListener("pointerdown", unlock);
    window.removeEventListener("keydown", unlock);
    ringing?.gain.setTargetAtTime(0, audio.currentTime, 0.03);
  };
};

export const playCallSound = (kind: "accepted" | "declined") => {
  play(kind === "accepted" ? ACCEPTED : DECLINED, 0.14);
};
