// Keeps the frame rate steady: when pictures come late it draws fewer pixels, and
// goes back up once there is room again. A laptop chip slows itself down when it has
// little to do, so a long drawing time alone says nothing until frames are missed.
(function (root) {
  const AT = (root.AT = root.AT || {});
  const STEPS = [1, 0.88, 0.77, 0.67, 0.58];
  const LIMIT = 0.97;   // share of a frame the drawing may take
  const LATE = 0.08;    // share of pictures that may come late, if drawing is what holds them up
  const BUSY = 0.65;
  const ROOM = 0.85;    // it may go up only if the bigger picture would stay under this
  const WINDOW = 40;    // measurements per decision
  const WAIT = 4;       // calm decisions before going up again
  const middle = (list, at) => list.slice().sort((a, b) => a - b)[Math.floor((list.length - 1) * at)];

  class Governor {
    constructor() {
      Object.assign(this, { step: 0, highest: 0, costs: [], gaps: [], calm: 0, wait: WAIT });
    }

    get scale() {
      return STEPS[this.step];
    }

    // The best size this graphics setting allows.
    limit(scale) {
      this.highest = STEPS.findIndex((s) => s <= scale + 1e-6);
      this.step = this.highest;
      this.costs = [];
      this.gaps = [];
    }

    // gap: milliseconds since the last picture. cost: drawing time, if the browser tells.
    add(gap, cost) {
      if (gap > 0 && gap < 100) this.gaps.push(gap);
      if (cost !== null) this.costs.push(cost);
      if (this.gaps.length < WINDOW) return;
      const frame = Math.min(17, Math.max(4, middle(this.gaps, 0.3)));
      const late = this.gaps.filter((g) => g > frame * 1.5).length / this.gaps.length;
      if (this.costs.length >= WINDOW / 4) this._judge(middle(this.costs, 0.8), frame, late);
      else if (late > 0.3) this._down();
      this.gaps = [];
      this.costs = [];
    }

    _judge(cost, frame, late) {
      if (cost > frame * LIMIT || (late > LATE && cost > frame * BUSY)) {
        this._down();
        return;
      }
      if (this.step === this.highest) return;
      const bigger = cost * (STEPS[this.step - 1] / this.scale) ** 2;
      this.calm = bigger < frame * ROOM ? this.calm + 1 : 0;
      if (this.calm < this.wait) return;
      this.calm = 0;
      this.step--;
    }

    _down() {
      if (this.step === STEPS.length - 1) return;
      this.step++;
      this.calm = 0;
      this.wait = Math.min(24, this.wait * 2); // tried too much, so be slower to try again
    }
  }

  AT.Governor = Governor;
})(globalThis);
