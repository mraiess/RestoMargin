// Fixed lunch sample. Only the price input is expressed in whole MAD.
export function offer(price,interest,stock){
  const meal=price*100,added=Math.min(interest,stock-10)
  const loss=10*(4900-meal)
  const unit=meal-3500-450
  const sales=added*(meal-3500)-loss
  const margin=added*unit-loss
  const floor=3950+Math.ceil(9500/(10+added))
  const required=Math.ceil(loss/unit)
  return {added,sales,margin,floor,required,loss,unit}
}

if(typeof document!=="undefined"){
  const $=id=>document.getElementById(id)
  const inputs=["price","interest","stock"].map($)
  const [price,,stock]=inputs
  const labels=[...document.querySelectorAll("[data-en]")].map(node=>[node,node.textContent])
  const dots=Array.from({length:40},()=>document.createElement("i"))
  $("grid").append(...dots)
  let en=false
  const t=(fr,english)=>en?english:fr
  const money=v=>(Math.abs(v)/100).toFixed(2).replace(".",t(",","."))+" MAD"
  const signed=v=>(v===0?"":v<0?"−":"+")+money(v)
  function write(id,text){$(id).textContent=text}
  function render(){
    const [p,n,s]=inputs.map(i=>Number(i.value))
    const {added,sales,margin,floor,required,loss,unit}=offer(p,n,s)
    const meals=10+added
    const food=n-added
    write("quote",p+" MAD")
    write("saving",t("Économie par formule","Savings per meal")+" · "+money(4900-p*100))
    write("wanted",n+" / 30")
    write("portions",s)
    write("cap",food?t("Demandes sans portion disponible","Requests beyond available stock")+" · "+food:
      t("Portions restantes","Portions remaining")+" · "+(s-meals))
    write("sales",signed(sales))
    write("margin",signed(margin))
    write("mobileDelta",signed(margin))
    $("margin").classList.toggle("loss",margin<0)
    $("sales").classList.toggle("loss",sales<0)
    write("verdict",margin<0?(sales>0?t("Les ventes montent, la marge baisse.","Sales rise, but margin falls."):t("La remise réduit votre marge.","The discount cuts your margin.")):
      margin===0?t("La marge reste stable.","Gross margin stays flat."):t("La formule améliore votre marge.","The meal deal lifts your margin."))
    dots.forEach((dot,i)=>dot.className=i<10?"usual":i<meals?"new":"")
    write("mix",meals+t(" formules"," meals"))
    write("usual",t("10 avec frites au départ","10 already buy fries"))
    write("added",t("En plus","Extra meals")+" · "+added)
    write("solo",t("Tacos seuls","Taco only")+" · "+(40-meals))
    write("loss",t("Remise sur les 10 ventes habituelles","Discount on the 10 usual meals"))
    write("discount",signed(-loss))
    write("gain",t("Marge en plus","Extra margin")+" · "+added+" × "+money(unit))
    write("more",signed(added*unit))
    write("threshold",t("Prix minimum à ce volume","Minimum price at this volume")+" · "+money(floor))
    write("need",required>30?t("Même avec 40 formules, la marge initiale reste hors de portée.","Even 40 meals would fall short of the original margin."):
      t("À "+p+" MAD, il faut "+required+" nouvelles ventes de frites pour préserver la marge. Ce scénario en permet "+added+".",
        "At "+p+" MAD, preserving margin takes "+required+" extra fries sales. This scenario allows "+added+"."))
    write("totals",t("Ventes","Sales")+" · "+money(154000)+" → "+money(154000+sales)+"   /   "+
      t("Marge brute","Gross margin")+" · "+money(91500)+" → "+money(91500+margin))
    for(const input of inputs) input.style.setProperty("--fill",100*(input.value-input.min)/(input.max-input.min)+"%")
    const next=margin<0?Math.ceil(floor/100):p-1
    $("tryPrice").querySelector("span").textContent=t("Tester à ","Try ")+next+" MAD"
    $("tryPrice").onclick=()=>{price.value=next;render()}
    const target=required>added && required<=n?10+required:10+n
    $("tryStock").disabled=target===s
    $("tryStock").querySelector("span").textContent=t("Prévoir ","Plan for ")+target+t(" portions"," portions")
    $("tryStock").onclick=()=>{stock.value=target;render()}
  }
  $("language").onclick=()=>{
    en=!en
    document.documentElement.lang=t("fr","en")
    document.title="RestoMargin · "+t("Test de formule","Meal deal test")
    for(const [node,fr] of labels) node.textContent=t(fr,node.dataset.en)
    render()
  }
  $("reset").onclick=()=>{for(const input of inputs) input.value=input.defaultValue;render()}
  for(const input of inputs) input.oninput=render
  render()
}
