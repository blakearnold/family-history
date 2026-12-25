(() => {
  const $ = s => document.querySelector('.journey '+s)
  const map = $('.earth'), list = $('ol'), year = $('[type=range]'), search = $('[type=search]')
  const branch = $('.branch-choice'), kind = $('.kind'), all = [...list.children]
  const filter = new URLSearchParams(location.search).get('branch')
  if (branch && ['arndt','arnold'].includes(filter)) branch.value = filter
  let visible, active, scale, cx, cy, pin = '', frame, jumping=false
  for (const card of all) {
    const [lat, lon] = card.dataset.point.split(',').map(Number)
    card.xy = [lon, -180/Math.PI*Math.asinh(Math.tan(lat*Math.PI/180))]
    card.place = card.querySelector('strong').textContent
    card.search = [card.querySelector('a')?.textContent,card.place,card.dataset.alias].join(' ').toLowerCase()
    card.querySelector('button').onclick = () => jump(card)
  }
  function draw(fit=false) {
    const w=map.clientWidth,h=map.clientHeight
    if (!w) return
    const selected=visible.filter(c=>!active || (active.dataset.year ? c.dataset.year===active.dataset.year : c===active))
    const groups=new Map()
    for (const card of selected) {
      if (!card.dataset.point) continue
      if (!groups.has(card.dataset.point)) groups.set(card.dataset.point,[])
      groups.get(card.dataset.point).push(card)
    }
    map.replaceChildren()
    if (!groups.size) {
      map.style.backgroundImage='none'
      map.parentNode.classList.add('empty-map')
      map.textContent=selected.length?'No place recorded for this selection.':'No matching events.'
      return
    }
    map.style.backgroundImage=''
    map.parentNode.classList.remove('empty-map')
    if (fit) {
      const pts=[...groups.values()].map(g=>g[0].xy)
      const bounds=[0,1].map(i=>[Math.min(...pts.map(p=>p[i])),Math.max(...pts.map(p=>p[i]))])
      ;[cx,cy]=bounds.map(([a,b])=>(a+b)/2)
      const span=Math.max(6,...selected.map(c=>Number(c.dataset.region)||0))
      scale=Math.min((w-76)/(bounds[0][1]-bounds[0][0]),(h-100)/(bounds[1][1]-bounds[1][0]),w/span)
    }
    const x=t=>w/2+(t-cx)*scale,y=t=>h/2+(t-cy)*scale
    map.style.backgroundSize=360*scale+'px auto'
    map.style.backgroundPosition=x(-180)+'px '+y(-180)+'px'
    // Combine nearby pins at this scale, keeping exact coordinates for zooming.
    const clusters=[]
    for(const g of groups.values()){
      const [a,b]=g[0].xy
      const near=clusters.find(c=>Math.hypot(c[0].xy[0]-a,c[0].xy[1]-b)*scale<26)
      if(near) near.push(...g)
      else clusters.push(g)
    }
    const occupied=[]
    for (const g of clusters.sort((a,b)=>Number(b.includes(active))-Number(a.includes(active))||b.length-a.length)) {
      const card=g.includes(active)?active:g[0], [lng,lat]=card.xy
      const left=x(lng),top=y(lat)
      const b=document.createElement('button')
      b.type='button'
      b.className='pin'+(g.some(c=>['Residence','Move'].includes(c.dataset.kind))?' home':'')+(g.includes(active)?' chosen':'')
      b.style.left=left+'px'
      b.style.top=top+'px'
      b.title=[...new Set(g.map(c=>c.place))].join(' · ')+' ('+g.length+')'
      const regional=g.every(c=>c.dataset.region)
      if(regional){
        b.classList.add('regional')
        b.title+=' · General area'
      }
      b.setAttribute('aria-label',b.title)
      b.textContent=g.length>1?g.length:''
      const cluster=g.some(c=>c.dataset.point!==card.dataset.point)
      if(cluster) b.classList.add('cluster')
      b.onclick=()=>{
        if(cluster && scale<600){
          cx=lng
          cy=lat
          scale=Math.min(600,scale*3)
          draw()
        } else {
          pin=new Set(g.map(c=>c.dataset.point))
          refresh()
        }
      }
      map.append(b)
      if (cluster||left<0||left>w||top<0||top>h) continue
      const tag=document.createElement('span')
      tag.textContent=card.place.split(',')[0]+(regional?' · General area':'')
      map.append(tag)
      const tw=tag.offsetWidth,tx=Math.max(2,Math.min(w-tw-2,left-tw/2)),ty=top-(regional?45:36)
      if (occupied.some(([a,t,r])=>Math.abs(ty-t)<24 && a<tx+tw+6 && r>tx-6)) tag.remove()
      else {
        occupied.push([tx,ty,tx+tw])
        tag.style.left=tx+'px'
        tag.style.top=ty+'px'
      }
    }
  }
  function focus(card) {
    active?.classList.remove('current')
    active=card
    active?.classList.add('current')
    if (card?.dataset.year) year.value=card.dataset.year
    $('output').textContent=card?(card.dataset.year||'Undated'):'All years'
    draw(true)
  }
  function refresh() {
    const q=search?.value.trim().toLowerCase()
    visible=all.filter(c=>{
      c.hidden=!!((branch?.value && c.dataset.side!==branch.value)||(kind.value && c.dataset.kind!==kind.value)||(q&&!c.search.includes(q))||(pin&&!pin.has(c.dataset.point)))
      return !c.hidden
    })
    const years=visible.map(c=>c.dataset.year).filter(Boolean)
    year.min=years[0]||0
    year.max=years.at(-1)||0
    year.value=year.min
    year.disabled=year.min===year.max
    $('.tally').textContent=visible.length+(visible.length===1?' event':' events')+(pin?' · selected location · Reset to clear':'')
    jump(null)
  }
  function jump(card) {
    cancelAnimationFrame(frame)
    jumping=true
    list.scrollTop=card?.offsetTop ?? 0
    focus(card)
    requestAnimationFrame(()=>jumping=false)
  }
  list.onscroll=()=>{
    if (jumping) return
    cancelAnimationFrame(frame)
    frame=requestAnimationFrame(()=>{
      const edge=list.getBoundingClientRect().top
      const c=visible.find(c=>c.getBoundingClientRect().bottom>edge+18)
      if (c&&c!==active) focus(c)
    })
  }
  year.onkeydown=e=>{
    if(!['ArrowLeft','ArrowRight','ArrowDown','ArrowUp'].includes(e.key)) return
    e.preventDefault()
    const years=[...new Set(visible.map(c=>c.dataset.year).filter(Boolean))]
    const index=years.indexOf(year.value)+(['ArrowLeft','ArrowDown'].includes(e.key)?-1:1)
    year.value=years[Math.max(0,Math.min(years.length-1,index))]
    year.oninput()
  }
  year.oninput=()=>{
    const c=visible.filter(c=>c.dataset.year).reduce((a,b)=>Math.abs(b.dataset.year-year.value)<Math.abs(a.dataset.year-year.value)?b:a)
    jump(c)
  }
  $('.show').onclick=()=>{pin=''; refresh()}
  $('.reset').onclick=()=>{
    if (search) search.value=branch.value=''
    kind.value=pin=''
    refresh()
  }
  for (const control of [kind,branch,search]) if(control) control.oninput=()=>{pin='';refresh()}
  const [plus,minus,fit]=$('.mapkeys').children
  plus.onclick=()=>{scale=Math.min(600,scale*1.6);draw()}
  minus.onclick=()=>{scale=Math.max(map.clientWidth/360,scale/1.6);draw()}
  fit.onclick=()=>draw(true)
  let drag
  map.onpointerdown=e=>{
    if(e.target!==map)return
    drag=[e.clientX,e.clientY,cx,cy]
    map.setPointerCapture(e.pointerId)
  }
  map.onpointermove=e=>{
    if(!drag)return
    cx=drag[2]-(e.clientX-drag[0])/scale
    cy=drag[3]-(e.clientY-drag[1])/scale
    draw()
  }
  map.onlostpointercapture=()=>drag=null
  refresh()
  new ResizeObserver(()=>draw(true)).observe(map)
})()
