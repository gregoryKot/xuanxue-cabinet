import { toPublicRecordingDto } from './public-recording.mapper';

describe('toPublicRecordingDto', () => {
  it('отдаёт ровно пять полей, лишнее из входа не просачивается', () => {
    const input = {
      title: 'Запись',
      className: 'Тайцзи',
      topic: 'Тема',
      startsAt: new Date('2026-10-05T16:00:00.000Z'),
      hasPoster: true,
      // То, чего в allowlist быть не должно, даже если вызывающий передал лишнее.
      zoomLink: 'https://zoom.example/secret',
      key: 'lesson-videos/abc',
      videoId: '507f1f77bcf86cd799439011',
    };
    const dto = toPublicRecordingDto(input);
    expect(Object.keys(dto).sort()).toEqual(
      ['className', 'hasPoster', 'startsAt', 'title', 'topic'].sort(),
    );
    expect(dto).toEqual({
      title: 'Запись',
      className: 'Тайцзи',
      topic: 'Тема',
      startsAt: '2026-10-05T16:00:00.000Z',
      hasPoster: true,
    });
  });
});
