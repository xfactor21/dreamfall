import {describe,it,expect} from 'vitest';
import {getWorldTheme,worldThemeNames} from './worldThemes';

describe('WORLD.X environment themes',()=>{
 it('provides the branded default and named production themes',()=>{
  expect(getWorldTheme('Dreamfall / Wonderland').background).toBe('#0b0b14');
  expect(worldThemeNames).toContain('Dark Fantasy');
  expect(worldThemeNames).toContain('Sci-Fi');
 });
 it('falls back safely for unknown themes',()=>{
  expect(getWorldTheme('unknown')).toEqual(getWorldTheme('Dreamfall / Wonderland'));
 });
});
