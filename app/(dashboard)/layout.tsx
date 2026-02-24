import { Header } from "@/components/dashboard/header"
import { Sidebar } from "@/components/dashboard/sidebar"

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <div className="relative flex min-h-screen flex-col lg:flex-row bg-app-gradient">
      {/* Mobile Header */}
      <Header />

      {/* Desktop Sidebar */}
      <div className="hidden border-r bg-white/60 backdrop-blur supports-[backdrop-filter]:bg-white/40 dark:bg-muted/30 lg:block lg:w-64 lg:shrink-0">
        <Sidebar className="h-full" />
      </div>

      {/* Main Content */}
      <main className="flex-1 overflow-y-auto p-4 md:p-6 lg:p-8">
        {children}
      </main>
    </div>
  )
}
