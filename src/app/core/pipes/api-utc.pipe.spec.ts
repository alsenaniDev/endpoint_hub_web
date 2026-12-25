import { formatDate } from '@angular/common';
import { ApiUtcPipe } from './api-utc.pipe';

describe('ApiUtcPipe', () => {
  const pipe = new ApiUtcPipe();
  it('interprets a zone-less server UTC timestamp as the same instant as a Z timestamp', () => {
    expect(pipe.transform('2026-12-25T19:41:20')).toBe('2026-12-25T19:41:20Z');
    expect(formatDate(pipe.transform('2026-12-25T19:41:20')!, 'HH:mm:ss', 'en-US', '+0300')).toBe('22:41:20');
    expect(pipe.transform('2026-12-25T19:41:20.1234567')).toBe('2026-12-25T19:41:20.1234567Z');
  });
  it('preserves zoned, calendar-only and absent values', () => {
    expect(pipe.transform('2026-12-25T22:41:20+03:00')).toBe('2026-12-25T22:41:20+03:00');
    expect(pipe.transform('2026-12-25T19:41:20Z')).toBe('2026-12-25T19:41:20Z');
    expect(pipe.transform('2026-12-25')).toBe('2026-12-25');
    expect(pipe.transform(null)).toBeNull();
  });
});
