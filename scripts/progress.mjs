import {readFileSync} from "node:fs"
const read = file => readFileSync(new URL("../"+file,import.meta.url),"utf8")
const states = ["DONE","ACTIVE","READY","WAIT"]
const rows = read("TODO.md").split(/\r?\n/).filter(l=>l.trim().startsWith("|")).slice(2)
const tasks = new Map()
for (const row of rows) {
  const cells = row.trim().split("|").slice(1,-1).map(c=>c.trim())
  const [id,state,title,note] = cells
  if (cells.length!==4 || !/^RM-\d{2,}$/.test(id) || tasks.has(id) ||
      !states.includes(state) || !title || !note) throw Error("Invalid task: "+row)
  tasks.set(id,{id,state,title,note})
}
const list = [...tasks.values()]
const by = state => list.filter(t=>t.state===state)
if (!list.length || by("ACTIVE").length>1) throw Error("Board must contain tasks and at most one active task")
for (const task of by("WAIT")) {
  for (const id of task.note.match(/RM-\d+/g)??[]) {
    if(!tasks.has(id) || id===task.id) throw Error("Invalid dependency "+id+" in "+task.id)
  }
}
if (process.argv.includes("--check")) {
  const history = read("PROGRESS.md")
  for(const {id} of by("DONE")) if(!new RegExp("\\b"+id+"\\b").test(history))
    throw Error("Missing session log for "+id)
}
console.log("RestoMargin • "+list.length+" tracked tasks")
console.log(states.map(s=>s+" "+by(s).length).join("   "))
const next = by("ACTIVE")[0] ?? by("READY")[0]
if(next) console.log("Next:",next.id,next.title,"\n"+next.note)
else console.log(by("WAIT").length?"Review waiting tasks":"All tracked tasks complete")
for(const t of by("WAIT")) console.log(t.id,"waits for",t.note)
