import { readChoice, readJson, readStored, removeStored, writeJson, writeStored } from './storage';

describe('safe browser storage', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('reads and writes through localStorage', () => {
    const data = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => data.set(k, v),
      removeItem: (k: string) => data.delete(k),
    });
    writeStored('a', '1');
    expect(readStored('a')).toBe('1');
    writeJson('j', { x: 2 });
    expect(readJson('j')).toEqual({ x: 2 });
    removeStored('a');
    expect(readStored('a')).toBeNull();
  });

  it('treats missing or corrupt JSON as null', () => {
    vi.stubGlobal('localStorage', { getItem: (k: string) => (k === 'bad' ? '{oops' : null) });
    expect(readJson('bad')).toBeNull();
    expect(readJson('missing')).toBeNull();
  });

  it('never throws when storage is blocked (private mode)', () => {
    const blocked = () => {
      throw new DOMException('blocked', 'SecurityError');
    };
    vi.stubGlobal('localStorage', { getItem: blocked, setItem: blocked, removeItem: blocked });
    expect(readStored('a')).toBeNull();
    expect(readJson('a')).toBeNull();
    expect(() => writeStored('a', '1')).not.toThrow();
    expect(() => writeJson('a', {})).not.toThrow();
    expect(() => removeStored('a')).not.toThrow();
    expect(readChoice('view', ['board', 'calendar'] as const, 'board')).toBe('board');
  });

  it('readChoice accepts only a known value', () => {
    const data: Record<string, string> = { good: 'calendar', odd: 'table' };
    vi.stubGlobal('localStorage', { getItem: (k: string) => data[k] ?? null });
    const views = ['board', 'calendar'] as const;
    expect(readChoice('good', views, 'board')).toBe('calendar');
    expect(readChoice('odd', views, 'board')).toBe('board');
    expect(readChoice('none', views, 'board')).toBe('board');
  });
});
