import { object } from "@/lib/canvas-models";

const sampleRate = 22_050;
const instruments = ["keys", "pluck", "bass", "pad", "kick", "snare", "hat"] as const;
type Instrument = typeof instruments[number];
type Note = { instrument: Instrument; beat: number; pitch: number; beats: number; velocity: number };

export const instrumentalInstructions = [
  "根据用户给的画面、氛围或叙事写一段原创器乐。写出有呼应与变化的乐句，搭配适当的和声、律动、留白和收束，乐器取舍服从情绪。",
  "仅输出 JSON 乐谱，格式为 {bpm,bars,tracks:[{instrument,notes:[[起始拍,MIDI音高,持续拍数,力度],…]}]}。4/4 拍，1–8 小节，BPM 60–180。按用户要求的时长和速度选择小节数，默认 4 小节。",
  "音轨选用 keys、pluck、bass、pad、kick、snare、hat。每个音符都给全数值，第一拍从 0 算起，起始拍是全曲的绝对拍数，力度 0.1–1，音高 24–96。和弦用同时起奏的多个音符。鼓也按此格式。最多 7 轨、全曲最多 192 个音符，结尾不要超出小节。",
].join("\n");

function inRange(value: unknown, min: number, max: number): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= min && value <= max;
}

function readScore(text: string) {
  const invalid = () => new Error("GPT 返回的乐谱格式无效，请调整配乐要求后重试。");
  let score: Record<string, unknown>;
  try { score = object(JSON.parse(text.trim().replace(/^\x60{3}(?:json)?\s*/i, "").replace(/\s*\x60{3}$/, ""))); }
  catch { throw invalid(); }
  const { bpm, bars, tracks } = score;
  if (!inRange(bpm, 60, 180) || !inRange(bars, 1, 8) || !Number.isInteger(bars) ||
      !Array.isArray(tracks) || tracks.length > 7) throw invalid();
  const totalBeats = bars * 4;
  const notes: Note[] = [];
  let soundingBeats = 0;
  for (const track of tracks) {
    const { instrument, notes: events } = object(track);
    if (!instruments.includes(instrument as Instrument) || !Array.isArray(events) || notes.length + events.length > 192) throw invalid();
    for (const event of events) {
      if (!Array.isArray(event)) throw invalid();
      const [beat, pitch, beats, velocity = 0.75] = event;
      if (!inRange(beat, 0, totalBeats) || beat >= totalBeats || !inRange(pitch, 24, 96) || !Number.isInteger(pitch) ||
          !inRange(beats, 1 / 32, totalBeats) || !inRange(velocity, 0.01, 1)) throw invalid();
      const length = Math.min(beats, totalBeats - beat);
      soundingBeats += length;
      notes.push({ instrument: instrument as Instrument, beat, pitch, beats: length, velocity });
    }
  }
  if (!notes.length || soundingBeats > totalBeats * 10) throw invalid();
  return { notes, totalBeats, secondsPerBeat: 60 / bpm };
}

function mixNote(mix: Float32Array, note: Note, secondsPerBeat: number) {
  const { instrument, pitch, velocity } = note;
  const start = Math.round(note.beat * secondsPerBeat * sampleRate);
  const duration = note.beats * secondsPerBeat;
  const drum = instrument === "kick" || instrument === "snare" || instrument === "hat";
  const release = instrument === "pad" ? 0.23 : 0.1;
  const end = Math.min(mix.length, start + Math.ceil((drum ? Math.min(duration + release, 0.36) : duration + release) * sampleRate));
  const angularFrequency = 2 * Math.PI * 440 * 2 ** ((pitch - 69) / 12);
  let noiseState = start + pitch + 1;
  let previousNoise = 0;
  for (let sample = start; sample < end; sample++) {
    const t = (sample - start) / sampleRate;
    const phase = angularFrequency * t;
    let tone: number;
    switch (instrument) {
      case "kick":
        tone = 0.8 * Math.sin(2 * Math.PI * (48 * t + 4.5 * (1 - Math.exp(-28 * t)))) * Math.exp(-14 * t);
        break;
      case "snare":
      case "hat": {
        noiseState = (Math.imul(1664525, noiseState) + 1013904223) >>> 0;
        const noise = noiseState / 2147483648 - 1;
        tone = instrument === "hat" ? (noise - previousNoise) * 0.21 * Math.exp(-42 * t)
          : (noise * 0.5 + Math.sin(2 * Math.PI * 175 * t) * 0.22) * Math.exp(-19 * t);
        previousNoise = noise;
        break;
      }
      case "bass": tone = (Math.sin(phase) + 0.26 * Math.sin(phase * 2)) * 0.53 * Math.exp(-1.6 * t); break;
      case "pad": tone = (Math.sin(phase) + 0.5 * Math.sin(phase * 1.003) + 0.19 * Math.sin(phase * 2)) * 0.26; break;
      case "pluck": tone = (Math.sin(phase) + Math.sin(phase * 2) * 0.55 + Math.sin(phase * 3) * 0.2) * 0.55 * Math.exp(-5 * t); break;
      case "keys": tone = Math.sin(phase + 1.3 * Math.sin(phase * 2) * Math.exp(-6 * t)) * 0.75 * Math.exp(-2.1 * t); break;
    }
    const attack = Math.min(1, t / (instrument === "pad" ? 0.13 : 0.006));
    const tail = Math.min(1, Math.max(0, 1 - (t - duration) / release), (end - sample) / (0.005 * sampleRate));
    mix[sample] += tone * velocity * attack * tail;
  }
}

/** Render only score data from GPT. The model never supplies executable synthesis code. */
export function renderInstrumentalWav(text: string): Buffer {
  const { notes, totalBeats, secondsPerBeat } = readScore(text);
  const mix = new Float32Array(Math.ceil((totalBeats * secondsPerBeat + 0.25) * sampleRate));
  for (const note of notes) mixNote(mix, note, secondsPerBeat);
  let peak = 0.001;
  for (const value of mix) peak = Math.max(peak, Math.abs(value));
  const wav = Buffer.alloc(44 + mix.length * 2);
  wav.write("RIFF", 0);
  wav.writeUInt32LE(wav.length - 8, 4);
  wav.write("WAVEfmt ", 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20); // 16-bit mono PCM
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(sampleRate, 24);
  wav.writeUInt32LE(sampleRate * 2, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write("data", 36);
  wav.writeUInt32LE(mix.length * 2, 40);
  const gain = 30_000 / peak;
  for (let i = 0; i < mix.length; i++) wav.writeInt16LE(Math.round(mix[i] * gain), 44 + i * 2);
  return wav;
}
