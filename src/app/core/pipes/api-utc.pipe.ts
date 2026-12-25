import { Pipe, PipeTransform } from '@angular/core';

/**
 * Server audit timestamps are UTC. SQL DateTime values may be serialized without an offset.
 * Explicit offsets and calendar-only dates must remain intact; the DatePipe then formats locally.
 */
@Pipe({ name: 'apiUtc', standalone: true })
export class ApiUtcPipe implements PipeTransform {
  transform(value: string | null | undefined): string | null | undefined {
    if (!value) return value;
    return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?$/.test(value)
      ? value + 'Z' : value;
  }
}
