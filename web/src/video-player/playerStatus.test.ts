import { describe, expect, it } from 'vitest';
import {
  isCoverVisible,
  reducePlayerStatus,
  type PlayerEvent,
  type PlayerStatus,
} from './playerStatus';

describe('reducePlayerStatus', () => {
  it.each<[PlayerStatus, PlayerEvent, PlayerStatus]>([
    ['poster', 'press', 'starting'],
    ['failed', 'press', 'starting'],
    ['starting', 'press', 'starting'],
    ['playing', 'press', 'playing'],
    ['starting', 'playing', 'playing'],
    ['poster', 'playing', 'playing'],
    ['failed', 'playing', 'playing'],
    ['starting', 'rejected', 'failed'],
    ['poster', 'rejected', 'poster'],
    ['playing', 'rejected', 'playing'],
  ])('%s + %s → %s', (status, event, expected) => {
    expect(reducePlayerStatus(status, event)).toBe(expected);
  });
});

describe('isCoverVisible', () => {
  it('закрывает видео везде, кроме «играет»', () => {
    expect(isCoverVisible('poster')).toBe(true);
    expect(isCoverVisible('starting')).toBe(true);
    expect(isCoverVisible('failed')).toBe(true);
    expect(isCoverVisible('playing')).toBe(false);
  });
});
