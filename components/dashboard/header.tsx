"use client"

import { Menu } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet"
import { Sidebar } from "@/components/dashboard/sidebar"

export function Header() {
  return (
    <header className="sticky top-0 z-50 w-full border-b bg-white/70 dark:bg-muted/40 backdrop-blur supports-[backdrop-filter]:bg-white/50 lg:hidden">
      <div className="container flex h-14 items-center">
        <Sheet>
          <SheetTrigger asChild>
            <Button variant="ghost" size="icon" className="mr-2">
              <Menu className="h-5 w-5" />
              <span className="sr-only">Toggle Menu</span>
            </Button>
          </SheetTrigger>
          <SheetContent side="left" className="pr-0">
            <Sidebar className="px-2" />
          </SheetContent>
        </Sheet>
        <span className="font-bold bg-gradient-to-r from-primary to-violet-500 bg-clip-text text-transparent">
          MindOS
        </span>
      </div>
    </header>
  )
}
