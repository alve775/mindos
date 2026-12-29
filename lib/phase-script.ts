// Runs in <head> before first paint so the right sky and light/dark mode show without a flash.
// Built from PHASE_STARTS so it can't drift from getSkyPhase.
import { PHASE_STARTS as P } from "@/lib/day-state"

export const PHASE_SCRIPT = `(function(){try{var h=new Date().getHours();var p=h>=${P.night}||h<${P.morning}?"night":h>=${P.evening}?"evening":h>=${P.afternoon}?"afternoon":"morning";var d=document.documentElement;d.dataset.phase=p;d.classList.toggle("dark",p==="evening"||p==="night")}catch(e){}})()`
