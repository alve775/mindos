import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"
import { buildWeek } from "@/lib/day-state"
import { LoadChart } from "@/components/today/load-chart"
import { SleepBars } from "@/components/today/sleep-bars"

describe("sparse Today charts", () => {
  it("splits the load line at missing days and preserves isolated zero values", () => {
    const week = buildWeek("2026-10-02", {
      "2026-09-26": 30, "2026-09-27": 40, "2026-09-29": 0,
      "2026-10-01": 50, "2026-10-02": 60,
    }, {})
    const markup = renderToStaticMarkup(createElement(LoadChart, { week }))
    const lines = [...markup.matchAll(/<path[^>]+fill="none"[^>]*>/g)]
    expect(lines).toHaveLength(2)
    expect(markup).toContain('data-load-point="2026-09-29"')
    expect(markup).toContain("2026-09-29: 0")
    expect(markup).toContain("2026-09-28: no data")
  })

  it("keeps a lone load observation visible", () => {
    const markup = renderToStaticMarkup(createElement(LoadChart, {
      week: buildWeek("2026-10-02", { "2026-09-28": 0 }, {}),
    }))
    expect(markup).toContain('data-load-point="2026-09-28"')
    expect(markup).not.toMatch(/<path[^>]+fill="none"/)
  })

  it("uses separate gradient IDs when charts share the same page", () => {
    const week = buildWeek("2026-10-02", {}, {})
    const markup = renderToStaticMarkup(createElement("div", null,
      createElement(LoadChart, { week }), createElement(LoadChart, { week })))
    const ids = [...markup.matchAll(/<linearGradient id="([^"]+)"/g)].map(match => match[1])
    expect(new Set(ids).size).toBe(2)
  })

  it("leaves missing sleep days empty while identifying zero and observed hours by date", () => {
    const markup = renderToStaticMarkup(createElement(SleepBars, {
      week: buildWeek("2026-10-02", {}, { "2026-09-29": 0, "2026-10-02": 7 }),
    }))
    expect([...markup.matchAll(/data-sleep-bar=/g)]).toHaveLength(2)
    expect(markup).not.toContain("height:4px")
    expect(markup).toContain("2026-09-28: no data")
    expect(markup).toContain("2026-09-29: 0 hours")
    expect(markup).toContain("2026-10-02: 7 hours")
  })
})
