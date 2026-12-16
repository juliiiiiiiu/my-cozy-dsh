import assert from 'node:assert/strict';
import test from 'node:test';
import { layoutScene } from './layout-geometry.fixture.js';

const actions = ['cat', 'dog', 'gift', 'oven', 'pause', 'snow', 'tree'];

function openHero(s) {
  s.window.localStorage.setItem('my-cozy-dsh:room-scene','christmas');
  s.window.__show('hero');
  const editor = s.doc.createElement('textarea');
  s.card().replaceChildren(editor);
  // Switching views replaces the shell header as well as the composer.
  s.centerBox(264, 16, 1320, 868);
  s.measure(s.$('._headline_home'), 580, 264, 624, 96);
  s.measure(s.$('._titleGroup_home'), 720, 272, 360, 80);
  s.measure(s.card(), 580, 384, 624, 88);
  s.measure(editor, 596, 400, 592, 56);
  editor.focus();
  return editor;
}

function available(s) {
  return [...s.doc.querySelectorAll('button[data-snow-action]')]
    .filter(button => !button.hidden).map(button => button.dataset.snowAction).sort();
}

function action(s, name) {
  const button = s.$(`button[data-snow-action="${name}"]`);
  assert.ok(button && !button.hidden && !button.disabled, `${name} is available`);
  return button;
}

test('roomy hero: playing and pausing the cat leaves the focused composer draft alone', t => {
  const s = layoutScene(t), editor = openHero(s);
  const draft = 'Unsent notes\n  keep this spacing';
  editor.value = draft;
  let edits = 0;
  editor.addEventListener('input', () => edits++);
  s.mount();
  assert.deepEqual(available(s), actions);
  assert.equal(s.doc.activeElement, editor);

  assert.notEqual(action(s, 'cat').dataset.playing, 'true');
  action(s, 'cat').click();
  assert.equal(action(s, 'cat').dataset.playing, 'true');
  assert.equal(editor.value, draft);
  action(s, 'pause').click();
  assert.equal(action(s, 'pause').getAttribute('aria-pressed'), 'true');
  assert.equal(s.$('button[data-snow-action][data-playing="true"]'), null);
  assert.ok(s.card().contains(editor), 'the original host editor is still mounted');
  assert.equal(editor.value, draft);
  assert.equal(edits, 0, 'scene controls must not synthesize composer input');
});

test('a resident hidden dialog allows the hero; opening Settings or entering chat suppresses all actions', t => {
  const s = layoutScene(t);
  openHero(s);
  s.mount();
  assert.equal(s.$('#settings').hidden, true);
  assert.deepEqual(available(s), actions);
  s.window.__show('settings'); s.poll();
  assert.deepEqual(available(s), [], 'visible modal');
  s.$('#settings-close').click(); s.poll();
  assert.deepEqual(available(s), actions, 'dialog still mounted but hidden again');

  action(s, 'cat').click();
  assert.equal(action(s, 'cat').dataset.playing, 'true');
  s.window.__show('chat');
  s.measure(s.card(), 580, 722, 624, 128); s.poll();
  assert.deepEqual(available(s), [], 'active chat');
  openHero(s); s.poll();
  assert.deepEqual(available(s), actions);
  assert.notEqual(action(s, 'cat').dataset.playing, 'true', 'new hero must not replay a previous interaction');
});

test('typing 橘猫 triggers the cat without rewriting the composer text', t => {
  const s = layoutScene(t), editor = openHero(s);
  s.mount();
  t.mock.timers.enable({ apis: ['setTimeout'] });
  function type(text, elapsed) {
    editor.value = text;
    editor.dispatchEvent(new s.window.Event('input', { bubbles: true }));
    s.advance(elapsed);
    t.mock.timers.tick(elapsed);
    assert.equal(editor.value, text);
  }
  type('橘', 679);
  assert.notEqual(action(s, 'cat').dataset.playing, 'true');
  type('橘猫', 680);
  assert.equal(action(s, 'cat').dataset.playing, 'true');
  type('橘猫和奶牛猫', 680);
  assert.equal(action(s, 'gift').dataset.playing, 'true');
  type('橘猫和奶牛猫在看雪', 680);
  assert.equal(action(s, 'snow').dataset.playing, 'true');
  type('street location', 680);
  assert.equal(action(s, 'dog').dataset.playing, 'true');
  assert.equal(action(s, 'tree').dataset.playing, undefined);
  assert.equal(s.doc.activeElement, editor);
});
