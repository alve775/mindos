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
      <div className="hidden lg:block lg:w-[272px] lg:shrink-0">
        <div className="fixed top-0 left-0 h-screen w-[272px] glass-sidebar border-r border-border/40">
          <Sidebar className="h-full" />
        </div>
      </div>

      {/* Main Content */}
      <main className="flex-1 overflow-y-auto p-4 md:p-6 lg:p-10">
        <div className="max-w-6xl mx-auto">
          {children}
        </div>
      </main>
    </div>
  )
}
