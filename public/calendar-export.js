const text=s=>String(s||'').replace(/\\/g,'\\\\').replace(/\r\n?|\n/g,'\\n').replace(/([;,])/g,'\\$1')
const compact=date=>date.replaceAll('-','')
function fold(line){
 const bytes=new TextEncoder()
 let out='',size=0
 for(const char of line){
   const n=bytes.encode(char).length
   if(size+n>75){out+='\r\n ';size=1}
   out+=char
   size+=n
 }
 return out
}
export function calendarFile(rows,zone,now=new Date()){
 const stamp=now.toISOString().replace(/[-:]/g,'').replace(/\.\d+Z$/,'Z')
 const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//LifeOS//Personal calendar//EN','CALSCALE:GREGORIAN','X-WR-TIMEZONE:'+text(zone)]
 function event(row,date,start,end,suffix,title){
   if(!/^\d{4}-\d{2}-\d{2}$/.test(date))return
   const day=compact(date)
   lines.push('BEGIN:VEVENT','UID:'+text(row.id)+'-'+suffix+'@lifeos','DTSTAMP:'+stamp,'SUMMARY:'+text(title))
   if(start&&end){
     for(const [key,time] of [['DTSTART',start],['DTEND',end]]){
       lines.push(key+';TZID='+text(zone)+':'+day+'T'+time.slice(0,5).replace(':','')+'00')
     }
     if(['Daily','Weekly','Monthly'].includes(row.repeat)){
       const endRule=row.until?';UNTIL='+compact(row.until)+'T235959Z':''
       lines.push('RRULE:FREQ='+row.repeat.toUpperCase()+endRule)
     }
   }else lines.push('DTSTART;VALUE=DATE:'+day)
   lines.push('END:VEVENT')
 }
 for(const row of rows){
   if(row.type==='Event')event(row,row.date,row.time,row.end,'event',row.title)
   if(['Task','Project','Paper','Assessment','Application'].includes(row.type)&&row.date)event(row,row.date,null,null,'due',row.title)
   if(row.type==='Application'){
     if(row.interview)event(row,row.interview,null,null,'interview','Interview · '+row.title)
     if(row.followup)event(row,row.followup,null,null,'followup','Follow-up · '+row.title)
   }
 }
 lines.push('END:VCALENDAR')
 return lines.map(fold).join('\r\n')+'\r\n'
}
export function downloadCalendar(rows,zone){
 if(!confirm('Download event titles and deadlines as a private calendar file? This is a snapshot and will not sync automatically.'))return
 const a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob([calendarFile(rows,zone)],{type:'text/calendar;charset=utf-8'}))
 a.download='LifeOS.ics'
 a.click()
 setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}
