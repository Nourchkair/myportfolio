/*
 * Confirmed-speech gate for Nupa Live voice.
 *
 * The gate is deliberately conservative about energy-only interruptions. A
 * short click, a single 20 ms block or steady room noise must not stop Nupa.
 * Speech must persist, show some modulation and clear an adaptive floor.
 * During playback, provider voice-activity confirmation is preferred because
 * the microphone may contain Nupa's own speaker output.
 */

export const SPEECH_GATE_DEFAULTS = Object.freeze({
  blockMs: 20,
  calibrationMs: 400,
  initialNoiseFloor: 180,
  minThreshold: 500,
  noiseMultiplier: 1.6,
  noiseMargin: 120,
  maxNoiseFloor: 1600,
  calibrationAlpha: 0.12,
  idleAlpha: 0.02,
  startMs: 120,
  playbackStartMs: 320,
  playbackThresholdMultiplier: 1.5,
  noEchoThresholdMultiplier: 2.4,
  playbackStrongRatio: 1.4,
  endMs: 500,
  endRatio: 0.62,
  candidateGapMs: 180,
  candidateBelowMs: 60,
  providerGraceMs: 1500,
  providerEnergyRatio: 1.1,
  minCv: 0.1,
  noiseRejectMs: 300,
  duplicateWindowMs: 1200
});

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, Number(value) || 0));
}

export class SpeechGate {
  constructor(options = {}) {
    this.options = { ...SPEECH_GATE_DEFAULTS, ...options };
    this.reset(0);
  }

  reset(now = 0) {
    this.noiseFloor = this.options.initialNoiseFloor;
    this.state = 'idle';
    this.candidate = null;
    this.confirmed = null;
    this.calibrationUntil = 0;
    this.lastLevel = 0;
    this.lastLevelAt = 0;
    this.providerStartAt = 0;
    this.providerPending = false;
    this.providerEndAt = 0;
    this.lastInterruptionAt = 0;
    this.lastDecision = null;
    this.startedAt = now || 0;
  }

  beginSession(now = Date.now(), options = {}) {
    this.reset(now);
    this.calibrationUntil = now + clamp(options.calibrationMs ?? this.options.calibrationMs, 0, 5000);
  }

  thresholdFor({ playbackActive = false, echoCancellation = null } = {}) {
    let threshold = Math.max(
      this.options.minThreshold,
      this.noiseFloor * this.options.noiseMultiplier + this.options.noiseMargin
    );
    if (playbackActive) {
      const multiplier = echoCancellation === false
        ? this.options.noEchoThresholdMultiplier
        : this.options.playbackThresholdMultiplier;
      threshold *= multiplier;
    }
    return Math.round(threshold);
  }

  _updateNoiseFloor(level, alpha) {
    const target = clamp(level, 40, this.options.maxNoiseFloor);
    this.noiseFloor = this.noiseFloor * (1 - alpha) + target * alpha;
  }

  _learnNoise(level) {
    this.noiseFloor = Math.max(
      this.noiseFloor,
      clamp(level * 0.9, 40, this.options.maxNoiseFloor)
    );
  }

  _result(event = null, extra = {}) {
    const result = {
      state: this.state,
      event,
      threshold: this.lastThreshold,
      noiseFloor: Math.round(this.noiseFloor),
      level: Math.round(this.lastLevel),
      ...extra
    };
    this.lastDecision = result;
    return result;
  }

  _startCandidate(at, { playbackActive, providerSeeded = false }) {
    this.state = 'candidate';
    this.candidate = {
      startedAt: at,
      lastAt: at,
      blocks: 1,
      sum: this.lastLevel,
      sumSq: this.lastLevel * this.lastLevel,
      peak: this.lastLevel,
      belowMs: 0,
      playbackActive,
      providerSeeded
    };
    return this._result('candidate', {
      duringPlayback: playbackActive,
      providerSeeded
    });
  }

  _addCandidateBlock(at, level) {
    const candidate = this.candidate;
    if (!candidate) return;
    candidate.lastAt = at;
    candidate.blocks += 1;
    candidate.sum += level;
    candidate.sumSq += level * level;
    candidate.peak = Math.max(candidate.peak, level);
    candidate.belowMs = 0;
  }

  _candidateStats() {
    const candidate = this.candidate;
    if (!candidate || !candidate.blocks) return { mean: 0, cv: 0, durationMs: 0 };
    const mean = candidate.sum / candidate.blocks;
    const variance = Math.max(0, candidate.sumSq / candidate.blocks - mean * mean);
    const cv = mean > 0 ? Math.sqrt(variance) / mean : 0;
    const durationMs = candidate.lastAt - candidate.startedAt + this.options.blockMs;
    return { mean, cv, durationMs, peak: candidate.peak };
  }

  _confirm(source, at, extra = {}) {
    const candidate = this.candidate;
    const stats = this._candidateStats();
    const startedAt = candidate?.startedAt || this.providerStartAt || at;
    this.state = 'confirmed';
    this.confirmed = {
      source,
      startedAt,
      confirmedAt: at,
      latencyMs: Math.max(0, at - startedAt),
      blockedUntil: at + this.options.duplicateWindowMs,
      lastAboveAt: at,
      durationMs: stats.durationMs,
      peak: Math.round(candidate?.peak || this.lastLevel),
      blocks: candidate?.blocks || 0,
      cv: Number(stats.cv.toFixed(3)),
      duringPlayback: Boolean(candidate?.playbackActive),
      ...extra
    };
    this.candidate = null;
    this.providerPending = false;
    this.lastInterruptionAt = at;
    return this._result('confirmed', this.confirmed);
  }

  _end(at, source = 'local') {
    const confirmed = this.confirmed || {};
    this.state = 'idle';
    this.confirmed = null;
    this.providerPending = false;
    return this._result('end', {
      source,
      startedAt: confirmed.startedAt || null,
      durationMs: confirmed.startedAt ? Math.max(0, at - confirmed.startedAt) : null,
      peakLevel: confirmed.peak || Math.round(this.lastLevel),
      latencyMs: confirmed.latencyMs ?? null
    });
  }

  observe({ level, at = Date.now(), playbackActive = false, echoCancellation = null, blockMs = null } = {}) {
    if (blockMs) this.options.blockMs = clamp(blockMs, 5, 200);
    const numericLevel = Math.max(0, Number(level) || 0);
    if (this.candidate && at - this.candidate.lastAt > this.options.candidateGapMs) {
      this.candidate = null;
      this.state = 'idle';
    }
    this.lastLevel = numericLevel;
    this.lastLevelAt = at;
    this.lastThreshold = this.thresholdFor({ playbackActive, echoCancellation });

    if (at < this.calibrationUntil) {
      if (numericLevel < this.lastThreshold) this._updateNoiseFloor(numericLevel, this.options.calibrationAlpha);
      return this._result(null, { calibrated: false });
    }

    if (this.state === 'confirmed') {
      const endThreshold = this.lastThreshold * this.options.endRatio;
      if (numericLevel >= endThreshold) {
        this.confirmed.lastAboveAt = at;
      } else if (at - this.confirmed.lastAboveAt >= this.options.endMs) {
        return this._end(at, 'local');
      }
      return this._result(null, {
        confirmedSource: this.confirmed.source,
        confirmedLatencyMs: this.confirmed.latencyMs
      });
    }

    if (this.state === 'idle') {
      if (this.providerPending && at - this.providerStartAt > this.options.providerGraceMs) {
        this.providerPending = false;
      }
      const providerSeed = this.providerPending && numericLevel >= this.noiseFloor * this.options.providerEnergyRatio;
      if (numericLevel >= this.lastThreshold || providerSeed) {
        return this._startCandidate(at, { playbackActive, providerSeeded: providerSeed });
      }
      if (numericLevel < this.lastThreshold * 0.9) {
        this._updateNoiseFloor(numericLevel, this.options.idleAlpha);
      }
      return this._result(null);
    }

    // Candidate.
    if (numericLevel >= this.lastThreshold * 0.72) {
      this._addCandidateBlock(at, numericLevel);
    } else {
      this.candidate.belowMs += this.options.blockMs;
      if (this.candidate.belowMs >= this.options.candidateBelowMs) {
        this.candidate = null;
        this.state = 'idle';
        return this._result('cancelled', { reason: 'below_threshold' });
      }
    }

    const stats = this._candidateStats();
    const providerConfirmed = Boolean(
      this.providerStartAt
      && at - this.providerStartAt <= this.options.providerGraceMs
      && stats.peak >= this.noiseFloor * this.options.providerEnergyRatio
    );

    if (providerConfirmed && (stats.durationMs >= 40 || this.candidate?.providerSeeded)) {
      return this._confirm('provider', at);
    }

    if (stats.durationMs >= this.options.startMs) {
      if (stats.cv < this.options.minCv) {
        if (stats.durationMs >= this.options.noiseRejectMs) {
          this._learnNoise(stats.mean);
          this.candidate = null;
          this.state = 'idle';
          return this._result('rejected', { reason: 'steady_noise', cv: Number(stats.cv.toFixed(3)) });
        }
      } else if (!this.candidate.playbackActive) {
        return this._confirm('local', at);
      } else if (stats.durationMs >= this.options.playbackStartMs) {
        if (stats.peak >= this.lastThreshold * this.options.playbackStrongRatio) {
          return this._confirm('local_playback', at);
        }
      }
    }

    return this._result(null, {
      candidate: true,
      durationMs: stats.durationMs,
      cv: Number(stats.cv.toFixed(3))
    });
  }

  providerStart(at = Date.now()) {
    this.providerStartAt = at;
    this.providerPending = true;
    if (this.state === 'confirmed') {
      return this._result(null, { duplicate: true, confirmedSource: this.confirmed.source });
    }
    if (this.state === 'candidate' && this.candidate?.peak >= this.noiseFloor * this.options.providerEnergyRatio) {
      return this._confirm('provider', at);
    }
    return this._result(null, { pending: true });
  }

  providerEnd(at = Date.now()) {
    this.providerEndAt = at;
    this.providerPending = false;
    if (this.state === 'confirmed') return this._end(at, 'provider');
    if (this.state === 'candidate') {
      this.candidate = null;
      this.state = 'idle';
      return this._result('cancelled', { reason: 'provider_end' });
    }
    return this._result(null);
  }

  providerInterrupted(at = Date.now()) {
    if (this.state === 'confirmed') {
      return this._result(null, {
        duplicate: true,
        confirmedSource: this.confirmed.source,
        confirmedLatencyMs: this.confirmed.latencyMs
      });
    }
    if (this.state === 'candidate') {
      return this._confirm('provider_interrupted', at);
    }
    if (this.providerStartAt && at - this.providerStartAt <= this.options.providerGraceMs) {
      return this._confirm('provider_interrupted', at);
    }
    return this._result(null, { confirmed: false, reason: 'no_local_confirmation' });
  }
}
