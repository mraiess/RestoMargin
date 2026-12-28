// Standalone design exercise. Serve only the explicitly listed public preview assets.
import {createServer} from "node:http"
import {readFileSync} from "node:fs"
import {pathToFileURL} from "node:url"

const read=name=>readFileSync(new URL(name,import.meta.url),"utf8")
const icons="chef-hat monitor shopping-bag utensils timer check-check clock-3 flame moon sun external-link check plus rotate-ccw arrow-right undo-2 hand-platter list-checks maximize minimize bell-ring clipboard-list cooking-pot".split(" ")
const symbols=icons.map(name=>read("../../node_modules/lucide-static/icons/"+name+".svg")
  .replace("<svg",'<svg id="icon-'+name+'" aria-hidden="true"')).join("")
const food=read("../../web/till.html").match(/<template id="dishArt">([\s\S]*?)<\/template>/)[1]
const palette=read("../../web/style.css").match(/^:root\{[\s\S]+?(?=\s+font:)/)[0]+"}"
export function preview(){
  return createServer((req,res)=>{
    const path=req.url.split("?")[0]
    const headers={"Cache-Control":"no-store","Content-Security-Policy":"default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"}
    const send=(type,data)=>{res.writeHead(200,{...headers,"Content-Type":type});res.end(data)}
    if(path==="/" || path==="/pickup") return send("text/html; charset=utf-8",read("index.html").replace("<!--assets-->",symbols+food))
    if(path==="/board.css") return send("text/css",palette+read("board.css"))
    if(path==="/board.mjs") return send("text/javascript",read("board.mjs"))
    if(path==="/icon.svg") return send("image/svg+xml",read("../../web/icon.svg"))
    if(path==="/manrope.woff2") return send("font/woff2",readFileSync(new URL("../../node_modules/@fontsource-variable/manrope/files/manrope-latin-wght-normal.woff2",import.meta.url)))
    res.writeHead(404);res.end()
  })
}
if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  preview().listen(3210,"127.0.0.1",()=>console.log("Kitchen preview at http://127.0.0.1:3210/"))
}
