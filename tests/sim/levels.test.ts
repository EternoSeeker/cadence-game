import { describe, expect, it } from 'vitest';
import { levelIds, loadLevel, loadReplay, runReplay } from '../../scripts/lib';
import { LevelParseError, parseLevel } from '../../src/sim/level';

describe('level files', () => {
  const ids = levelIds();

  it('there are exactly five levels', () => {
    expect(ids.length).toBe(5);
  });

  for (const id of ids) {
    describe(id, () => {
      it('parses', () => {
        expect(() => loadLevel(id)).not.toThrow();
      });

      it('has a recorded winning replay', () => {
        expect(loadReplay(id), `tests/replays/${id}.json`).not.toBeNull();
      });

      it('the replay reaches the door without dying', () => {
        const replay = loadReplay(id);
        if (!replay) return;
        const res = runReplay(loadLevel(id), replay, { tail: 2 });
        expect(res.status, res.trace.slice(-6).join('\n')).toBe('won');
      });

      it('standing still forever is not a win (the mechanic must be engaged)', () => {
        const res = runReplay(loadLevel(id), { level: id, steps: [['', 20]] });
        expect(res.status).not.toBe('won');
      });
    });
  }
});

describe('parser', () => {
  const row = '.'.repeat(32);
  const base = (extra: string) => [extra.padEnd(32, '.'), ...Array(17).fill(row)].join('\n');
  it('rejects a level without a spawn', () => {
    expect(() => parseLevel('x', base('H.D'))).toThrow(LevelParseError);
  });
  it('rejects unknown tiles', () => {
    expect(() => parseLevel('x', base('HPDZ'))).toThrow(/unknown tile/);
  });
  it('rejects wrong row widths', () => {
    expect(() => parseLevel('x', ['HPD', ...Array(17).fill(row)].join('\n'))).toThrow(/expected 32/);
  });
});
