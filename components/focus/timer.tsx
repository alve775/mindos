"use client"

import { useState, useEffect, useRef } from "react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog"
import { toast } from "sonner"
import { createFocusSession } from "@/app/actions/focus"
import { Play, Pause, Square, SkipForward } from "lucide-react"

export function FocusTimer({ tasks }: { tasks: any[] }) {
  const [timeLeft, setTimeLeft] = useState(25 * 60)
  const [duration, setDuration] = useState(25 * 60) // Target duration
  const [isRunning, setIsRunning] = useState(false)
  const [taskId, setTaskId] = useState<string>("none")
  const [startTime, setStartTime] = useState<Date | null>(null)
  
  // Session tracking
  const [distractions, setDistractions] = useState(0)
  const [breaks, setBreaks] = useState(0) // Logic for breaks not fully implemented in UI, just a counter
  
  const [showCompleteModal, setShowCompleteModal] = useState(false)
  
  // Completion form
  const [difficulty, setDifficulty] = useState(5)
  const [focusRating, setFocusRating] = useState(5)
  const [notes, setNotes] = useState("")

  const timerRef = useRef<NodeJS.Timeout | null>(null)

  useEffect(() => {
    if (isRunning && timeLeft > 0) {
      timerRef.current = setInterval(() => {
        setTimeLeft((prev) => prev - 1)
      }, 1000)
    } else if (timeLeft === 0 && isRunning) {
      // Timer finished naturally
      handleStop()
    }
    
    return () => {
      if (timerRef.current) clearInterval(timerRef.current)
    }
  }, [isRunning, timeLeft])

  function formatTime(seconds: number) {
    const m = Math.floor(seconds / 60)
    const s = seconds % 60
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`
  }

  function handleStart() {
    if (!isRunning) {
        setIsRunning(true)
        if (!startTime) setStartTime(new Date())
    }
  }

  function handlePause() {
    setIsRunning(false)
    // Maybe count breaks here?
    setBreaks(b => b + 1)
  }

  function handleStop() {
    setIsRunning(false)
    if (timerRef.current) clearInterval(timerRef.current)
    setShowCompleteModal(true)
  }
  
  function handlePreset(minutes: number) {
      setDuration(minutes * 60)
      setTimeLeft(minutes * 60)
      setIsRunning(false)
      setStartTime(null)
      setDistractions(0)
      setBreaks(0)
  }

  async function saveSession() {
      if (!startTime) return

      const endTime = new Date()
      // Calculate actual minutes spent (could be derived from start/end, but simple logic: Duration - TimeLeft)
      // Wait, if I paused, start/end diff is longer.
      // Actual focus time is Duration - TimeLeft (if finished, TimeLeft is 0).
      // But we shouldn't punish for pausing? 
      // Requirements say "actual_minutes". 
      // Let's use (duration - timeLeft) / 60.
      
      const actualMinutes = Math.round((duration - timeLeft) / 60)
      const plannedMinutes = Math.round(duration / 60)
      
      const sessionData = {
          task_id: taskId === "none" ? null : taskId,
          start_time: startTime.toISOString(),
          end_time: endTime.toISOString(),
          planned_minutes: plannedMinutes,
          actual_minutes: Math.max(1, actualMinutes), // At least 1 min
          distraction_count: distractions,
          perceived_difficulty: difficulty,
          perceived_focus: focusRating,
          break_count: breaks,
          notes: notes
      }
      
      const result = await createFocusSession(sessionData)
      if (result.success) {
          toast.success("Session saved!")
          setShowCompleteModal(false)
          // Reset
          handlePreset(25)
          setDifficulty(5)
          setFocusRating(5)
          setNotes("")
      } else {
          toast.error(result.error)
      }
  }

  return (
    <div className="space-y-6">
       <Card className="text-center py-10">
           <CardContent className="space-y-6">
                <div className="text-8xl font-bold font-mono tracking-tighter">
                    {formatTime(timeLeft)}
                </div>
                
                <div className="flex justify-center gap-2">
                    <Button variant="outline" onClick={() => handlePreset(25)}>25m</Button>
                    <Button variant="outline" onClick={() => handlePreset(50)}>50m</Button>
                    {/* Check if Input works as inline */}
                     {/* Custom input logic simplified */}
                </div>

                <div className="max-w-xs mx-auto space-y-2">
                    <Label className="text-left block">Link to Task (Optional)</Label>
                    <Select value={taskId} onValueChange={setTaskId} disabled={isRunning && startTime !== null}>
                        <SelectTrigger>
                            <SelectValue placeholder="Select a task" />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="none">No specific task</SelectItem>
                            {tasks.map(t => <SelectItem key={t.id} value={t.id}>{t.title}</SelectItem>)}
                        </SelectContent>
                    </Select>
                </div>

                <div className="flex justify-center gap-4">
                    {!isRunning ? (
                        <Button size="lg" onClick={handleStart} className="w-32">
                           <Play className="mr-2 h-4 w-4" /> Start
                        </Button>
                    ) : (
                        <Button size="lg" variant="secondary" onClick={handlePause} className="w-32">
                            <Pause className="mr-2 h-4 w-4" /> Pause
                        </Button>
                    )}
                    <Button size="lg" variant="destructive" onClick={handleStop} disabled={!startTime}>
                        <Square className="mr-2 h-4 w-4" /> Stop
                    </Button>
                </div>
                
                {isRunning && (
                    <Button variant="ghost" size="sm" onClick={() => setDistractions(d => d + 1)}>
                        Log Distraction ({distractions})
                    </Button>
                )}
           </CardContent>
       </Card>

       <Dialog open={showCompleteModal} onOpenChange={setShowCompleteModal}>
           <DialogContent>
               <DialogHeader>
                   <DialogTitle>Session Complete</DialogTitle>
               </DialogHeader>
               <div className="space-y-4 py-4">
                   <div className="grid grid-cols-2 gap-4">
                       <div className="space-y-2">
                           <Label>Distractions</Label>
                           <Input 
                                type="number" 
                                value={distractions} 
                                onChange={e => setDistractions(parseInt(e.target.value))} 
                           />
                       </div>
                       <div className="space-y-2">
                           <Label>Breaks</Label>
                           <Input 
                                type="number" 
                                value={breaks} 
                                onChange={e => setBreaks(parseInt(e.target.value))} 
                           />
                       </div>
                   </div>
                   <div className="space-y-2">
                       <Label>Focus Rating (1-10)</Label>
                       <Input 
                            type="number" 
                            min="1" max="10"
                            value={focusRating} 
                            onChange={e => setFocusRating(parseInt(e.target.value))} 
                       />
                   </div>
                   <div className="space-y-2">
                       <Label>Difficulty (1-10)</Label>
                       <Input 
                            type="number" 
                            min="1" max="10"
                            value={difficulty} 
                            onChange={e => setDifficulty(parseInt(e.target.value))} 
                       />
                   </div>
                   <div className="space-y-2">
                       <Label>Notes</Label>
                       <Textarea 
                            value={notes} 
                            onChange={e => setNotes(e.target.value)} 
                       />
                   </div>
               </div>
               <DialogFooter>
                   <Button onClick={saveSession}>Save Session</Button>
               </DialogFooter>
           </DialogContent>
       </Dialog>
    </div>
  )
}
