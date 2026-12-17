import { describe, it, expect } from "vitest"
import {
  createSseParser,
  submitAnswerStream,
  type SseEvent,
} from "./streaming.ts"

describe("createSseParser", () => {
  it("parses events split across chunks and CRLF boundaries", () => {
    const events: SseEvent[] = []
    const parser = createSseParser((event) => events.push(event))
    parser.push('event: ack\r\ndata: {"answerId":"a1"}\r\n\r\nevent: ev')
    parser.push('aluation\ndata: {"a":1}\n')
    parser.push("data: second line\n\n: keep-alive comment\n\n")
    parser.flush()
    expect(events).toEqual([
      { event: "ack", data: '{"answerId":"a1"}' },
      { event: "evaluation", data: '{"a":1}\nsecond line' },
    ])
  })

  it("flushes a trailing event without a final blank line", () => {
    const events: SseEvent[] = []
    const parser = createSseParser((event) => events.push(event))
    parser.push("event: done\ndata: {}")
    parser.flush()
    expect(events).toEqual([{ event: "done", data: "{}" }])
  })
})

describe("submitAnswerStream", () => {
  it("reports fallback when the streaming request throws", async () => {
    const originalFetch = global.fetch
    global.fetch = async () => {
      throw new TypeError("network down")
    }
    try {
      const result = await submitAnswerStream("/api/v1/interviews/i1/answers", {
        questionId: "q1",
        content: "a sufficiently long answer",
      })
      expect(result).toEqual({ kind: "fallback" })
    } finally {
      global.fetch = originalFetch
    }
  })

  it("returns the parsed JSON payload when the server ignores streaming", async () => {
    const originalFetch = global.fetch
    global.fetch = async () =>
      new Response(JSON.stringify({ ok: true }), {
        status: 201,
        headers: { "Content-Type": "application/json" },
      })
    try {
      const result = await submitAnswerStream("/api/v1/interviews/i1/answers", {
        questionId: "q1",
        content: "a sufficiently long answer",
      })
      expect(result).toEqual({
        kind: "json",
        status: 201,
        ok: true,
        data: { ok: true },
      })
    } finally {
      global.fetch = originalFetch
    }
  })

  it("invokes handlers in SSE order and returns streamed on done", async () => {
    const originalFetch = global.fetch
    const body =
      'event: ack\ndata: {"answer":{"id":"a1"},"progress":{"answered":1,"total":2}}\n\n' +
      'event: evaluation\ndata: {"evaluation":{"overallScore":7}}\n\n' +
      'event: next\ndata: {"nextQuestion":null,"interviewStatus":"COMPLETED","progress":{"answered":2,"total":2}}\n\n' +
      'event: done\ndata: {"nextQuestion":null,"interviewStatus":"COMPLETED","progress":{"answered":2,"total":2}}\n\n'
    global.fetch = async () => new Response(body, { status: 200, headers: { "Content-Type": "text/event-stream" } })
    try {
      const seen: string[] = []
      const result = await submitAnswerStream(
        "/api/v1/interviews/i1/answers",
        { questionId: "q1", content: "a sufficiently long answer" },
        {
          onAck: (ack) => seen.push(`ack:${ack.answer?.id}`),
          onEvaluation: (evaluation) => seen.push(`evaluation:${evaluation.overallScore}`),
          onNext: (next) => seen.push(`next:${next.interviewStatus}`),
          onDone: (done) => seen.push(`done:${done.interviewStatus}`),
        },
      )
      expect(result).toEqual({ kind: "streamed" })
      expect(seen).toEqual([
        "ack:a1",
        "evaluation:7",
        "next:COMPLETED",
        "done:COMPLETED",
      ])
    } finally {
      global.fetch = originalFetch
    }
  })
})
