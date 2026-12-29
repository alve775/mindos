import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"
import { Dialog } from "@/components/ui/dialog"
import { SuggestionContent, SupportLink, SupportPanelContent } from "@/components/wellbeing/suggestion"

describe("Support panel and suggestion copy", () => {
  it("renders a quiet Find support trigger without duplicating the emergency warning", () => {
    const triggerMarkup = renderToStaticMarkup(createElement(SupportLink))
    expect(triggerMarkup).toContain("Find support")
    expect(triggerMarkup).not.toContain("immediate danger")

    const suggestionMarkup = renderToStaticMarkup(
      createElement(Dialog, { open: true }, createElement(SuggestionContent, { input: { tags: ["Restless"] } })),
    )
    expect(suggestionMarkup).toContain("Get a change of scene")
    expect(suggestionMarkup).toContain("Find support")
    expect(suggestionMarkup).not.toContain("immediate danger")
  })

  it("includes emergency guidance and the helpline link inside the support panel", () => {
    const panelMarkup = renderToStaticMarkup(
      createElement(Dialog, { open: true }, createElement(SupportPanelContent)),
    )
    expect(panelMarkup).toContain("If you or someone else is in immediate danger, call your local emergency number now.")
    expect(panelMarkup).toContain("https://findahelpline.com/")
  })
})
