export interface SseEvent {
  event: string
  data: string
}

/**
 * Minimal incremental Server-Sent Events parser. Handles chunks split at
 * arbitrary boundaries (including CRLF) and multi-line `data:` fields.
 */
export function createSseParser(onEvent: (_event: SseEvent) => void): {
  push: (_chunk: string) => void
  flush: () => void
} {
  let buffer = ""

  const dispatchBlock = (block: string) => {
    let eventName = "message"
    const dataLines: string[] = []
    for (const rawLine of block.split("\n")) {
      const line = rawLine.endsWith("\r") ? rawLine.slice(0, -1) : rawLine
      if (!line || line.startsWith(":")) continue
      const colon = line.indexOf(":")
      const field = colon === -1 ? line : line.slice(0, colon)
      let value = colon === -1 ? "" : line.slice(colon + 1)
      if (value.startsWith(" ")) value = value.slice(1)
      if (field === "event") eventName = value
      else if (field === "data") dataLines.push(value)
    }
    if (dataLines.length === 0 && eventName === "message") return
    onEvent({ event: eventName, data: dataLines.join("\n") })
  }

  const drain = () => {
    const separator = /\r?\n\r?\n/
    let match = separator.exec(buffer)
    while (match) {
      const block = buffer.slice(0, match.index)
      buffer = buffer.slice(match.index + match[0].length)
      dispatchBlock(block)
      match = separator.exec(buffer)
    }
  }

  return {
    push(chunk: string) {
      buffer += chunk
      drain()
    },
    flush() {
      drain()
      if (buffer.length > 0) {
        dispatchBlock(buffer)
        buffer = ""
      }
    },
  }
}

export interface StreamEvaluation {
  overallScore: number
  relevance: number
  clarity: number
  completeness: number
  structure: number
  communication: number
  technicalAccuracy?: number | null
  strengths: string[]
  weaknesses: string[]
  suggestions: string[]
  improvedAnswer: string
  justifications?: Partial<Record<string, string>> | null
}

export interface StreamQuestion {
  id: string
  content: string
  category: string
  difficulty: string
  order: number
}

export interface StreamAck {
  answer?: { id: string; questionId: string; content: string; createdAt: string }
  progress?: { answered: number; total: number }
}

export interface StreamNext {
  nextQuestion: StreamQuestion | null
  interviewStatus: string
  progress: { answered: number; total: number }
}

export interface StreamDone extends StreamNext {
  answer?: { id: string; questionId: string; content: string; createdAt: string }
  evaluation?: StreamEvaluation
}

export interface StreamHandlers {
  onAck?: (_ack: StreamAck) => void
  onEvaluation?: (_evaluation: StreamEvaluation) => void
  onNext?: (_next: StreamNext) => void
  onDone?: (_done: StreamDone) => void
}

export type SubmitAnswerResult =
  | { kind: "streamed" }
  | { kind: "error"; code: string; message: string; answerId: string | null }
  | { kind: "dropped"; answerId: string | null; evaluationReceived: boolean }
  | { kind: "json"; status: number; ok: boolean; data: unknown }
  | { kind: "fallback" }

function safeJsonParse(value: string): unknown {
  try {
    return JSON.parse(value) as unknown
  } catch {
    return null
  }
}

/**
 * Submits an answer with `?stream=1` and consumes the SSE response.
 *
 * - If the request fails before a response arrives, returns `fallback` so the
 *   caller can retry with the non-streaming endpoint.
 * - If the server answers with plain JSON (streaming unsupported or ignored),
 *   returns `json` with the parsed body so the caller can apply it directly.
 * - If the stream ends or errors before `done`, returns `dropped` with the
 *   saved answer id from `ack` (if any).
 */
export async function submitAnswerStream(
  url: string,
  payload: { questionId: string; content: string },
  handlers: StreamHandlers = {},
): Promise<SubmitAnswerResult> {
  let res: Response
  try {
    res = await fetch(`${url}?stream=1`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "text/event-stream",
      },
      body: JSON.stringify(payload),
    })
  } catch {
    return { kind: "fallback" }
  }

  const contentType = res.headers.get("content-type") ?? ""
  if (!contentType.includes("text/event-stream")) {
    let data: unknown = null
    try {
      data = await res.json()
    } catch {
      data = null
    }
    return { kind: "json", status: res.status, ok: res.ok, data }
  }

  if (!res.body) {
    return { kind: "dropped", answerId: null, evaluationReceived: false }
  }

  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  const state: {
    answerId: string | null
    evaluationReceived: boolean
    done: boolean
    error: { code: string; message: string } | null
  } = {
    answerId: null,
    evaluationReceived: false,
    done: false,
    error: null,
  }

  const parser = createSseParser(({ event, data }) => {
    const parsed = safeJsonParse(data)
    if (parsed === null || typeof parsed !== "object") return
    switch (event) {
      case "ack": {
        const ack = parsed as StreamAck
        if (typeof ack.answer?.id === "string") state.answerId = ack.answer.id
        handlers.onAck?.(ack)
        break
      }
      case "evaluation": {
        const body = parsed as { evaluation?: StreamEvaluation }
        if (body.evaluation) {
          state.evaluationReceived = true
          handlers.onEvaluation?.(body.evaluation)
        }
        break
      }
      case "next": {
        handlers.onNext?.(parsed as StreamNext)
        break
      }
      case "done": {
        state.done = true
        handlers.onDone?.(parsed as StreamDone)
        break
      }
      case "error": {
        const body = parsed as {
          code?: string
          message?: string
          answerId?: string
        }
        if (typeof body.answerId === "string") state.answerId = body.answerId
        state.error = {
          code: typeof body.code === "string" ? body.code : "STREAM_ERROR",
          message:
            typeof body.message === "string"
              ? body.message
              : "Evaluation failed. Your answer is saved — retry the evaluation.",
        }
        break
      }
    }
  })

  try {
    for (;;) {
      const chunk = await reader.read()
      if (chunk.done) break
      parser.push(decoder.decode(chunk.value, { stream: true }))
    }
    parser.push(decoder.decode())
    parser.flush()
  } catch {
    // Dropped connection: fall through and report what we observed.
  }

  if (state.done) return { kind: "streamed" }
  if (state.error) {
    return {
      kind: "error",
      code: state.error.code,
      message: state.error.message,
      answerId: state.answerId,
    }
  }
  return {
    kind: "dropped",
    answerId: state.answerId,
    evaluationReceived: state.evaluationReceived,
  }
}
