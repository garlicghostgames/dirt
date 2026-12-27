'use strict';

class RaceAudio {
  constructor(settings) {
    this.settings = settings;
    this.buffers = {};
    this.loops = {};
    this.cues = new Set();
    this.generation = 0;
    this.nextImpact = 0;
  }

  async unlock() {
    if (!this.settings.sound) return;
    try {
      if (!this.context) {
        this.context = new AudioContext();
        const limiter = this.context.createDynamicsCompressor();
        limiter.threshold.value = -12;
        limiter.knee.value = 14;
        limiter.ratio.value = 5;
        limiter.attack.value = .004;
        limiter.release.value = .16;
        this.master = this.context.createGain();
        this.master.connect(limiter);
        limiter.connect(this.context.destination);
        this.loading = this.load().catch(error => console.warn('Unable to load race audio', error));
      }
      if (this.context.state === 'suspended') await this.context.resume();
    } catch (error) {
      console.warn('Unable to start race audio', error);
    }
  }

  async load() {
    const embedded = { ...RACE_SOUNDS, low: SURFACES.motor.split(',')[1] };
    await Promise.all(Object.entries(embedded).map(async ([name, base64]) => {
      const bytes = Uint8Array.from(atob(base64), ch => ch.charCodeAt(0));
      this.buffers[name] = await this.context.decodeAudioData(bytes.buffer);
    }));
    this.loop('low', 'low');
    this.loop('power', 'power');
    this.loop('rival1', 'power', .8);
    this.loop('rival2', 'power', 2.4);
    this.loop('dirt', 'dirt');
    this.loop('music', 'music');
  }

  loop(name, clip, offset = 0) {
    const source = this.context.createBufferSource();
    source.buffer = this.buffers[clip];
    source.loop = true;
    const gain = this.context.createGain();
    gain.gain.value = 0;
    const pan = this.context.createStereoPanner();
    source.connect(gain);
    gain.connect(pan);
    pan.connect(this.master);
    source.start(0, offset);
    this.loops[name] = { source, gain, pan };
  }

  drive(name, volume, pitch = 1, pan = 0) {
    const loop = this.loops[name];
    if (!loop) return;
    const time = this.context.currentTime;
    loop.gain.gain.setTargetAtTime(volume, time, .065);
    loop.source.playbackRate.setTargetAtTime(pitch, time, .092);
    loop.pan.pan.setTargetAtTime(pan, time, .08);
  }

  update(race, input, onTrack, running, preview) {
    if (!this.context) return;
    const { sound, engine, others, music, effects } = this.settings;
    const enabled = sound && !document.hidden;
    this.master.gain.setTargetAtTime(enabled ? 1 : 0, this.context.currentTime, .025);
    const car = race.you;
    const engineLevel = enabled && (onTrack || preview) ? engine / 100 : 0;
    const speed = preview ? 14 : Math.abs(car.speed);
    const backingUp=car.speed<0;
    const throttle = onTrack && (backingUp ? input.brake : input.gas && !input.brake);
    const rpm = Dirt.clamp(speed / (backingUp ? 19 : Dirt.TOP_SPEED) + (throttle ? .15 + Math.abs(car.slip)*.1 : 0), 0, 1.14);
    const load = Dirt.smooth((rpm - .18) / .48) * (throttle ? 1 : .62);
    this.drive('low', engineLevel * (.72 - load*.54), .69+rpm*.81);
    this.drive('power', engineLevel * (.16+load*.9), .58+rpm*.69);

    const closest = onTrack ? race.cars.slice(1).map(other => {
      const gap = Dirt.mod(other.s-car.s+Dirt.LENGTH/2, Dirt.LENGTH)-Dirt.LENGTH/2;
      return { car:other, distance:Math.hypot(gap, other.d-car.d) };
    }).sort((a,b) => a.distance-b.distance) : [];
    for (let i = 0; i < 2; i++) {
      const rival = closest[i];
      const level = enabled && onTrack && rival ? 1/(1+(rival.distance/10)**1.6) : enabled && preview ? .17 : 0;
      const pitch = .57 + (rival ? rival.car.speed : 20)*.012 + i*.055;
      const pan = rival ? Dirt.clamp((rival.car.d-car.d)/9, -.8, .8) : (i ? .5 : -.5);
      this.drive('rival'+(i+1), others/100*level*.68, pitch, pan);
    }
    const dirt = Dirt.smooth((Math.abs(car.slip)-.15)/.52) * Dirt.smooth(speed/22);
    const grass = Dirt.smooth((-Dirt.W+.5-car.d)/1.8) * Dirt.smooth(speed/16);
    this.drive('dirt', enabled && running ? Math.max(dirt, grass*.9)*effects/100*.76 : 0, .83+speed*.008);

    const underCue = this.cues.size ? .53 : 1;
    const musicLevel = running ? .51 : preview ? .23 : 0;
    this.drive('music', enabled ? music/100*musicLevel*underCue : 0);
  }

  async cue(name, strength = 1) {
    if (!this.settings.sound || !this.settings.effects || !this.context) return;
    const generation = this.generation;
    await this.loading;
    if (!this.buffers[name] || generation !== this.generation || document.hidden || !this.settings.sound) return;
    const source = this.context.createBufferSource();
    const gain = this.context.createGain();
    source.buffer = this.buffers[name];
    gain.gain.value = strength*this.settings.effects/100;
    source.connect(gain);
    gain.connect(this.master);
    this.cues.add(source);
    source.onended = () => this.cues.delete(source);
    source.start();
  }

  impact(strength, raceTime) {
    if (strength < 1.25 || raceTime < this.nextImpact) return;
    this.nextImpact = raceTime + .24;
    this.cue('impact', Dirt.clamp(.22+strength*.09, .34, 1));
  }

  reset() {
    this.generation++;
    this.nextImpact = 0;
    for (const source of this.cues) source.stop();
    this.cues.clear();
  }
}
