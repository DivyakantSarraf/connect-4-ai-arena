import {
  AICancelledError,
  type AIConfig,
  type AIRequest,
  type AIResponse,
  type AIResult,
} from '../types/ai';
import type { Board, Player } from '../types/game';
import { validateAIConfig } from './config';

interface PendingRequest {
  resolve: (result: AIResult) => void;
  reject: (error: Error) => void;
  worker: Worker;
}

export interface AIRequestHandle {
  requestId: string;
  promise: Promise<AIResult>;
}

export type WorkerFactory = () => Worker;

function defaultWorkerFactory(): Worker {
  return new Worker(new URL('./ai-worker.ts', import.meta.url), {
    type: 'module',
  });
}

/**
 * Main-thread Promise-based client for the AI Web Worker.
 *
 * Cancellation terminates the active worker immediately (since synchronous search
 * blocks the worker's event loop) and lazily creates a fresh worker on the next request.
 */
export class AIService {
  private worker: Worker | null = null;
  private pending = new Map<string, PendingRequest>();
  private requestSeq = 0;
  private readonly workerFactory: WorkerFactory;

  constructor(workerFactory: WorkerFactory = defaultWorkerFactory) {
    this.workerFactory = workerFactory;
  }

  /** Submits an AI move calculation and returns a Promise resolving to `AIResult`. */
  requestMove(board: Board, player: Player, config: AIConfig): Promise<AIResult> {
    return this.requestMoveWithHandle(board, player, config).promise;
  }

  /**
   * Submits an AI move calculation and returns both the `requestId` (for `cancel`)
   * and the `promise`.
   */
  requestMoveWithHandle(
    board: Board,
    player: Player,
    config: AIConfig
  ): AIRequestHandle {
    validateAIConfig(config);

    const requestId = this.generateRequestId();
    const worker = this.ensureWorker();

    const promise = new Promise<AIResult>((resolve, reject) => {
      this.pending.set(requestId, { resolve, reject, worker });

      const payload: AIRequest = {
        requestId,
        board,
        player,
        config,
      };

      try {
        worker.postMessage(payload);
      } catch (err) {
        this.pending.delete(requestId);
        reject(
          err instanceof Error ? err : new Error('Failed to post message to AI worker')
        );
      }
    });

    return { requestId, promise };
  }

  /**
   * Cancels a pending request by `requestId`.
   * Terminates the active worker (rejecting all pending requests on that worker
   * with `AICancelledError`) so a blocked synchronous search stops immediately.
   */
  cancel(requestId: string): boolean {
    const entry = this.pending.get(requestId);
    if (!entry) {
      return false;
    }

    this.terminateWithError(new AICancelledError(`AI request ${requestId} cancelled`));
    return true;
  }

  /** Cancels all pending requests and terminates the active worker. */
  cancelAll(): void {
    this.terminateWithError(new AICancelledError('All AI requests cancelled'));
  }

  /** Terminates the active worker and rejects any pending requests. */
  terminate(): void {
    this.terminateWithError(new AICancelledError('AI service terminated'));
  }

  /** Returns the number of currently pending requests. */
  getPendingCount(): number {
    return this.pending.size;
  }

  private generateRequestId(): string {
    this.requestSeq += 1;
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return `${crypto.randomUUID()}-${this.requestSeq}`;
    }
    return `ai-req-${Date.now()}-${this.requestSeq}`;
  }

  private ensureWorker(): Worker {
    if (this.worker !== null) {
      return this.worker;
    }

    const worker = this.workerFactory();
    this.worker = worker;

    worker.onmessage = (event: MessageEvent<AIResponse>) => {
      // Ignore stale responses from previously terminated worker instances
      if (worker !== this.worker) {
        return;
      }

      const response = event.data;
      const entry = this.pending.get(response.requestId);
      if (!entry || entry.worker !== worker) {
        return;
      }

      this.pending.delete(response.requestId);
      if (response.ok) {
        entry.resolve(response.result);
      } else {
        entry.reject(new Error(response.error));
      }
    };

    worker.onerror = (event: ErrorEvent) => {
      if (worker !== this.worker) {
        return;
      }
      const message = event.message || 'Unexpected AI worker error';
      this.terminateWithError(new Error(message));
    };

    worker.onmessageerror = () => {
      if (worker !== this.worker) {
        return;
      }
      this.terminateWithError(new Error('Failed to deserialize AI worker message'));
    };

    return worker;
  }

  private terminateWithError(error: Error): void {
    const activeWorker = this.worker;
    this.worker = null;

    if (activeWorker) {
      activeWorker.onmessage = null;
      activeWorker.onerror = null;
      activeWorker.onmessageerror = null;
      activeWorker.terminate();
    }

    const entries = Array.from(this.pending.values());
    this.pending.clear();
    for (const entry of entries) {
      entry.reject(error);
    }
  }
}
