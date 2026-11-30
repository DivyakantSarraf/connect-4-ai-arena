import type { AIRequest, AIResponse } from '../types/ai';
import { selectAIMove } from './select-move';

/**
 * Pure request handler for the AI Web Worker.
 * Executes `selectAIMove` and wraps errors into a typed `AIResponse`.
 */
export function processAIRequest(request: AIRequest): AIResponse {
  try {
    const result = selectAIMove(request.board, request.player, request.config);
    return {
      requestId: request.requestId,
      ok: true,
      result,
    };
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Unknown AI worker error';
    return {
      requestId: request.requestId,
      ok: false,
      error: message,
    };
  }
}

// Register listener only when running inside a Worker-like global scope
if (
  typeof self !== 'undefined' &&
  typeof self.addEventListener === 'function' &&
  typeof self.postMessage === 'function'
) {
  self.addEventListener('message', (event: MessageEvent<AIRequest>) => {
    const response = processAIRequest(event.data);
    (self as unknown as { postMessage(message: AIResponse): void }).postMessage(
      response
    );
  });
}
