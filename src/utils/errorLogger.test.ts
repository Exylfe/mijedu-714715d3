import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const mocks = vi.hoisted(() => ({
  insert: vi.fn(),
  getUser: vi.fn(),
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    auth: { getUser: mocks.getUser },
    from: vi.fn(() => ({ insert: mocks.insert })),
  },
}));

import { logError } from '@/utils/errorLogger';

describe('errorLogger', () => {
  beforeEach(() => {
    // Fake Date too — otherwise the simulated 30s advance doesn't move
    // Date.now() and the dedupe window never expires within a test.
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
    mocks.insert.mockReset().mockResolvedValue({ error: null });
    mocks.getUser.mockReset().mockResolvedValue({ data: { user: { id: 'u1' } }, error: null });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('batches multiple errors into a single insert with the caller user_id', async () => {
    await logError('TEST', 'first');
    await logError('TEST', 'second');

    // Nothing persisted until the flush timer fires
    expect(mocks.insert).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(1500);

    expect(mocks.insert).toHaveBeenCalledTimes(1);
    const rows = mocks.insert.mock.calls[0][0];
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ error_type: 'TEST', error_message: 'first', user_id: 'u1' });
    expect(rows[1]).toMatchObject({ error_type: 'TEST', error_message: 'second', user_id: 'u1' });
  });

  it('dedupes identical type+message errors within the window', async () => {
    await logError('STORM', 'boom');
    await logError('STORM', 'boom');
    await logError('STORM', 'boom');

    await vi.advanceTimersByTimeAsync(1500);

    expect(mocks.insert).toHaveBeenCalledTimes(1);
    expect(mocks.insert.mock.calls[0][0]).toHaveLength(1);
  });

  it('persists the same error again after the dedupe window has passed', async () => {
    await logError('WINDOW', 'boom');
    await vi.advanceTimersByTimeAsync(1500); // flush first occurrence

    await vi.advanceTimersByTimeAsync(30_000); // past the 30s window

    await logError('WINDOW', 'boom');
    await vi.advanceTimersByTimeAsync(1500); // flush second occurrence

    expect(mocks.insert).toHaveBeenCalledTimes(2);
    expect(mocks.insert.mock.calls[1][0]).toHaveLength(1);
  });

  it('caps the queue so a crash loop cannot leak memory', async () => {
    for (let i = 0; i < 60; i++) {
      await logError('BATCH', `message-${i}`);
    }

    await vi.advanceTimersByTimeAsync(1500);

    expect(mocks.insert).toHaveBeenCalledTimes(1);
    expect(mocks.insert.mock.calls[0][0]).toHaveLength(50);
  });

  it('never throws — a failed insert is best-effort', async () => {
    mocks.insert.mockRejectedValue(new Error('db down'));

    await expect(logError('FAIL', 'should not crash')).resolves.toBeUndefined();
    await vi.advanceTimersByTimeAsync(1500);
  });
});
