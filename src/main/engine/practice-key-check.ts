import type { EngineChatRequest, EngineChatResponse } from '../../shared/engine'
import { keyCheckPrompt, parseKeyCheck } from '../../shared/quiz'

// Runs after a True/False question is generated, before it reaches the renderer. The checker
// sees only the statement and the same passages, never the generated key or explanation.
// Its verdict only decides whether answers count toward mastery; grading still uses the key.
export async function withKeyCheck(request: EngineChatRequest, response: EngineChatResponse,
  run: (request: EngineChatRequest) => Promise<EngineChatResponse>, signal?: AbortSignal): Promise<EngineChatResponse> {
  let statement: unknown, key: unknown
  try { ({ question: statement, correctAnswer: key } = JSON.parse(response.text)) } catch { return response }
  // An unreadable question is reported by the renderer's parser; there is nothing to check.
  if (typeof statement !== 'string' || typeof key !== 'boolean') return response
  try {
    const reply = await run({ ...request, practiceTask: 'true_false_key_check', prompt: keyCheckPrompt(statement.trim()), retrievedSources: response.sources })
    const verdict = parseKeyCheck(reply.text)
    return { ...response, keyVerification: verdict === 'not_supported' ? 'unsupported' : (verdict === 'true') === key ? 'agreed' : 'disagreed' }
  } catch (error) {
    if (signal?.aborted) throw error
    return { ...response, keyVerification: 'failed' }
  }
}
