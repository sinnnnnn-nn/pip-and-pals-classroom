import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  initAiStudio,
  isLocalhostRequest,
  getPublicAiSettings,
  updateAiSettings,
  buildCopyableRepairPrompt,
} from '../ai-studio.mjs';

test('isLocalhostRequest allows only loopback addresses', () => {
  assert.equal(isLocalhostRequest({ socket: { remoteAddress: '127.0.0.1' } }), true);
  assert.equal(isLocalhostRequest({ socket: { remoteAddress: '::1' } }), true);
  assert.equal(isLocalhostRequest({ socket: { remoteAddress: '::ffff:127.0.0.1' } }), true);
  assert.equal(isLocalhostRequest({ socket: { remoteAddress: '192.168.1.50' } }), false);
  assert.equal(isLocalhostRequest({ socket: { remoteAddress: '10.0.0.12' } }), false);
});

test('updateAiSettings blocks remote API key changes and masks keys in public response', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pip-ai-test-'));
  try {
    initAiStudio({ dataDir: tmpDir, getZhScript: () => 'zh-HK' });

    // Remote client cannot set API key
    assert.throws(
      () => updateAiSettings({ apiKey: 'AIzaSySecretKey123456' }, { allowKeyChange: false }),
      (err) => err.status === 403 && err.code === 'LOCALHOST_ONLY',
    );

    // Localhost client can set API key, and public settings never leak the full key
    const saved = updateAiSettings(
      { provider: 'gemini', model: 'gemini-2.5-flash', apiKey: 'AIzaSySecretKey123456', dailyCallCap: 50 },
      { allowKeyChange: true },
    );
    assert.equal(saved.configured, true);
    assert.equal(saved.keySet, true);
    assert.equal(saved.keyHint, 'AIz…3456');
    assert.equal('apiKey' in saved, false);

    const pub = getPublicAiSettings({ socket: { remoteAddress: '192.168.0.10' } });
    assert.equal(pub.localhostAllowed, false);
    assert.equal('apiKey' in pub, false);
    assert.equal(pub.dailyCallCap, 50);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('buildCopyableRepairPrompt includes diagnostics and zh-HK Traditional script guidance', () => {
  const prompt = buildCopyableRepairPrompt('# Title: Demo\nQ1 [choice] Hi', [
    { severity: 'error', code: 'ANSWER_INVALID', message: 'Answer key is missing.' },
  ], 'zh-HK');
  assert.ok(prompt.includes('ANSWER_INVALID'));
  assert.ok(prompt.includes('Hong Kong Traditional Chinese'));
  assert.ok(prompt.includes('# Title: Demo'));
});
