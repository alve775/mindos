import { describe, expect, it } from "vitest"
import { taskUpdateSchema } from "@/lib/validations"

describe("taskUpdateSchema", () => {
  it("accepts the payload tasks-view sends", () => {
    const r = taskUpdateSchema.safeParse({ title: "Write", priority: 2, category: "", due_date: "2026-09-29" })
    expect(r.success).toBe(true)
  })

  it("accepts nulls for clearable columns", () => {
    expect(taskUpdateSchema.safeParse({ due_date: null, category: null, estimated_minutes: null }).success).toBe(true)
  })

  it("does not inject defaults for omitted fields", () => {
    expect(taskUpdateSchema.parse({ status: "done" })).toEqual({ status: "done" })
  })

  it.each([{ user_id: "x" }, { id: "x" }, { status: "done", created_at: "now" }])("rejects unknown key in %j", input => {
    expect(taskUpdateSchema.safeParse(input).success).toBe(false)
  })

  it.each([
    { priority: 2.5 },
    { priority: 4 },
    { priority: "3" },
    { estimated_minutes: 12.5 },
    { estimated_minutes: -1 },
    { due_date: "not a date" },
    { title: "" },
  ])("rejects invalid value %j", input => {
    expect(taskUpdateSchema.safeParse(input).success).toBe(false)
  })
})
