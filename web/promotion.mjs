import {mad,tender} from "./app.mjs"
import {t,signed} from "./insight.mjs"

export function historyFor(rows,main,side){
  let total=0,pairs=0
  for(const r of rows){
    if(r.receipt.discount || r.events?.some(e=>e.kind==="refund"||e.kind==="cancel")) continue
    const count=sku=>r.receipt.items.find(p=>p.sku===sku)?.quantity??0
    const n=count(main)
    total+=n
    pairs+=Math.min(n,count(side))
  }
  return [total,pairs]
}
export function promotion(main,side,cost,price,count,usual,wanted,stock){
  if(![main,side,cost,price,count,usual,wanted,stock].every(v=>Number.isSafeInteger(v)&&v>=0) ||
      !count || usual>count || wanted>count-usual || price>main+side) return null
  const existing=Math.min(usual,stock),extra=Math.min(wanted,stock-existing)
  const loss=existing*(main+side-price),unit=price-main-cost
  const sales=extra*(price-main)-loss,margin=sales-extra*cost
  const meals=existing+extra
  const target=existing*(main+side)+extra*(main+cost)
  if(![main+side,loss,extra*unit,sales,margin,target].every(Number.isSafeInteger)) return null
  const ceil=(v,d)=>Number((BigInt(v)+BigInt(d)-1n)/BigInt(d))
  return {existing,extra,meals,loss,unit,sales,margin,floor:meals?ceil(target,meals):null,
    needed:unit>0?ceil(loss,unit):loss===0 && unit===0?0:null}
}
export function offers({get,button,el,row}){
  const primary=get("dealMain"),extra=get("dealSide"),quote=get("dealResults")
  let items=[],period,key,changes=[]
  const qty=id=>get(id).value===""?NaN:Number(get(id).value)
  const pair=()=>[primary,extra].map(select=>items.find(p=>p.sku===select.value))
  function project(){
    const [a,b]=pair()
    quote.replaceChildren()
    if(!a || !b || a===b){
      quote.append(el("p",t("Choisissez deux produits différents.","Choose two different items.")))
      return
    }
    const count=qty("dealCount"),usual=qty("dealUsual"),wanted=qty("dealWanted")
    const cap=qty("dealStock"),price=tender(get("dealPrice").value)
    const result=promotion(a.price,b.price,b.cost,price,count,usual,wanted,cap)
    if(!result || count>100000 || cap>100000){
      quote.append(el("p",t("Vérifiez les quantités, le nombre de clients et le prix à la carte.","Check quantities, total customers and separate prices."),"danger"))
      return
    }
    const {existing,extra:added,meals,loss,unit,sales,margin,floor,needed}=result
    const panel=el("div","","offerImpact")
    panel.append(el("div",t("Écart de ventes","Sales change")+" · "+signed(sales)),
      el("strong",t("Écart de marge brute","Gross margin change")+" · "+signed(margin),margin<0?"warning":""))
    const show=(label,val)=>row(el("span",label),el("b",val))
    quote.append(panel,show(t("À la carte","Separate prices"),mad(a.price+b.price)),
      show(t("Remise sur les achats habituels","Discount on existing pairs")+" · "+existing,signed(-loss)),
      show(t("Ventes en plus","Extra sales")+" · "+added+" × "+mad(unit),signed(added*unit)),
      show(t("Formules possibles","Possible meals"),String(meals)),
      show(t("Prix minimum à ce volume","Minimum price at this volume"),floor===null?"—":mad(floor)),
      show(t("Ventes supplémentaires pour préserver la marge","Extra sales to preserve margin"),needed===null || needed>count-usual?t("Impossible","Unreachable"):String(needed)))
    if(usual+wanted>cap) quote.append(el("p",t("Demande au-delà du stock","Demand above stock")+" · "+(usual+wanted-cap),"danger"))
    const tools=el("div","","tools")
    if(floor!==null && floor>price && floor<=a.price+b.price){
      const target=Math.min(Math.ceil(floor/100)*100,a.price+b.price)
      tools.append(button(t("Tester à ","Try ")+mad(target),()=>{get("dealPrice").value=(target/100).toFixed(2);project()}))
    }
    if(needed!==null && needed<=wanted && usual+needed>cap) tools.append(button(t("Prévoir ","Plan for ")+(usual+needed),()=>{get("dealStock").value=usual+needed;project()}))
    quote.append(tools)
  }
  function suggest(){
    const [a,b]=pair()
    if(!a || !b || a===b) return project()
    const [total,usual]=historyFor(period.rows,a.sku,b.sku)
    const manual=!total
    const count=total||40
    const depleted=sku=>changes.filter(c=>c.sku===sku && c.delta<0 && c.balance===0 &&
      c.local.slice(0,10)>=period.from && c.local.slice(0,10)<=period.to).length
    get("dealSource").textContent=period.from+" → "+period.to+" · "+(manual?
      t("Aucun achat comparable. Exemple modifiable.","No matching purchases. Editable sample."):
      t("Unités à la carte, hors corrections et remises.","Separate items, excluding corrections and discounts."))+
      " · "+t("Stock actuel du supplément","Current side stock")+" "+(!b.available?"0":b.capacity??b.stock??t("illimité","unlimited"))
    const tracked=[a,b].filter(p=>p.stock!=null || depleted(p.sku))
    if(tracked.length) get("dealSource").textContent+=" · "+t("Passages à zéro enregistrés","Recorded drops to zero")+" · "+
      tracked.map(p=>p.name+" × "+depleted(p.sku)).join(", ")
    get("dealCount").value=count
    get("dealUsual").value=manual?10:usual
    get("dealWanted").value=manual?12:Math.round((total-usual)/3)
    get("dealStock").value=!b.available?0:b.capacity??b.stock??(manual?16:count)
    get("dealPrice").value=((a.price+b.price-Math.min(b.price,400))/100).toFixed(2)
    project()
  }
  primary.onchange=extra.onchange=get("dealReset").onclick=suggest
  for(const i of get("deal").querySelectorAll("input")) i.oninput=project
  return (products,range,history=[])=>{
    period=range
    changes=history
    const presets=get("mealPresets")
    const pairs=products.filter(p=>p.parts?.length===2 && p.parts.every(c=>c.quantity===1))
    presets.hidden=!pairs.length
    presets.replaceChildren(...pairs.map(p=>button(p.name+" · "+mad(p.price),()=>{
      const [main,side]=p.parts.map(c=>items.find(d=>d.sku===c.sku)).sort((a,b)=>b.price-a.price)
      primary.value=main.sku;extra.value=side.sku
      suggest()
      get("dealPrice").value=(p.price/100).toFixed(2)
      project()
    })))
    const next=products.filter(p=>!p.parts)
    const fingerprint=JSON.stringify([next,range.rows.length,history.length])
    const changed=key!==fingerprint
    if(!changed && get("deal").dataset.range===range.from+range.to) return
    const initial=key===undefined
    key=fingerprint
    items=next
    const rangeChanged=get("deal").dataset.range!==range.from+range.to
    get("deal").dataset.range=range.from+range.to
    const fill=(select,id)=>{
      const prev=select.value
      select.replaceChildren(...items.map(p=>{
        const o=el("option",p.name+" · "+mad(p.price));o.value=p.sku
        o.selected=(items.some(x=>x.sku===prev)?prev:id)===p.sku
        return o
      }))
    }
    fill(primary,items.find(p=>p.sku==="A01")?.sku??items[0]?.sku)
    fill(extra,items.find(p=>p.sku==="A02")?.sku??items.find(p=>p.sku!==primary.value)?.sku)
    if(initial || rangeChanged || !get("deal").open) suggest()
    else {get("dealSource").textContent=t("Données modifiées. Actualisez les hypothèses.","Data updated. Refresh the assumptions.");project()}
  }
}
