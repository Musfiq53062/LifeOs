export const widgets=['Focus','Tasks','Calendar','Projects','Finance','Deadlines','Academics','Research']
export const currencies=['BDT','USD','EUR','GBP','INR','CAD','AUD','SGD','JPY','KWD']
export const themes=['Dark','Light','System']
export const zones=['UTC',...(Intl.supportedValuesOf?.('timeZone')||['Asia/Dhaka'])]
function isTimeZone(value){
 if(typeof value!=='string'||!value)return false
 if(zones.includes(value))return true
 try{new Intl.DateTimeFormat('en',{timeZone:value});return true}catch{return false}
}
export const defaults={name:'',timezone:'Asia/Dhaka',currency:'BDT',theme:'Dark'}
const validTime=value=>typeof value==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(value)
const object=v=>v&&typeof v==='object'&&!Array.isArray(v)
export function safePreferences(row={}){
 const options=object(row.options)?{...row.options}:{}
 options.read=Array.isArray(options.read)?options.read.filter(v=>typeof v==='string').slice(0,300):[]
 options.alerts=options.alerts===true
 if(!validTime(options.start)||!validTime(options.end)){delete options.start; delete options.end}
 if(!object(options.scholarship))delete options.scholarship
 const order=Array.isArray(row.widgets)?[...new Set(row.widgets.filter(w=>widgets.includes(w)))]:null
 return {...row,options,
  name:typeof row.name==='string'?row.name:'',
  timezone:isTimeZone(row.timezone)?row.timezone:defaults.timezone,
  currency:currencies.includes(row.currency)?row.currency:defaults.currency,
  theme:themes.includes(row.theme)?row.theme:defaults.theme,
  widgets:order&&(order.length||!row.widgets.length)?order:widgets}
}
