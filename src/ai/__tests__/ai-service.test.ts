import { describe, expect, it, vi } from 'vitest';
import { createBoard } from '../../engine/board';
import {
  AICancelledError,
  AIConfigError,
  type AIRequest,
  type AIResponse,
} from '../../types/ai';
import { AIService } from '../ai-service';
import { processAIRequest } from '../ai-worker';
import { createAIConfig } from '../config';

class MockWorker {
  onmessage: ((event: MessageEvent<AIResponse>) => void) | null = null;
  onerror: ((event: ErrorEvent) => void) | null = null;
  onmessageerror: ((event: MessageEvent) => void) | null = null;
  posted: AIRequest[] = [];
  terminated = false;

  postMessage = vi.fn((data: AIRequest) => {
    this.posted.push(data);
  });

  terminate = vi.fn(() => {
    this.terminated = true;
  });

  emitMessage(data: AIResponse): void {
    this.onmessage?.({ data } as MessageEvent<AIResponse>);
  }

  emitError(message: string): void {
    this.onerror?.({ message } as ErrorEvent);
  }
}

describe('AI Worker handler (processAIRequest)', () => {
  it('processes a valid AIRequest and returns ok: true with matching requestId', () => {
    const board = createBoard();
    const config = createAIConfig({ algorithm: 'greedy' });
    const response = processAIRequest({
      requestId: 'req-1',
      board,
      player: 1,
      config,
    });

    expect(response.requestId).toBe('req-1');
    expect(response.ok).toBe(true);
    if (response.ok) {
      expect(response.result.column).toBe(3);
    }
  });

  it('catches errors on terminal boards and returns ok: false without crashing', () => {
    const wonBoard = createBoard();
    wonBoard[5][0] = 1;
    wonBoard[5][1] = 1;
    wonBoard[5][2] = 1;
    wonBoard[5][3] = 1;

    const response = processAIRequest({
      requestId: 'req-err',
      board: wonBoard,
      player: 2,
      config: createAIConfig({ algorithm: 'alpha-beta', maxDepth: 2 }),
    });

    expect(response.requestId).toBe('req-err');
    expect(response.ok).toBe(false);
    if (!response.ok) {
      expect(response.error.toLowerCase()).toContain('winner');
    }
  });
});

describe('AIService (with mocked Worker)', () => {
  it('correlates multiple pending requests out-of-order by requestId', async () => {
    const workers: MockWorker[] = [];
    const service = new AIService(() => {
      const w = new MockWorker();
      workers.push(w);
      return w as unknown as Worker;
    });

    const board = createBoard();
    const config = createAIConfig({ algorithm: 'greedy' });

    const h1 = service.requestMoveWithHandle(board, 1, config);
    const h2 = service.requestMoveWithHandle(board, 2, config);

    expect(workers).toHaveLength(1);
    expect(service.getPendingCount()).toBe(2);

    const w = workers[0];
    // Respond to request 2 before request 1
    w.emitMessage(processAIRequest(w.posted[1]));
    w.emitMessage(processAIRequest(w.posted[0]));

    const [res1, res2] = await Promise.all([h1.promise, h2.promise]);
    expect(res1.column).toBe(3);
    expect(res2.column).toBe(3);
    expect(service.getPendingCount()).toBe(0);
  });

  it('rejects pending promise when worker returns ok: false', async () => {
    const workers: MockWorker[] = [];
    const service = new AIService(() => {
      const w = new MockWorker();
      workers.push(w);
      return w as unknown as Worker;
    });

    const promise = service.requestMove(
      createBoard(),
      1,
      createAIConfig({ algorithm: 'greedy' })
    );

    const req = workers[0].posted[0];
    workers[0].emitMessage({
      requestId: req.requestId,
      ok: false,
      error: 'Simulated search failure',
    });

    await expect(promise).rejects.toThrow('Simulated search failure');
    expect(service.getPendingCount()).toBe(0);
  });

  it('rejects immediately on invalid AIConfig without spawning a worker', () => {
    const factory = vi.fn(() => new MockWorker() as unknown as Worker);
    const service = new AIService(factory);
    const badConfig = { ...createAIConfig(), maxDepth: 0 };

    expect(() => service.requestMove(createBoard(), 1, badConfig)).toThrow(
      AIConfigError
    );
    expect(factory).not.toHaveBeenCalled();
  });

  it('cancels a single request, terminates worker, and recreates lazily on next request', async () => {
    const workers: MockWorker[] = [];
    const service = new AIService(() => {
      const w = new MockWorker();
      workers.push(w);
      return w as unknown as Worker;
    });

    const board = createBoard();
    const config = createAIConfig({ algorithm: 'greedy' });

    const handle = service.requestMoveWithHandle(board, 1, config);
    expect(service.cancel(handle.requestId)).toBe(true);
    expect(service.cancel('non-existent-id')).toBe(false);

    await expect(handle.promise).rejects.toBeInstanceOf(AICancelledError);
    expect(workers[0].terminated).toBe(true);
    expect(service.getPendingCount()).toBe(0);

    // Next request lazily spawns a fresh worker
    const nextPromise = service.requestMove(board, 1, config);
    expect(workers).toHaveLength(2);
    workers[1].emitMessage(processAIRequest(workers[1].posted[0]));
    const result = await nextPromise;
    expect(result.column).toBe(3);
  });

  it('cancelAll() rejects all pending promises and ignores stale responses from old worker', async () => {
    const workers: MockWorker[] = [];
    const service = new AIService(() => {
      const w = new MockWorker();
      workers.push(w);
      return w as unknown as Worker;
    });

    const board = createBoard();
    const config = createAIConfig({ algorithm: 'greedy' });

    const p1 = service.requestMove(board, 1, config);
    const p2 = service.requestMove(board, 2, config);
    const oldWorker = workers[0];
    const oldOnMessage = oldWorker.onmessage;
    const oldReq = oldWorker.posted[0];

    service.cancelAll();

    await expect(p1).rejects.toBeInstanceOf(AICancelledError);
    await expect(p2).rejects.toBeInstanceOf(AICancelledError);
    expect(oldWorker.terminated).toBe(true);
    expect(service.getPendingCount()).toBe(0);

    // Even if a stale callback fires on the old worker reference, nothing crashes or resolves
    const p3 = service.requestMove(board, 1, config);
    oldOnMessage?.({ data: processAIRequest(oldReq) } as MessageEvent<AIResponse>);
    expect(service.getPendingCount()).toBe(1);

    workers[1].emitMessage(processAIRequest(workers[1].posted[0]));
    const res3 = await p3;
    expect(res3.column).toBe(3);
  });

  it('handles unexpected worker errors without leaving promises unresolved', async () => {
    const workers: MockWorker[] = [];
    const service = new AIService(() => {
      const w = new MockWorker();
      workers.push(w);
      return w as unknown as Worker;
    });

    const board = createBoard();
    const config = createAIConfig({ algorithm: 'greedy' });

    const p1 = service.requestMove(board, 1, config);
    workers[0].emitError('Worker crashed unexpectedly');

    await expect(p1).rejects.toThrow('Worker crashed unexpectedly');
    expect(workers[0].terminated).toBe(true);
    expect(service.getPendingCount()).toBe(0);

    // Subsequent request recovers cleanly with a new worker
    const p2 = service.requestMove(board, 1, config);
    expect(workers).toHaveLength(2);
    workers[1].emitMessage(processAIRequest(workers[1].posted[0]));
    await expect(p2).resolves.toMatchObject({ column: 3 });
  });
});
