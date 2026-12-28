// One Casablanca clock for sales, shift expenses, charts and exports. Browser
// time-zone databases may differ from the one used by the cash journal.
const clock=new Intl.DateTimeFormat("sv-SE",{
  timeZone:"Africa/Casablanca",year:"numeric",month:"2-digit",day:"2-digit",
  hourCycle:"h23",hour:"2-digit",minute:"2-digit"
})
export function casablanca(at:unknown) {
  return clock.format(new Date(String(at))).replace(" ","T")
}
