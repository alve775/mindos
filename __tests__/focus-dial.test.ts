import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"
import { Dial } from "@/components/focus/dial"

const props = { percent: 0, time: "37:00", caption: "Focus, no task", label: "Focus" }

describe("Focus dial", () => {
  it("has a meaningful initial arc and no per-second live announcements", () => {
    const markup = renderToStaticMarkup(createElement(Dial, props))
    expect(markup).toContain('role="timer" aria-live="off"')
    expect([...markup.matchAll(/class="animate-ring-in"/g)]).toHaveLength(2)
    expect(markup).toContain("stroke-dashoffset:0;")
    expect(markup).toContain("animation-fill-mode:none")
  })

  it("uses independent gradient/filter IDs for two mounted instances", () => {
    const markup = renderToStaticMarkup(createElement("div", {}, createElement(Dial, props), createElement(Dial, props)))
    const ids = [...markup.matchAll(/id="([^"]+)"/g)].map(match => match[1])
    expect(ids).toHaveLength(4)
    expect(new Set(ids).size).toBe(4)
    for (const id of ids) expect(markup).toContain(`url(#${id})`)
  })

  it("updates the remaining arc and empties it on completion", () => {
    const half = renderToStaticMarkup(createElement(Dial, { ...props, percent: 50 }))
    expect(half).toContain(`stroke-dashoffset:${Math.PI * 88}`)
    const complete = renderToStaticMarkup(createElement(Dial, { ...props, percent: 100, time: "00:00" }))
    expect([...complete.matchAll(/opacity="0"/g)]).toHaveLength(2)
  })
})
