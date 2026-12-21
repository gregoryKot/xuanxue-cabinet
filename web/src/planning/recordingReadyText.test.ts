import { describe, expect, it } from 'vitest';
import { recordingReadyText } from './recordingReadyText';

describe('recordingReadyText', () => {
  const now = Date.parse('2026-12-01T12:00:00Z');

  it('занятие началось — ученики уже видят запись', () => {
    expect(recordingReadyText('2026-12-01T12:00:00Z', now)).toContain('уже видят');
  });

  it('занятие ещё впереди — увидят, когда оно начнётся', () => {
    expect(recordingReadyText('2026-12-01T12:00:01Z', now)).toContain(
      'когда занятие начнётся',
    );
  });
});
