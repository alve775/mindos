import { beforeEach, describe, expect, it, vi } from "vitest"
import { createTask } from "@/app/actions/task"

const insertSpy = vi.fn(async () => ({ error: null }))
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }))
vi.mock("@/utils/supabase/server", () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: { id: "user-1" } } }) },
    from: () => ({ insert: insertSpy }),
  }),
}))

beforeEach(() => vi.clearAllMocks())

describe("createTask", () => {
  it("accepts missing category and due_date (FormData null values)", async () => {
    const form = new FormData()
    form.append("title", "Buy milk")
    form.append("priority", "2")
    const result = await createTask(form)
    expect(result).toEqual({ success: true })
    expect(insertSpy).toHaveBeenCalledWith({
      user_id: "user-1",
      title: "Buy milk",
      category: "general",
      priority: 2,
      due_date: null,
      estimated_minutes: null,
      status: "todo",
    })
  })

  it("returns a readable string error when title is blank", async () => {
    const form = new FormData()
    form.append("title", "   ")
    form.append("priority", "1")
    const result = await createTask(form)
    expect(typeof result.error).toBe("string")
    expect(result.error).toContain("Title is required")
    expect(insertSpy).not.toHaveBeenCalled()
  })
})
