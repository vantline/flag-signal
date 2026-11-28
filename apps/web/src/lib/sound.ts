/**
 * 効果音。iOS では最初のタップまで音を鳴らせないので、
 * 最初の操作で AudioContext を作って読み込む（unlockAudio）。
 */
export type SoundName = 'correct' | 'wrong' | 'question';

const NAMES: SoundName[] = ['correct', 'wrong', 'question'];

let ctx: AudioContext | null = null;
const buffers = new Map<SoundName, AudioBuffer>();

async function load(c: AudioContext, name: SoundName) {
  try {
    const res = await fetch(`${import.meta.env.BASE_URL}sounds/${name}.mp3`);
    const buf = await c.decodeAudioData(await res.arrayBuffer());
    buffers.set(name, buf);
  } catch {
    // 音が読めなくても練習は続けられる
  }
}

export function unlockAudio() {
  if (!ctx) {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    ctx = new Ctor();
    NAMES.forEach((n) => void load(ctx!, n));
  }
  if (ctx.state === 'suspended') void ctx.resume();
}

export function playSound(name: SoundName) {
  if (!ctx) return;
  const buf = buffers.get(name);
  if (!buf) return;
  const src = ctx.createBufferSource();
  src.buffer = buf;
  src.connect(ctx.destination);
  src.start();
}

/** Android のみ。iPhone では何もしない */
export function vibrate(ms: number) {
  try {
    navigator.vibrate?.(ms);
  } catch {
    // 対応していない端末では無視
  }
}
