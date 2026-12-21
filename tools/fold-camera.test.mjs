import assert from 'node:assert/strict';
import test from 'node:test';
import { cameras, createCamera, view } from '../terrain/fold/camera.mjs';

const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-7, a + ' vs ' + b);

function rig() {
  const listeners = new Map();
  let scheduled = false;
  const canvas = {
    clientWidth: 1200,
    clientHeight: 675,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 1200, height: 675 }),
    addEventListener: (key, handler) => listeners.set(key, handler),
    setPointerCapture() {},
  };
  const ctrl = createCamera(canvas, () => {
    scheduled = true;
  });
  let now = 0;
  function step() {
    scheduled = false;
    return ctrl.update((now += 16));
  }
  function settle() {
    let result;
    for (let i = 0; i < 200; i++) {
      result = step();
      if (!scheduled) return result;
    }
    assert.fail('Damping did not settle');
  }
  function send(type, clientX, clientY, props = {}) {
    listeners.get(type)({ pointerId: 1, button: 0, clientX, clientY, preventDefault() {}, ...props });
    if (type === 'pointermove' || type === 'wheel') assert.ok(scheduled);
  }
  return { ctrl, send, settle, step };
}

test('each camera preserves the recorded center, eye and vertical lens after reset', () => {
  const { ctrl, settle } = rig();
  for (const [cam, [eye, target, fov]] of cameras.entries()) {
    ctrl.reset(cam);
    for (const aspect of [16 / 9, 3 / 4]) {
      const state = view({ ...settle(), aspect });
      state.eye.forEach((v, i) => close(v, eye[i]));
      close(state.tan, Math.tan((Math.min(77, fov * Math.max(1, 1.43 / aspect)) * Math.PI) / 360));
      const p = state.vp;
      for (const i of [0, 1])
        close(p[i] * target[0] + p[i + 4] * target[1] + p[i + 8] * target[2] + p[i + 12], 0);
    }
  }
});

test('azimuth is unbounded, pitch and dolly stop cleanly and reverse on the next input', () => {
  const { ctrl, send, settle, step } = rig();
  ctrl.reset(2);
  const start = step().view;
  send('pointerdown', 0, 0);
  send('pointermove', 2250, 4000);
  assert.ok(step().view.pitch < Math.PI / 2);
  const pole = settle();
  assert.ok(view(pole).vp.every(Number.isFinite));
  close(pole.view.pitch, Math.PI / 2);
  assert.ok(start.heading - pole.view.heading > 2 * Math.PI);
  send('pointermove', 2250, 3992);
  assert.ok(step().view.pitch < Math.PI / 2);
  send('pointerup', 2250, 3992);
  for (let i = 0; i < 10; i++) send('wheel', 0, 0, { deltaY: -600 });
  close(settle().view.distance, 0.024);
  send('wheel', 0, 0, { deltaY: 32 });
  assert.ok(step().view.distance > 0.024);
  send('dblclick');
  assert.deepEqual(step().view, start);
});

test('right drag, shift drag and a two-finger pinch pan without rotating', () => {
  for (const props of [{ button: 2 }, { shiftKey: true }]) {
    const { send, settle } = rig();
    const before = settle().view;
    send('pointerdown', 100, 100, props);
    send('pointermove', 190, 110);
    send('pointerup');
    const after = settle().view;
    assert.ok(after.x < before.x && after.y > before.y);
    close(after.heading, before.heading);
  }
  const { send, settle } = rig();
  const first = settle().view;
  send('pointerdown', 10, 20);
  send('pointerdown', 110, 20, { pointerId: 2 });
  send('pointermove', 210, 20, { pointerId: 2 });
  send('pointercancel', 210, 20, { pointerId: 2 });
  send('lostpointercapture');
  const after = settle().view;
  close(after.heading, first.heading);
  assert.ok(after.x < first.x);
  close(after.distance, first.distance / 2);
});

test('north-up overhead can pick a new pivot and never dips below displaced ground', () => {
  const { ctrl, settle, send } = rig();
  const fields = new Float32Array(64 * 64 * 4);
  for (let i = 0; i < fields.length; i += 4) fields.set([0.7, 0.15, 0.22, 0.01], i);
  ctrl.setTerrain(fields, 64);
  ctrl.overhead();
  const top = view(settle());
  close(top.right[0], 1);
  close(top.up[2], -1);
  send('pointerdown', 690, 338, { altKey: true });
  const picked = settle();
  assert.ok(picked.view.x > 0.5);
  close(picked.view.y, 0.7 * 0.147);
  ctrl.focus([0.37, 0.01, 0.42]);
  for (let i = 0; i < 9; i++) send('wheel', 0, 0, { deltaY: -1000 });
  const focus = settle();
  close(focus.view.x, 0.37);
  close(focus.view.z, 0.42);
  assert.ok(view(focus).eye[1] > (0.7 + 1.31 * 0.22 + 1.8 * 0.01) * 0.147);
});
