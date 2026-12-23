// Pointer lock with raw (unaccelerated) movement where the browser allows it.
// Checked in Edge at 150% display scaling: movementX equals the mouse's own counts.
(function (root) {
  const AT = (root.AT = root.AT || {});

  function createPointer(element, handlers) {
    const locked = () => document.pointerLockElement === element;

    async function lock() {
      try {
        await element.requestPointerLock({ unadjustedMovement: true });
        handlers.onRaw(true);
      } catch (error) {
        if (!error || error.name !== "NotSupportedError") throw error;
        await element.requestPointerLock();
        handlers.onRaw(false);
      }
    }

    let skipFirst = false; // the first move after locking includes the cursor being re-centred
    document.addEventListener("pointerlockchange", () => {
      skipFirst = locked();
      handlers.onLock(locked());
    });
    document.addEventListener("mousemove", (e) => {
      if (!locked()) return;
      if (skipFirst) skipFirst = false;
      else handlers.onMove(e.movementX, e.movementY);
    });
    document.addEventListener("mousedown", (e) => {
      if (!locked()) return;
      if (e.button === 0) handlers.onShoot();
      if (e.button === 2) handlers.onScope();
    });
    document.addEventListener("mouseup", (e) => {
      if (e.button === 0) handlers.onRelease();
    });
    document.addEventListener("wheel", (e) => {
      if (locked() && handlers.onWheel) handlers.onWheel(Math.sign(e.deltaY));
    }, { passive: true });
    document.addEventListener("contextmenu", (e) => {
      if (locked()) e.preventDefault();
    });
    return { lock, unlock: () => document.exitPointerLock(), locked };
  }

  AT.createPointer = createPointer;
})(globalThis);
