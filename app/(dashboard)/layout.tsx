import { Header } from "@/components/dashboard/header"
import { Sidebar } from "@/components/dashboard/sidebar"

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <div className="relative flex min-h-screen flex-col lg:flex-row">
      {/* Phone top bar */}
      <Header />

      {/* Desktop sidebar */}
      <div className="hidden lg:block lg:w-56 lg:shrink-0">
        <div className="fixed left-0 top-0 h-screen w-56 border-r">
          <Sidebar className="h-full" />
        </div>
      </div>

      {/* Main content: each page sets its own reading width */}
      <main className="flex-1 px-5 py-8 md:px-10 lg:px-14 lg:py-12">
        <div className="mx-auto max-w-5xl">
          {children}
        </div>
      </main>
    </div>
  )
}
