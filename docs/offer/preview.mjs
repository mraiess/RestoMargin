// Self-contained concept. No account, restaurant service or external requests.
import {readFileSync} from "node:fs"
import {createServer} from "node:http"
import {pathToFileURL} from "node:url"

const file=name=>readFileSync(new URL(name,import.meta.url),"utf8")
export function pageHTML(){
  const menu=file("../../web/till.html")
  const font=readFileSync(new URL("../../node_modules/@fontsource-variable/manrope/files/manrope-latin-wght-normal.woff2",import.meta.url))
  const palette=file("../../web/style.css").split("font:")[0]+"}"
  const css=palette+file("offer.css").replace("FONT_DATA",font.toString("base64"))
  return file("index.html").replace("<!--css-->",()=>"<style>"+css+"</style>")
    .replace("<!--app-->",()=>'<script type="module">'+file("offer.mjs")+"</script>")
    .replace(/<!--dish:(\w+)-->/g,(_,key)=>menu.split('<svg data-dish="'+key+'"')[1].split("</svg>")[0]
      .replace(/^ /,'<svg aria-hidden="true" data-dish="'+key+'" ')+"</svg>")
    .replace(/<!--icon:([a-z-]+)-->/g,(_,name)=>file("../../node_modules/lucide-static/icons/"+name+".svg")
      .replace("<svg",'<svg aria-hidden="true"'))
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  const html=pageHTML()
  if(process.argv.includes("--html")) process.stdout.write(html)
  else createServer((req,res)=>{
    if(req.url!=="/" || req.method!=="GET"){res.writeHead(404);res.end();return}
    res.writeHead(200,{"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store","Referrer-Policy":"no-referrer",
      "Content-Security-Policy":"default-src 'none'; font-src data:; img-src data:; script-src 'unsafe-inline'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"})
    res.end(html)
  }).listen(3220,"127.0.0.1",()=>console.log("Offer simulation at http://127.0.0.1:3220/"))
}
