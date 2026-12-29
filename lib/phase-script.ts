// Runs in <head> before first paint so the right sky and light/dark mode show without a flash.
// Built from the same values as phaseForTheme so the two can't drift apart.
import { PHASE_STARTS as P } from "@/lib/day-state"
import { FIXED_DARK_PHASE, FIXED_LIGHT_PHASE, THEME_KEY } from "@/lib/theme"

export const PHASE_SCRIPT = `(function(){try{var h=new Date().getHours();var p=h>=${P.night}||h<${P.morning}?"night":h>=${P.evening}?"evening":h>=${P.afternoon}?"afternoon":"morning";var k=p==="evening"||p==="night";var t=null;try{t=localStorage.getItem("${THEME_KEY}")}catch(e){}if(t==="light"&&k){p="${FIXED_LIGHT_PHASE}";k=false}else if(t==="dark"&&!k){p="${FIXED_DARK_PHASE}";k=true}var d=document.documentElement;d.dataset.phase=p;d.classList.toggle("dark",k)}catch(e){}})()`
