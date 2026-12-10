import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';
import { startBrowserSpeech } from './browserSpeech.ts';

class FakeRecognition {
  onresult: ((event: unknown) => void) | null = null;
  onerror: ((event: { error: string }) => void) | null = null;
  onend: (() => void) | null = null;
  start() {
    started.push(this);
  }
  stop() {}
  abort() {}
  hear(words: string) {
    this.onresult?.({ results: [{ isFinal: true, 0: { transcript: words } }] });
  }
}

const scope = globalThis as { SpeechRecognition?: unknown };
let started: FakeRecognition[] = [];

beforeEach(() => {
  started = [];
  scope.SpeechRecognition = FakeRecognition;
});

afterEach(() => {
  delete scope.SpeechRecognition;
});

function dictate() {
  const heard = { text: '', errors: [] as string[], ended: 0 };
  const speech = startBrowserSpeech('en-US', {
    onText: (text) => {
      heard.text = text;
    },
    onError: (code) => heard.errors.push(code),
    onEnd: () => {
      heard.ended += 1;
    },
  });
  return { heard, speech };
}

test('a recognition the browser ends after a silence listens again, so words spoken later are written', () => {
  const { heard } = dictate();
  started[0].onerror?.({ error: 'no-speech' });
  started[0].onend?.();
  assert.equal(heard.ended, 0);
  started.at(-1)!.hear('a cosy mystery');
  assert.equal(started.length, 2);
  assert.equal(heard.text, 'a cosy mystery');
});

test('the words of a recognition the browser ended stay before the next one\'s', () => {
  const { heard } = dictate();
  started[0].hear('a cosy mystery');
  started[0].onend?.();
  started[1].onend?.();
  started[2].hear(' under 300 pages');
  assert.equal(heard.text, 'a cosy mystery under 300 pages');
});

test('a recognition that was stopped or cancelled does not listen again', () => {
  for (const end of ['stop', 'cancel'] as const) {
    started = [];
    const { heard, speech } = dictate();
    speech[end]();
    started[0].onend?.();
    assert.equal(started.length, 1, end);
    assert.equal(heard.ended, 1, end);
  }
});
