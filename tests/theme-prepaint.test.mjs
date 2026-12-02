import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {runInNewContext} from 'node:vm';

const page = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const bootstrap = page.match(/<script>([\s\S]*?lumi:palette[\s\S]*?)<\/script>/)[1];

function beforePaint({mode = null, palette = null, dark = false, unavailable = false} = {}) {
  const dataset = {};
  runInNewContext(bootstrap, {
    document: {documentElement: {dataset}},
    localStorage: {getItem(key) {
      if (unavailable) throw Error('Storage disabled');
      return key === 'lumi:theme' ? mode : palette;
    }},
    matchMedia: () => ({matches: dark}),
  });
  return dataset;
}

test('palette and mode are restored before the stylesheets load', () => {
  assert.ok(page.indexOf('lumi:palette') < page.indexOf('<link rel="stylesheet"'));
  for (const palette of ['lava', 'deep-forest', 'ink-midnight', 'retro-terminal']) {
    assert.deepEqual(beforePaint({mode:'dark', palette}), {themeMode:'dark', theme:'dark', palette});
    assert.deepEqual(beforePaint({mode:'light', palette, dark:true}), {themeMode:'light', theme:'light', palette});
  }
});

test('system mode follows the color scheme without replacing the selected palette', () => {
  assert.deepEqual(beforePaint({mode:'auto', palette:'retro-terminal', dark:true}), {
    themeMode:'auto', theme:'dark', palette:'retro-terminal',
  });
  assert.deepEqual(beforePaint({mode:'auto', palette:'retro-terminal', dark:false}), {
    themeMode:'auto', theme:'light', palette:'retro-terminal',
  });
});

test('unknown or unavailable preferences fall back independently', () => {
  const defaults = {themeMode:'light', theme:'light', palette:'lava'};
  assert.deepEqual(beforePaint(), defaults);
  assert.deepEqual(beforePaint({unavailable:true}), defaults);
  assert.deepEqual(beforePaint({mode:'invalid', palette:'deep-forest'}), {...defaults, palette:'deep-forest'});
  assert.deepEqual(beforePaint({mode:'dark', palette:'invalid'}), {...defaults, themeMode:'dark', theme:'dark'});
});
