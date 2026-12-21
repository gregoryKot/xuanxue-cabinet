import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  HEAD_SKIP_SECONDS,
  MAX_REMEMBERED_RECORDINGS,
  MIN_REMEMBER_DURATION_SECONDS,
  TAIL_SKIP_SECONDS,
  clearPlace,
  decideMemory,
  hashRecordingKey,
  readPlace,
  savePlace,
} from './playbackMemory';

const HOUR = 3600;
const STORAGE_KEY = 'xuanxue.playerMemory';

afterEach(() => vi.restoreAllMocks());

describe('hashRecordingKey', () => {
  it('одинаковый адрес — один ключ, разные — разные; адрес в ключе не виден', () => {
    const token = '/api/public/recordings/SECRET-token-123/video';

    const key = hashRecordingKey(token);

    expect(hashRecordingKey(token)).toBe(key);
    expect(hashRecordingKey(`${token}x`)).not.toBe(key);
    expect(key).toMatch(/^[0-9a-z]{6,12}$/);
    expect(key).not.toContain('SECRET');
  });
});

describe('decideMemory', () => {
  it.each([
    ['середина длинной записи', 1390, HOUR, 'save'],
    ['самое начало', HEAD_SKIP_SECONDS - 1, HOUR, 'skip'],
    ['ровно граница начала', HEAD_SKIP_SECONDS, HOUR, 'save'],
    ['хвост — досмотрел', HOUR - TAIL_SKIP_SECONDS, HOUR, 'clear'],
    ['перед хвостом', HOUR - TAIL_SKIP_SECONDS - 1, HOUR, 'save'],
    ['короткая запись', 120, MIN_REMEMBER_DURATION_SECONDS, 'skip'],
    ['чуть длиннее порога', 100, MIN_REMEMBER_DURATION_SECONDS + 1, 'save'],
    ['длительность неизвестна', 100, Number.NaN, 'skip'],
    ['место неизвестно', Number.NaN, HOUR, 'skip'],
  ])('%s', (_name, position, duration, expected) => {
    expect(decideMemory(position, duration)).toBe(expected);
  });
});

describe('место в localStorage', () => {
  it('сохранил → нашёл; секунды округляются вниз', () => {
    savePlace('a', 1390.9, 1000);

    expect(readPlace('a')).toBe(1390);
    expect(readPlace('b')).toBeNull();
  });

  it('повторная запись заменяет прежнюю, а не копит', () => {
    savePlace('a', 100, 1000);
    savePlace('a', 200, 2000);

    expect(readPlace('a')).toBe(200);
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]')).toHaveLength(1);
  });

  it('больше 50 записей — вытесняются самые давние', () => {
    for (let i = 0; i < MAX_REMEMBERED_RECORDINGS + 1; i += 1) {
      savePlace(`k${i}`, 100 + i, 1000 + i);
    }

    expect(readPlace('k0')).toBeNull();
    expect(readPlace('k1')).toBe(101);
    expect(readPlace(`k${MAX_REMEMBERED_RECORDINGS}`)).toBe(
      100 + MAX_REMEMBERED_RECORDINGS,
    );
  });

  it('обновлённая запись становится свежей и не вытесняется первой', () => {
    for (let i = 0; i < MAX_REMEMBERED_RECORDINGS; i += 1) savePlace(`k${i}`, 100, i);
    savePlace('k0', 300, 10_000);
    savePlace('new', 100, 10_001);

    expect(readPlace('k0')).toBe(300);
    expect(readPlace('k1')).toBeNull();
  });

  it('clearPlace стирает одну запись и не трогает остальные', () => {
    savePlace('a', 100, 1);
    savePlace('b', 200, 2);

    clearPlace('a');
    clearPlace('нет такой');

    expect(readPlace('a')).toBeNull();
    expect(readPlace('b')).toBe(200);
  });

  it('битый JSON, чужая форма и мусорные записи — «ничего не помним»', () => {
    localStorage.setItem(STORAGE_KEY, '{не json');
    expect(readPlace('a')).toBeNull();
    localStorage.setItem(STORAGE_KEY, '{"a":1}');
    expect(readPlace('a')).toBeNull();
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify([{ key: 'a', position: -5, savedAt: 1 }, 7, null]),
    );
    expect(readPlace('a')).toBeNull();
    savePlace('a', 100, 1);
    expect(readPlace('a')).toBe(100);
  });

  it('хранилище недоступно или переполнено — молча без памяти', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('denied', 'SecurityError');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError');
    });

    expect(() => savePlace('a', 100, 1)).not.toThrow();
    expect(() => clearPlace('a')).not.toThrow();
    expect(readPlace('a')).toBeNull();
  });
});
