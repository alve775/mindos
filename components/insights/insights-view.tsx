"use client"

import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, BarChart, Bar, AreaChart, Area } from "recharts"

interface InsightsViewProps {
  data: any[]
}

export function InsightsView({ data }: InsightsViewProps) {
  if (!data || data.length === 0) {
      return (
          <div className="text-center py-20">
              <h2 className="text-xl font-semibold">Not enough data yet</h2>
              <p className="text-muted-foreground">Keep checking in and tracking focus to see insights.</p>
          </div>
      )
  }

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      <h1 className="text-3xl font-bold">Insights</h1>
      
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Mood & Stress */}
          <Card>
              <CardHeader>
                  <CardTitle>Mood & Stress</CardTitle>
                  <CardDescription>Last 30 days trends</CardDescription>
              </CardHeader>
              <CardContent className="h-[300px]">
                  <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={data}>
                          <CartesianGrid strokeDasharray="3 3" />
                          <XAxis dataKey="date" tickFormatter={val => val.slice(5)} />
                          <YAxis domain={[0, 10]} />
                          <Tooltip />
                          <Legend />
                          <Line type="monotone" dataKey="mood" stroke="#8884d8" strokeWidth={2} />
                          <Line type="monotone" dataKey="stress" stroke="#82ca9d" strokeWidth={2} />
                      </LineChart>
                  </ResponsiveContainer>
              </CardContent>
          </Card>

          {/* Sleep */}
          <Card>
              <CardHeader>
                  <CardTitle>Sleep Hours</CardTitle>
                  <CardDescription>Rest patterns</CardDescription>
              </CardHeader>
              <CardContent className="h-[300px]">
                  <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={data}>
                          <CartesianGrid strokeDasharray="3 3" />
                          <XAxis dataKey="date" tickFormatter={val => val.slice(5)} />
                          <YAxis domain={[0, 12]} />
                          <Tooltip />
                          <Bar dataKey="sleep_hours" fill="#8884d8" radius={[4, 4, 0, 0]} />
                      </BarChart>
                  </ResponsiveContainer>
              </CardContent>
          </Card>

          {/* Cognitive Load */}
          <Card>
              <CardHeader>
                  <CardTitle>Cognitive Load</CardTitle>
                  <CardDescription>Daily calculated load (0-100)</CardDescription>
              </CardHeader>
              <CardContent className="h-[300px]">
                  <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={data}>
                          <CartesianGrid strokeDasharray="3 3" />
                          <XAxis dataKey="date" tickFormatter={val => val.slice(5)} />
                          <YAxis domain={[0, 100]} />
                          <Tooltip />
                          <Area type="monotone" dataKey="load_score" stroke="#ff7300" fill="#ff7300" fillOpacity={0.3} />
                      </AreaChart>
                  </ResponsiveContainer>
              </CardContent>
          </Card>

          {/* Focus Minutes */}
          <Card>
              <CardHeader>
                  <CardTitle>Focus Time</CardTitle>
                  <CardDescription>Minutes spent focusing</CardDescription>
              </CardHeader>
              <CardContent className="h-[300px]">
                  <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={data}>
                          <CartesianGrid strokeDasharray="3 3" />
                          <XAxis dataKey="date" tickFormatter={val => val.slice(5)} />
                          <YAxis />
                          <Tooltip />
                          <Bar dataKey="total_focus_minutes" fill="#82ca9d" radius={[4, 4, 0, 0]} />
                      </BarChart>
                  </ResponsiveContainer>
              </CardContent>
          </Card>
      </div>

      {/* Correlation View: Mood vs Load */}
      <Card>
          <CardHeader>
              <CardTitle>Mood vs Cognitive Load</CardTitle>
              <CardDescription>See how your load affects your mood.</CardDescription>
          </CardHeader>
          <CardContent className="h-[300px]">
            <ResponsiveContainer width="100%" height="100%">
                <LineChart data={data}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="date" tickFormatter={val => val.slice(5)} />
                    <YAxis yAxisId="left" domain={[0, 10]} label={{ position: 'insideLeft', angle: -90, offset: 10 }} />
                    <YAxis yAxisId="right" orientation="right" domain={[0, 100]} />
                    <Tooltip />
                    <Legend />
                    <Line yAxisId="left" type="monotone" dataKey="mood" stroke="#8884d8" name="Mood (0-10)" strokeWidth={2} />
                    <Line yAxisId="right" type="monotone" dataKey="load_score" stroke="#ff7300" name="Load Score (0-100)" strokeWidth={2} strokeDasharray="5 5" />
                </LineChart>
            </ResponsiveContainer>
          </CardContent>
      </Card>
      
      {/* Calendar Heatmap (Simplified as Grid) */}
      <Card>
          <CardHeader>
              <CardTitle>Load Heatmap</CardTitle>
              <CardDescription>Last 30 days intensity</CardDescription>
          </CardHeader>
          <CardContent>
              <div className="flex flex-wrap gap-2">
                  {data.map(day => {
                      const load = day.load_score || 0
                      let colorClass = "bg-gray-100"
                      if (load > 0) colorClass = "bg-green-100" // Low
                      if (load > 40) colorClass = "bg-yellow-100" // Med
                      if (load > 70) colorClass = "bg-red-100" // High
                      
                      // Using inline styles for precise color mapping if preferred, but classes are safer for shadcn/tailwind
                      // Let's stick to simple classes
                      
                      return (
                          <div key={day.date} className={`w-8 h-8 rounded flex items-center justify-center text-[10px] ${colorClass}`} title={`${day.date}: ${load}`}>
                              {day.date.slice(8)}
                          </div>
                      )
                  })}
              </div>
          </CardContent>
      </Card>
    </div>
  )
}
