// Run, stop, shoot: how soon after starting to stop does the shot leave?
(function (root) {
  const AT = (root.AT = root.AT || {});
  const { between, median } = AT.math;
  const { makeBot } = AT.world;
  const FULL_SPEED = 0.85; // share of run speed that counts as really moving
  const TOO_LATE = 0.4;    // seconds

  class StopDrill extends AT.movement.MovingDrill {
    constructor(...args) {
      super(...args);
      Object.assign(this, { early: 0, late: 0, stops: [], ran: false, stopAt: null });
      this._spawn();
    }

    _spawn() {
      this.ran = false;
      this.stopAt = null;
      this.range.bots = [makeBot(between(this.rand, -12, 12), between(this.rand, 8, 11))];
    }

    tick(dt, now) {
      const share = this.walker.share;
      if (share >= FULL_SPEED) {
        this.ran = true;
        this.stopAt = null;
      } else if (this.ran && this.stopAt === null) this.stopAt = now;
    }

    shoot(now) {
      if (this.done) return null;
      this.shots++;
      if (!this.ran) {
        this.say("Lari dulu ke samping");
        return null;
      }
      if (!this.steady) {
        this.moving++;
        this.early++;
        this.say("Kecepetan, masih gerak");
        return null;
      }
      const hit = this.range.aimedAt(this.range.bots[0]);
      if (!hit) return null;
      const took = now - this.stopAt;
      this.stops.push(took);
      if (took <= TOO_LATE) {
        this.heads++;
        this.say(`Pas, ${Math.round(took * 1000)} ms`);
      } else {
        this.late++;
        this.say(`Kelamaan, ${Math.round(took * 1000)} ms`);
      }
      this._spawn();
      return hit;
    }

    summary() {
      return { hits: this.heads, early: this.early, late: this.late, onMove: this.shots ? this.early / this.shots : 0, stop: this.stops.length ? median(this.stops) : null };
    }
  }

  AT.drills.CATALOG.counter = {
    name: "Stop cepat", about: "Lari pakai A atau D, ketuk tombol arah sebaliknya buat berhenti, langsung tembak badan atau kepala.",
    create: (range, rand) => new StopDrill(range, rand, 45), better: 1,
    value: (s) => s.hits, format: (v) => `${v} stop pas`,
    facts: (s) => [["Mulai berhenti sampai nembak", AT.drills.ms(s.stop)], ["Kecepetan", String(s.early)], ["Kelamaan", String(s.late)]],
    advice: (s) => (s.early > s.hits
      ? "Kamu klik sebelum berhenti. Lepas D, ketuk A sebentar, baru klik. Kebalikannya kalau lari ke kiri."
      : s.late > s.hits ? "Berhentinya aman, tapi nembaknya telat. Arahkan crosshair ke target waktu masih lari."
        : "Ritmenya pas. Pakai pola yang sama tiap keluar dari tembok."),
  };

  AT.counterStrafe = { StopDrill, TOO_LATE };
})(globalThis);
