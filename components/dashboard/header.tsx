"use client"

import { Menu } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet"
import { Sidebar } from "@/components/dashboard/sidebar"
import Link from "next/link"

// Phone-width top bar. On large screens the sidebar is always visible instead.
export function Header() {
  return (
    <header className="sticky top-0 z-50 w-full border-b bg-background lg:hidden">
      <div className="flex h-14 items-center px-3">
        <Sheet>
          <SheetTrigger asChild>
            <Button variant="ghost" size="icon" className="mr-2">
              <Menu className="h-5 w-5" />
              <span className="sr-only">Open menu</span>
            </Button>
          </SheetTrigger>
          <SheetContent side="left" className="w-64 p-0">
            <SheetTitle className="sr-only">Navigation menu</SheetTitle>
            <Sidebar />
          </SheetContent>
        </Sheet>
        <Link
          href="/dashboard"
          className="text-xs font-medium uppercase tracking-[0.18em] rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          MindOS
        </Link>
      </div>
    </header>
  )
}
