import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  POKER_MESSAGES,
  SUPPORTED_LOCALES,
  formatErrorMessage,
  formatHandCategory,
  formatSeatAction,
  getMessages,
  normalizeLocale,
} from '../src/i18n.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

test('normalizes BCP 47 locale tags to Maka\'s 12 supported locales with fallback to en', () => {
  assert.deepEqual([...SUPPORTED_LOCALES], [
    'en', 'zh-CN', 'zh-TW', 'zh-HK', 'ja', 'ko', 'es', 'fr', 'de', 'pt-BR', 'ru', 'it',
  ]);

  assert.equal(normalizeLocale('zh-Hans'), 'zh-CN');
  assert.equal(normalizeLocale('zh-Hans-CN'), 'zh-CN');
  assert.equal(normalizeLocale('zh_SG'), 'zh-CN');
  assert.equal(normalizeLocale('zh-Hant'), 'zh-TW');
  assert.equal(normalizeLocale('zh-Hant-TW'), 'zh-TW');
  assert.equal(normalizeLocale('zh-HK'), 'zh-HK');
  assert.equal(normalizeLocale('zh-MO'), 'zh-HK');
  assert.equal(normalizeLocale('yue-Hant-HK'), 'zh-HK');
  assert.equal(normalizeLocale('ja-JP'), 'ja');
  assert.equal(normalizeLocale('ko-KR'), 'ko');
  assert.equal(normalizeLocale('pt-PT'), 'pt-BR');
  assert.equal(normalizeLocale('de-AT'), 'de');
  assert.equal(normalizeLocale('ar-SA'), 'en');
  assert.equal(normalizeLocale('unknown-XX'), 'en');
  assert.equal(normalizeLocale(''), 'en');
  assert.equal(normalizeLocale(null), 'en');
});

test('provides complete translations across all 12 locales and manifest localizations', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'maka.extension.json'), 'utf8'));
  for (const loc of SUPPORTED_LOCALES) {
    assert.ok(manifest.localizations[loc]?.displayName, `Manifest missing displayName for ${loc}`);
    assert.ok(manifest.localizations[loc]?.description, `Manifest missing description for ${loc}`);

    const msgs = POKER_MESSAGES[loc];
    assert.ok(msgs, `Missing POKER_MESSAGES for ${loc}`);
    assert.ok(msgs.fold && msgs.check && msgs.allIn && msgs.standUp);
    assert.ok(msgs.phases.preflop && msgs.phases.flop && msgs.phases.turn && msgs.phases.river && msgs.phases.showdown);
    assert.equal(Object.keys(msgs.handCategories).length, 10);

    // Deep structural key parity against English (zero missing keys in v0.2 tokenPot/controls/base).
    const assertKeysMatch = (refObj, targetObj, prefix) => {
      for (const key of Object.keys(refObj)) {
        assert.ok(
          Object.hasOwn(targetObj, key) && targetObj[key] !== undefined && targetObj[key] !== '',
          `Locale ${loc} missing key ${prefix}${key}`,
        );
        const rv = refObj[key];
        const tv = targetObj[key];
        assert.equal(typeof tv, typeof rv, `Locale ${loc} type mismatch for ${prefix}${key}`);
        if (rv && typeof rv === 'object' && !Array.isArray(rv)) {
          assertKeysMatch(rv, tv, `${prefix}${key}.`);
        }
      }
    };
    assertKeysMatch(POKER_MESSAGES.en, msgs, '');
    assert.equal(msgs.controls.taunts.length, 4, `Locale ${loc} should have 4 quick taunts`);
  }

  // Verify zh-CN & en key poker terminology and error localization.
  const zh = getMessages('zh-CN');
  const en = getMessages('en');
  assert.equal(zh.fold, '弃牌');
  assert.equal(zh.check, '过牌');
  assert.equal(zh.call('$40'), '跟注 $40');
  assert.equal(zh.raise('$120'), '加注至 $120');
  assert.equal(zh.phases.flop, '翻牌圈');
  assert.equal(formatHandCategory('royal_flush', 'zh-CN'), '皇家同花顺');
  assert.equal(formatHandCategory('full_house', 'en'), 'Full House');
  assert.equal(formatSeatAction('Raise 80', 'zh-CN'), '加注 $80');
  assert.equal(formatSeatAction('All-In BB 20', 'zh-CN'), '全下大盲 $20');
  assert.equal(formatErrorMessage('stale_turn: expected h1-s2', 'zh-CN'), zh.errors.staleTurn);
  assert.equal(formatErrorMessage('stale_turn: expected h1-s2', 'en'), en.errors.staleTurn);
});
