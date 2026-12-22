export const MAKER_CONTROLS = [
  { id: 'pitch', label: 'Tom', min: -24, max: 24, format: (v) => `${Math.round(v)} st` },
  { id: 'speed', label: 'Velocidade', min: 0.55, max: 1.8, format: (v) => `${v.toFixed(2)}×` },
  { id: 'nasal', label: 'Nasalidade', min: 0, max: 1, format: (v) => `${Math.round(v * 100)}%` },
  { id: 'breath', label: 'Sopro', min: 0, max: 1, format: (v) => `${Math.round(v * 100)}%` },
  { id: 'body', label: 'Corpo', min: 0, max: 1, format: (v) => `${Math.round(v * 100)}%` },
  { id: 'timbre', label: 'Timbre', min: -400, max: 400, format: (v) => `${Math.round(v)}` },
  { id: 'formantQ', label: 'Ressonância', min: 2, max: 18, format: (v) => `${v.toFixed(1)}` },
  { id: 'vibDepth', label: 'Vibrato', min: 0, max: 30, format: (v) => `${Math.round(v)} Hz` },
  { id: 'vibRate', label: 'Ritmo do vibrato', min: 1, max: 12, format: (v) => `${v.toFixed(1)} Hz` },
  { id: 'vowelMix', label: 'Mistura vocálica', min: 0, max: 1, format: (v) => `${Math.round(v * 100)}%` },
];

export function makerDefaults() {
  return { pitch: 0, speed: 1, nasal: 0.5, breath: 0.1, body: 0.45, timbre: 0, formantQ: 8, vibDepth: 0, vibRate: 5, vowelMix: 0.72 };
}

export function clampMakerValue(id, value) {
  const control = MAKER_CONTROLS.find((item) => item.id === id);
  return control ? Math.min(control.max, Math.max(control.min, Number(value) || 0)) : Number(value) || 0;
}


function fft(real, imag) {
  const n = real.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { [real[i], real[j]] = [real[j], real[i]]; [imag[i], imag[j]] = [imag[j], imag[i]]; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const angle = -2 * Math.PI / len, wr0 = Math.cos(angle), wi0 = Math.sin(angle);
    for (let i = 0; i < n; i += len) {
      let wr = 1, wi = 0;
      for (let j = 0; j < len / 2; j++) {
        const even = i + j, odd = even + len / 2;
        const tr = wr * real[odd] - wi * imag[odd], ti = wr * imag[odd] + wi * real[odd];
        real[odd] = real[even] - tr; imag[odd] = imag[even] - ti;
        real[even] += tr; imag[even] += ti;
        [wr, wi] = [wr * wr0 - wi * wi0, wr * wi0 + wi * wr0];
      }
    }
  }
}

export function analyzeFormants(audio) {
  const samples = audio.getChannelData(0), size = 2048, half = size / 2;
  if (samples.length < size || !audio.sampleRate) return null;
  const count = Math.min(24, Math.max(1, Math.floor(samples.length / (size * 4))));
  const totals = [0, 0, 0], found = [0, 0, 0];
  const bands = [[250, 1050], [750, 2900], [1700, 4000]];
  for (let frame = 0; frame < count; frame++) {
    const start = Math.floor((samples.length - size) * (frame + 0.5) / count), real = new Float64Array(size), imag = new Float64Array(size);
    let energy = 0;
    for (let i = 0; i < size; i++) {
      const value = samples[start + i]; energy += value * value;
      real[i] = value * (0.54 - 0.46 * Math.cos(2 * Math.PI * i / (size - 1)));
    }
    if (energy / size < 0.000008) continue;
    fft(real, imag);
    const mag = new Float64Array(half);
    for (let i = 1; i < half; i++) mag[i] = Math.hypot(real[i], imag[i]);
    const smooth = new Float64Array(half);
    for (let i = 3; i < half - 3; i++) smooth[i] = (mag[i - 3] + 2 * mag[i - 2] + 3 * mag[i - 1] + 4 * mag[i] + 3 * mag[i + 1] + 2 * mag[i + 2] + mag[i + 3]) / 16;
    bands.forEach(([low, high], idx) => {
      const lo = Math.max(3, Math.ceil(low * size / audio.sampleRate)), hi = Math.min(half - 3, Math.floor(high * size / audio.sampleRate));
      let peak = 0, peakMag = 0;
      for (let bin = lo; bin <= hi; bin++) if (smooth[bin] > peakMag) { peak = bin; peakMag = smooth[bin]; }
      if (peakMag > 0) { totals[idx] += peak * audio.sampleRate / size; found[idx]++; }
    });
  }
  if (found.some((n) => !n)) return null;
  return totals.map((sum, i) => sum / found[i]);
}

export function vocodeSpeech(modulator, carrierBuffer, sampleRate, mixAmount = 1) {
  if (!modulator?.length || !carrierBuffer?.length || !sampleRate) return modulator;
  const carrierChannels = Array.from({ length: carrierBuffer.numberOfChannels }, (_, i) => carrierBuffer.getChannelData(i));
  const sourceRate = carrierBuffer.sampleRate;
  if (!carrierBuffer.length || !carrierChannels.length) return modulator;
  const mono = new Float32Array(carrierBuffer.length);
  for (let i = 0; i < mono.length; i++) for (const channel of carrierChannels) mono[i] += channel[i] / carrierChannels.length;
  const block = Math.max(1, Math.floor(sourceRate * 0.02)), levels = [];
  for (let start = 0; start < mono.length; start += block) {
    let energy = 0, end = Math.min(mono.length, start + block);
    for (let i = start; i < end; i++) energy += mono[i] * mono[i];
    levels.push(Math.sqrt(energy / Math.max(1, end - start)));
  }
  const maxLevel = levels.reduce((maximum, level) => Math.max(maximum, level), 0), threshold = Math.max(0.002, maxLevel * 0.06);
  const first = levels.findIndex((level) => level >= threshold);
  let last = levels.length - 1;
  while (last >= 0 && levels[last] < threshold) last--;
  if (first < 0 || last < first) return modulator;
  const padding = Math.floor(sourceRate * 0.04), sourceStart = Math.max(0, first * block - padding), sourceEnd = Math.min(mono.length, (last + 1) * block + padding);
  const source = mono.subarray(sourceStart, sourceEnd), sourceLength = source.length;
  if (!sourceLength) return modulator;
  let sourceEnergy = 0;
  for (const sample of source) sourceEnergy += sample * sample;
  const sourceRms = Math.sqrt(sourceEnergy / sourceLength), sourceGain = sourceRms > 0 ? Math.min(10, 0.16 / sourceRms) : 1;
  const carrier = new Float32Array(modulator.length);
  const fadeSamples = Math.min(Math.floor(sourceLength / 3), Math.max(1, Math.floor(sourceRate * 0.045)));
  for (let i = 0; i < carrier.length; i++) {
    const sourcePos = (i * sourceRate / sampleRate) % sourceLength;
    const idx = Math.floor(sourcePos), frac = sourcePos - idx, next = (idx + 1) % sourceLength;
    let value = source[idx] * (1 - frac) + source[next] * frac;
    if (sourceLength > fadeSamples && idx >= sourceLength - fadeSamples) {
      const blend = (idx - (sourceLength - fadeSamples)) / fadeSamples;
      const beginning = source[Math.min(fadeSamples - 1, Math.floor(blend * fadeSamples))];
      value = value * (1 - blend) + beginning * blend;
    }
    carrier[i] = value * sourceGain;
  }

  const bandCount = 24, minCenter = 110, maxCenter = Math.min(8200, sampleRate * 0.4);
  const out = new Float32Array(modulator.length), attack = Math.exp(-1 / (sampleRate * 0.006)), release = Math.exp(-1 / (sampleRate * 0.045));
  for (let band = 0; band < bandCount; band++) {
    const center = minCenter * (maxCenter / minCenter) ** (band / (bandCount - 1));
    const w = 2 * Math.PI * Math.min(center, sampleRate * 0.44) / sampleRate, cos = Math.cos(w), sin = Math.sin(w);
    const alpha = sin / (2 * 1.75), a0 = 1 + alpha, b0 = alpha / a0, b2 = -alpha / a0, a1 = -2 * cos / a0, a2 = (1 - alpha) / a0;
    let mx1 = 0, mx2 = 0, my1 = 0, my2 = 0, cx1 = 0, cx2 = 0, cy1 = 0, cy2 = 0, envelope = 0, carrierEnvelope = 0, carrierLevel = 0;
    const carrierBand = new Float32Array(modulator.length), speechEnvelope = new Float32Array(modulator.length), carrierEnvelopeTrack = new Float32Array(modulator.length);
    for (let i = 0; i < modulator.length; i++) {
      const mv = b0 * (modulator[i] - mx2) - a1 * my1 - a2 * my2;
      mx2 = mx1; mx1 = modulator[i]; my2 = my1; my1 = mv;
      const cv = b0 * (carrier[i] - cx2) - a1 * cy1 - a2 * cy2;
      cx2 = cx1; cx1 = carrier[i]; cy2 = cy1; cy1 = cv;
      const abs = Math.abs(mv), coeff = abs > envelope ? attack : release;
      envelope = coeff * envelope + (1 - coeff) * abs;
      const carrierAbs = Math.abs(cv), carrierCoeff = carrierAbs > carrierEnvelope ? attack : release;
      carrierEnvelope = carrierCoeff * carrierEnvelope + (1 - carrierCoeff) * carrierAbs;
      carrierBand[i] = cv; speechEnvelope[i] = envelope; carrierEnvelopeTrack[i] = carrierEnvelope;
      carrierLevel += carrierEnvelope;
    }
    carrierLevel /= modulator.length;
    const floor = Math.max(0.00008, carrierLevel * 0.16);
    for (let i = 0; i < modulator.length; i++) {
      const carrierTone = carrierBand[i] / Math.max(floor, carrierEnvelopeTrack[i]);
      out[i] += carrierTone * speechEnvelope[i] * carrierLevel * 3.5;
    }
  }
  let outEnergy = 0, modEnergy = 0;
  for (let i = 0; i < out.length; i++) { outEnergy += out[i] * out[i]; modEnergy += modulator[i] * modulator[i]; }
  const outRms = Math.sqrt(outEnergy / out.length), targetRms = Math.sqrt(modEnergy / out.length) * 0.9;
  const gain = outRms > 0 ? Math.min(40, targetRms / outRms) : 1, limiter = Math.tanh(1.25);
  const mix = Math.max(0, Math.min(1, mixAmount));
  for (let i = 0; i < out.length; i++) out[i] = modulator[i] * (1 - mix) + (Math.tanh(out[i] * gain * 1.25) / limiter) * mix;
  return out;
}
