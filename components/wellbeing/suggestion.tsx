"use client"

import { useState } from "react"
import { ArrowUpRight, LifeBuoy, Leaf, RefreshCw } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { getSuggestions, type WellbeingInput } from "@/lib/wellbeing"

export function SupportPanelContent() {
  return (
    <>
      <div className="flex items-center gap-2 text-sm font-semibold text-muted-foreground">
        <LifeBuoy aria-hidden="true" className="size-4" /> Support resources
      </div>
      <div>
        <DialogTitle className="text-2xl font-medium leading-tight">Find support</DialogTitle>
        <DialogDescription className="mt-3 text-base leading-relaxed text-foreground">
          If you or someone else is in immediate danger, call your local emergency number now.
        </DialogDescription>
        <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
          For free, confidential support from trained listeners in your area, visit Find A Helpline.
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2 pt-1">
        <Button asChild>
          <a href="https://findahelpline.com/" target="_blank" rel="noopener noreferrer">
            Open Find A Helpline <ArrowUpRight aria-hidden="true" className="size-4" />
            <span className="sr-only">(opens in a new tab)</span>
          </a>
        </Button>
        <DialogClose asChild>
          <Button type="button" variant="outline">Close</Button>
        </DialogClose>
      </div>
    </>
  )
}

export function SupportLink() {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <button
          type="button"
          className="inline-flex min-h-11 items-center gap-1 rounded-sm text-sm font-medium text-muted-foreground underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-ring"
        >
          Find support
        </button>
      </DialogTrigger>
      <DialogContent className="max-w-[420px] gap-4 sm:p-7">
        <SupportPanelContent />
      </DialogContent>
    </Dialog>
  )
}

type SuggestionProps = { input: WellbeingInput; primary?: boolean; entryDate?: string }

// Mounted only while the dialog is open. Closing it discards the current choice.
export function SuggestionContent({ input, entryDate }: SuggestionProps) {
  const options = getSuggestions(input)
  const [index, setIndex] = useState(0)
  const suggestion = options[index % options.length]

  return (
    <>
      <div className="flex items-center gap-2 text-sm font-semibold text-[var(--calm-text)]">
        <Leaf aria-hidden="true" className="size-5" /> {entryDate ? `Entry from ${entryDate}` : "One small step"}
      </div>
      <div aria-live="polite" aria-atomic="true">
        <DialogTitle className="text-2xl font-medium leading-tight">{suggestion.title}</DialogTitle>
        <DialogDescription className="mt-2 text-base leading-relaxed text-foreground">
          {suggestion.detail}
        </DialogDescription>
        <p className="mt-5 rounded-2xl bg-muted p-4 text-sm leading-relaxed text-muted-foreground">
          <strong className="block font-semibold text-foreground">Why this?</strong>
          {suggestion.reason}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <DialogClose asChild><Button type="button">Done</Button></DialogClose>
        {options.length > 1 && (
          <Button type="button" variant="outline" onClick={() => setIndex(i => (i + 1) % options.length)}>
            <RefreshCw aria-hidden="true" /> Another idea
          </Button>
        )}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-3 border-t border-edge pt-2">
        <p className="text-xs text-muted-foreground">MindOS doesn’t monitor entries.</p>
        <SupportLink />
      </div>
    </>
  )
}

export function Suggestion({ input, primary = false, entryDate }: SuggestionProps) {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button type="button" variant={primary ? "default" : "outline"}>
          <Leaf aria-hidden="true" /> Get a suggestion
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-[460px] gap-5 sm:p-8">
        <SuggestionContent input={input} entryDate={entryDate} />
      </DialogContent>
    </Dialog>
  )
}
