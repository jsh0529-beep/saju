// Original 8-bar loops and UI cues. A small lookahead keeps the groove off the UI clock.
(() => {
  'use strict';
  const chords = [
    [36, 64, 67, 71], [33, 60, 64, 67], [38, 65, 69, 72], [31, 59, 62, 65],
    [40, 62, 67, 71], [33, 60, 64, 67], [38, 65, 69, 72], [31, 59, 65, 69]
  ];
  const tunes = {
    home: [
      [76, 0, 72, 74, 0, 76, 79, 0], [0, 76, 0, 72, 69, 0, 0, 67],
      [69, 0, 72, 0, 77, 76, 0, 72], [74, 0, 0, 71, 0, 0, 67, 0],
      [71, 0, 74, 76, 0, 74, 71, 0], [72, 0, 0, 69, 0, 67, 69, 72],
      [0, 74, 0, 77, 76, 0, 72, 0], [71, 0, 74, 0, 0, 67, 0, 74]
    ],
    quiz: [
      [0, 67, 72, 0, 71, 72, 0, 76], [0, 0, 72, 69, 0, 64, 0, 67],
      [0, 69, 72, 0, 74, 72, 0, 69], [0, 67, 0, 65, 0, 62, 65, 67],
      [0, 67, 71, 0, 74, 71, 0, 76], [0, 0, 72, 69, 0, 67, 0, 64],
      [65, 0, 69, 72, 0, 69, 0, 74], [0, 71, 0, 69, 67, 0, 0, 0]
    ]
  };
  // MIDI notes, spacing, decay. Rests are zero.
  const cues = {
    tap:     [[76, 84], .035, .075],
    page:    [[69, 74], .055, .10],
    tick:    [[81], .01, .065],
    start:   [[60, 67, 72, 76, 79, 84], .063, .17],
    right:   [[72, 76, 79, 84], .06, .21],
    wrong:   [[62, 56, 50], .10, .18],
    timeout: [[72, 0, 72, 68, 60], .10, .17],
    finish:  [[60, 64, 67, 72, 0, 69, 72, 79], .11, .30],
    record:  [[67, 72, 76, 79, 0, 76, 79, 84, 0, 81, 83, 84], .09, .34]
  };

  let ctx, master, pulse, noise, music, timer, next;
  let enabled = false, interacted = false, scene = 'home', step = 0;

  function init() {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return;
    ctx = new Audio();
    // A short harmonic series gives the lead its rounded, cartridge-like tone.
    pulse = ctx.createPeriodicWave(new Float32Array(6), new Float32Array([0, 1, .28, .17, .09, .06]));
    noise = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * .1), ctx.sampleRate);
    const samples = noise.getChannelData(0);
    let last = 0;
    for (let i = 0; i < samples.length; i++) {
      const sample = Math.random() - .5;
      samples[i] = sample - last;
      last = sample;
    }
  }

  function voice(bus, time, note, length, level, shape = pulse, slide = 0) {
    const gain = ctx.createGain();
    let src;
    if (shape === noise) {
      src = ctx.createBufferSource();
      src.buffer = noise;
    } else {
      src = ctx.createOscillator();
      if (shape === pulse) src.setPeriodicWave(pulse);
      else src.type = shape;
      const hz = 440 * 2 ** ((note - 69) / 12);
      src.frequency.setValueAtTime(hz, time);
      if (slide) src.frequency.exponentialRampToValueAtTime(hz * slide, time + length * .7);
    }
    gain.gain.setValueAtTime(0, time);
    gain.gain.linearRampToValueAtTime(level, time + .005);
    gain.gain.exponentialRampToValueAtTime(.0001, time + length);
    src.connect(gain).connect(bus);
    src.start(time);
    src.stop(time + length + .01);
  }

  function schedule() {
    const fast = scene === 'quiz';
    const beat = 60 / (fast ? 122 : 102);
    next = Math.max(next, ctx.currentTime);
    while (next < ctx.currentTime + .12) {
      const bar = step >> 4;
      const i = step % 16;
      const chord = chords[bar];
      const t = next + (i % 4 === 2 ? .042 * beat : 0);
      const note = tunes[scene][bar][i / 2];
      if (note) voice(music, t, note, beat * .75, .085);
      if (i === 0 || i === 6 || i === 10 || (fast && i === 14)) {
        const bass = chord[0] + (i === 6 ? 12 : i === 10 ? 7 : 0);
        voice(music, t, bass, beat, .15, 'triangle');
      }
      if (i === 2 || i === 12) {
        for (const key of chord.slice(1)) voice(music, t, key, beat * .8, .043, 'triangle');
      }
      if (i === 0 || i === 8) voice(music, t, 48, .18, .16, 'sine', .31);
      if (i % 8 === 4) {
        voice(music, t, 55, .10, .075, 'triangle', .7);
        voice(music, t, 0, .093, .085, noise);
      } else if (i % 4 === 2) voice(music, t, 0, .048, .055, noise);
      step = (step + 1) % 128;
      next += beat / 4;
    }
  }

  function stopMusic() {
    clearInterval(timer);
    if (!music) return;
    const old = music;
    old.gain.setTargetAtTime(0, ctx.currentTime, .012);
    setTimeout(() => old.disconnect(), 90);
    music = null;
  }

  function sync() {
    if (!enabled || document.hidden) {
      stopMusic();
      if (master) {
        // Drop queued cues too, so a fanfare won't finish after unmuting.
        master.disconnect();
        master = null;
        ctx.suspend().catch(() => {});
      }
      return;
    }
    if (!ctx && !interacted && !navigator.userActivation?.hasBeenActive) return;
    if (!ctx) {
      try { init(); } catch { ctx = null; }
      if (!ctx) return;
    }
    if (ctx.state !== 'running') ctx.resume().catch(() => {});
    if (!master) {
      master = ctx.createGain();
      master.gain.value = .68;
      master.connect(ctx.destination);
    }
    if (!music && tunes[scene]) {
      music = ctx.createGain();
      music.connect(master);
      next = ctx.currentTime + (scene === 'quiz' ? .36 : .06);
      timer = setInterval(schedule, 40);
    }
  }

  function unlock(event) {
    if (!event.isTrusted) return;
    interacted = true;
    if (enabled && (!ctx || ctx.state !== 'running')) sync();
  }
  for (const event of ['pointerdown', 'keydown', 'touchend']) {
    document.addEventListener(event, unlock, { passive: true });
  }
  document.addEventListener('visibilitychange', sync);

  window.sound = {
    enable(on) {
      enabled = Boolean(on);
      sync();
    },
    scene(name) {
      if (name === scene) return;
      stopMusic();
      if (name !== 'pause' && scene !== 'pause') step = 0;
      scene = name;
      sync();
    },
    play(name) {
      if (!master || document.hidden || !cues[name]) return;
      const [notes, gap, duration] = cues[name];
      const now = ctx.currentTime;
      notes.forEach((note, i) => {
        if (!note) return;
        const t = now + i * gap;
        const last = i === notes.length - 1;
        const glide = name === 'wrong' || (name === 'timeout' && last);
        voice(master, t, note, duration, name === 'tick' ? .075 : .17, pulse, glide ? .77 : 0);
        if (last && duration > .2) voice(master, t, note - 12, duration * 1.4, .13, 'triangle');
      });
    }
  };
})();
