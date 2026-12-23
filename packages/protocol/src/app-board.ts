// D1105: the board a mini app draws with one call (ducter.board), and the person's own tasks on it
// (ducter.taskBoard). Ready made, so a small model says what its columns and cards are and never
// writes a drag: a mouse drags a card, a finger holds it first (a scroll stays a scroll), the ⋯ on
// each card holds the same moves for a keyboard and for whoever doesn't drag. Side by side on a
// desk, one under another on a phone. Every word is set as text, never as markup.

export const APP_BOARD_CSS = [
  `.k-board{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);gap:12px;align-items:start}`,
  `.k-col{min-width:0;padding:4px 8px 10px;border-radius:20px;background:var(--d-sunken);transition:box-shadow .16s,opacity .16s}`,
  `.k-col-head{display:flex;align-items:center;gap:8px;width:100%;min-height:40px;padding:0 6px;border:0;background:none;font:inherit;font-size:14px;font-weight:800;color:var(--d-ink);text-align:left;-webkit-user-select:none;user-select:none}`,
  `.k-col-head>.k-count{font-size:13px;font-weight:700;color:var(--d-muted);font-variant-numeric:tabular-nums}`,
  `button.k-col-head{cursor:pointer;border-radius:12px}button.k-col-head::after{content:"";width:7px;height:7px;margin:-3px 4px 0 auto;border:solid var(--d-muted);border-width:0 2px 2px 0;transform:rotate(45deg);transition:transform .16s}.k-col[data-shut] button.k-col-head::after{transform:rotate(-45deg);margin-top:0}`,
  `.k-col[data-shut] .k-cards,.k-col[data-shut] .k-more-cards{display:none}.k-col[data-shut]{padding-bottom:4px}`,
  `.k-cards{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:8px;min-height:44px}`,
  `.k-cards:empty::before{content:attr(data-empty);display:flex;align-items:center;min-height:44px;padding:0 6px;font-size:13px;color:var(--d-muted)}`,
  `.k-tile{position:relative;padding:11px 12px 12px;border-radius:14px;background:var(--d-card);box-shadow:inset 0 1.5px 0 var(--d-hi),0 3px 0 var(--d-line);-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}`,
  `.k-tile[data-move]{cursor:grab}@media (hover:hover){.k-tile:hover{box-shadow:inset 0 1.5px 0 var(--d-hi),0 4px 0 var(--d-line)}}`,
  `.k-tile-open{display:block;width:100%;padding:0 26px 0 0;border:0;background:none;font:inherit;font-size:14px;font-weight:700;line-height:1.4;color:var(--d-ink);text-align:left;cursor:inherit;overflow-wrap:anywhere}`,
  `.k-tile-open>span{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden}.k-tile-open::after{content:"";position:absolute;inset:0;border-radius:14px}.k-tile-open:focus{outline:none}.k-tile-open:focus-visible::after{box-shadow:0 0 0 2px var(--d-accent)}`,
  `button.k-tile-open{cursor:pointer}.k-tile[data-move] button.k-tile-open{cursor:grab}`,
  `.k-tile-line{margin:4px 0 0;font-size:13px;line-height:1.45;color:var(--d-soft);display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;overflow-wrap:anywhere}`,
  `.k-tile-facts{display:flex;flex-wrap:wrap;align-items:center;gap:4px 10px;margin-top:8px;font-size:12px;color:var(--d-muted)}.k-tile-facts>span{min-width:0;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}`,
  `.k-tile-more{position:absolute;z-index:1;top:2px;right:2px;width:36px;height:36px;padding:0;border:0;border-radius:12px;background:none;color:var(--d-muted);cursor:pointer}.k-tile-more::before{content:"";display:block;width:3.5px;height:3.5px;margin:auto;border-radius:9px;background:currentColor;box-shadow:-6px 0 0 currentColor,6px 0 0 currentColor}`,
  `.k-tile-more:hover{color:var(--d-ink)}.k-tile-more:focus-visible{outline:2px solid var(--d-accent);outline-offset:-4px}@media (pointer:coarse){.k-tile-more{width:44px;height:44px}.k-tile-open{padding-right:34px}}`,
  `.k-tile[data-held]{position:fixed;z-index:60;margin:0;pointer-events:none;cursor:grabbing;transition:none;box-shadow:inset 0 1.5px 0 var(--d-hi),0 4px 0 var(--d-line),0 14px 30px rgba(43,33,24,.22)}`,
  `.k-slot{border-radius:14px;background:color-mix(in srgb,var(--d-line) 55%,transparent)}`,
  `.k-board[data-dragging] .k-col:not([data-can]){opacity:.5}.k-col[data-over]{box-shadow:inset 0 0 0 2px var(--d-accent)}`,
  `.k-more-cards{display:block;width:100%;min-height:40px;margin-top:6px;border:0;border-radius:12px;background:none;font:inherit;font-size:13px;font-weight:700;color:var(--d-soft);cursor:pointer}.k-more-cards:hover{color:var(--d-ink)}`,
  `.k-say{position:fixed;z-index:55;left:16px;right:16px;bottom:calc(18px + env(safe-area-inset-bottom));width:fit-content;max-width:calc(100% - 32px);margin:0 auto;display:flex;align-items:center;gap:14px;padding:10px 16px;border-radius:16px;background:var(--d-ink);color:var(--d-bg);font-size:14px;font-weight:700;box-shadow:0 4px 12px rgba(43,33,24,.2);animation:k-say .22s ease-out}.k-say>span{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}`,
  `.k-say>button{flex:none;min-height:32px;margin:-4px -6px -4px 0;padding:0 8px;border:0;border-radius:10px;background:none;font:inherit;font-weight:800;color:inherit;text-decoration:underline;text-underline-offset:3px;cursor:pointer}.k-say>button:focus-visible{outline:2px solid var(--d-accent)}@keyframes k-say{from{opacity:0;transform:translateY(6px)}}`,
  `.k-board-head{display:flex;align-items:center;gap:12px}.k-board-head>.k-chips{flex:1;min-width:0;flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none;margin:-4px 0;padding:4px 0}.k-board-head>.k-chips::-webkit-scrollbar{display:none}.k-board-head>.k-chips>*{flex:none}.k-board-head>.k-btn{flex:none;margin-left:auto}`,
  `.k-board-note{margin:0;font-size:14px;color:var(--d-soft)}`,
  `@media (max-width:719px){.k-board{grid-auto-flow:row}.k-app.wide:has(.k-board){padding-bottom:72px}}`,
  `@media (prefers-reduced-motion:reduce){.k-say{animation:none}.k-col,.k-col-head::after{transition:none}}`,
].join("");

/** Inside the bridge: kitBoard, kitTaskBoard and ago, on its `ducter`, `B` (lang). */
export const APP_BOARD_JS = String.raw`
var KZ=/^zh/i.test(B.lang||"");
var KW=KZ?{to:"移到「{x}」",more:"更多",undo:"撤销",none:"没有",rest:"再看 {n} 个",needs:"等你",working:"在做",going:"还没完",done:"做完",open:"打开",pause:"暂停",down:"放下",pin:"置顶",unpin:"取消置顶",all:"全部",fresh:"新任务",
said:{finish:"「{t}」做完了",later:"「{t}」做完这一轮就收",continue:"「{t}」接着做了",pause:"「{t}」暂停了",put_down:"「{t}」放下了",keep_going:"「{t}」留在前面了",pin:"「{t}」置顶了",unpin:"「{t}」不置顶了"},
back:"撤回了",wait:"先在对话里点「让它用」，就能在这里改任务",limit:"动得太快了，过一会儿再试",fail:"这次没改成，再试一次",late:"过了能撤销的时间",unread:"这次没读到你的任务，过会儿会再试",waitread:"在对话里点头以后，这里就有你的任务",nothing:"现在没有任务",dead:"没做成",dropped:"放下了",last:"这一轮做完就收",now:"刚刚",min:"{n} 分钟前",hour:"{n} 小时前",yest:"昨天",sum:["等你 {n}","在做 {n}","，"]}
:{to:"Move to {x}",more:"More",undo:"Undo",none:"None",rest:"Show {n} more",needs:"Needs you",working:"Working",going:"Still going",done:"Finished",open:"Open",pause:"Pause",down:"Put down",pin:"Pin",unpin:"Unpin",all:"All",fresh:"New task",
said:{finish:"“{t}” is finished",later:"“{t}” finishes after this round",continue:"“{t}” continues",pause:"“{t}” is paused",put_down:"“{t}” is put down",keep_going:"“{t}” stays in front",pin:"“{t}” is pinned",unpin:"“{t}” is unpinned"},
back:"Undone",wait:"Tap Let it in the conversation first, then you can change tasks here",limit:"That was too fast. Try again in a moment",fail:"That didn't go through. Try again",late:"It's too late to undo",unread:"Your tasks couldn't be read just now. It tries again soon",waitread:"Your tasks show here once you allow it in the conversation",nothing:"No tasks right now",dead:"Failed",dropped:"Put down",last:"Finishes after this round",now:"just now",min:"{n} min ago",hour:"{n} h ago",yest:"yesterday",sum:["{n} need you","{n} working",", "]};
function kEl(tag,cls,text){var e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined&&text!==null)e.textContent=String(text);return e;}
function kStill(){return !!(window.matchMedia&&matchMedia("(prefers-reduced-motion:reduce)").matches);}
function ago(iso){var t=Date.parse(iso);if(!t)return "";var m=Math.floor((Date.now()-t)/60000);if(m<1)return KW.now;if(m<60)return KW.min.replace("{n}",m);
var d=new Date(t),n=new Date();if(m<1440&&d.getDate()===n.getDate())return KW.hour.replace("{n}",Math.floor(m/60));
var y=new Date(n);y.setDate(n.getDate()-1);if(d.toDateString()===y.toDateString())return KW.yest;return (d.getMonth()+1)+"/"+d.getDate();}
var kSayT=0;
function kSay(text,undo){var o=document.querySelector(".k-say");if(o)o.remove();clearTimeout(kSayT);var b=kEl("div","k-say");b.setAttribute("role","status");b.appendChild(kEl("span","",text));
if(undo){var u=kEl("button","k-say-undo",KW.undo);u.type="button";u.onclick=function(){b.remove();undo();};b.appendChild(u);}
document.body.appendChild(b);kSayT=setTimeout(function(){b.remove();},undo?8000:4000);}
var kMenuShut=null;
function kMenu(at,items){if(kMenuShut)kMenuShut(false);var m=kEl("div","k-menu");m.setAttribute("role","menu");
function shut(back){if(!kMenuShut)return;kMenuShut=null;m.remove();document.removeEventListener("pointerdown",away,true);removeEventListener("resize",shut2);if(back)at.focus();}
function shut2(){shut(false);}function away(e){if(!m.contains(e.target)){if(at.contains(e.target))e.stopPropagation();shut(false);}}
items.forEach(function(i){var b=kEl("button","k-menu-item",i.label);b.type="button";b.setAttribute("role","menuitem");b.onclick=function(){shut(true);i.run();};m.appendChild(b);});
document.body.appendChild(m);var r=at.getBoundingClientRect(),w=m.offsetWidth,h=m.offsetHeight,top=r.bottom+4;if(top+h>innerHeight-8&&r.top-4-h>8)top=r.top-4-h;
m.style.top=Math.max(8,Math.min(top,innerHeight-8-h))+"px";m.style.left=Math.max(8,Math.min(r.right-w,innerWidth-8-w))+"px";kMenuShut=shut;
document.addEventListener("pointerdown",away,true);addEventListener("resize",shut2);var bs=[].slice.call(m.children);if(bs[0])bs[0].focus();
m.onkeydown=function(e){var i=bs.indexOf(document.activeElement);if(e.key==="ArrowDown"||e.key==="ArrowUp"){e.preventDefault();bs[(i+(e.key==="ArrowDown"?1:-1)+bs.length)%bs.length].focus();}else if(e.key==="Escape"||e.key==="Tab"){e.preventDefault();e.stopPropagation();shut(true);}};}
function kitBoard(el,o){el=typeof el==="string"?document.querySelector(el):el;if(!el)throw new Error("ducter.board: no such element");o=o||{};
var cols=(o.columns||[]).map(function(c){return {id:String(c.id),title:String(c.title==null?c.id:c.title),state:c.state,fold:!!c.fold,max:c.max>0?c.max:0,empty:c.empty};});
var items=(o.items||[]).slice(),held=null,later=null,busy={},full={},shut={};cols.forEach(function(c){if(c.fold)shut[c.id]=true;});
el.classList.add("k-board");el.textContent="";
cols.forEach(function(c){var s=kEl("section","k-col");s.setAttribute("data-col",c.id);s.setAttribute("aria-label",c.title);if(c.fold)s.setAttribute("data-shut","");
var h=kEl(c.fold?"button":"div","k-col-head");var k=kEl("span","k-mark");if(c.state)k.setAttribute("data-state",c.state);h.appendChild(k);h.appendChild(kEl("span","",c.title));c.n=kEl("span","k-count","0");h.appendChild(c.n);
if(c.fold){h.type="button";h.setAttribute("aria-expanded","false");h.onclick=function(){shut[c.id]=!shut[c.id];h.setAttribute("aria-expanded",String(!shut[c.id]));s.toggleAttribute("data-shut",!!shut[c.id]);};}
c.ul=kEl("ul","k-cards");c.ul.setAttribute("data-empty",c.empty||KW.none);c.more=kEl("button","k-more-cards");c.more.type="button";c.more.onclick=function(){full[c.id]=true;draw();};
s.appendChild(h);s.appendChild(c.ul);s.appendChild(c.more);c.el=s;el.appendChild(s);});
var tiles={};
function can(it,to){if(!o.onMove||busy[it.id]||String(it.column)===to)return false;return o.canMove?!!o.canMove(it,to):true;}
function moves(it){return cols.filter(function(c){return can(it,c.id);});}
function tile(it){var li=tiles[it.id],sig=JSON.stringify([it.title,it.line,it.facts,it.state,it.stateText,it.column,!!busy[it.id]]);
if(!li){li=kEl("li","k-tile");li.setAttribute("data-id",it.id);tiles[it.id]=li;li.addEventListener("pointerdown",function(e){grab(e,li);});}
li.kItem=it;if(moves(it).length)li.setAttribute("data-move","");else li.removeAttribute("data-move");
if(li.kSig===sig)return li;li.kSig=sig;var hadFocus=li.contains(document.activeElement)?document.activeElement.className:"";li.textContent="";
var t=kEl(o.onOpen?"button":"div","k-tile-open");if(o.onOpen){t.type="button";t.onclick=function(){if(li.kDragged){li.kDragged=false;return;}o.onOpen(li.kItem);};}t.appendChild(kEl("span","",it.title));li.appendChild(t);
if(it.line)li.appendChild(kEl("p","k-tile-line",it.line));
var fs=(it.facts||[]).filter(Boolean);if(fs.length||it.stateText){var f=kEl("div","k-tile-facts");if(it.stateText){var s=kEl("span","k-state",it.stateText);if(it.state)s.setAttribute("data-state",it.state);f.appendChild(s);}fs.forEach(function(x){f.appendChild(kEl("span","",x));});li.appendChild(f);}
if(o.onMove||o.menu){var b=kEl("button","k-tile-more");b.type="button";b.setAttribute("aria-label",KW.more+" "+it.title);b.setAttribute("aria-haspopup","menu");b.onclick=function(e){e.stopPropagation();var i=li.kItem,xs=moves(i).map(function(c){return {label:KW.to.replace("{x}",c.title),run:function(){move(i,c.id);}};}).concat(o.menu?o.menu(i)||[]:[]);if(xs.length)kMenu(b,xs);};li.appendChild(b);}
if(hadFocus){var again=li.querySelector("."+hadFocus.split(" ")[0]);if(again)again.focus({preventScroll:true});}
return li;}
function draw(){if(held){later=true;return;}var was={};if(!kStill())Object.keys(tiles).forEach(function(id){if(tiles[id].isConnected)was[id]=tiles[id].getBoundingClientRect();});
var live={};cols.forEach(function(c){var xs=items.filter(function(i){return String(i.column)===c.id;}),cut=c.max&&!full[c.id]&&xs.length>c.max?xs.slice(0,c.max):xs;c.n.textContent=xs.length;
cut.forEach(function(it,i){live[it.id]=true;var li=tile(it);if(c.ul.children[i]!==li)c.ul.insertBefore(li,c.ul.children[i]||null);});while(c.ul.children.length>cut.length)c.ul.lastChild.remove();
c.more.style.display=cut.length<xs.length?"":"none";c.more.textContent=KW.rest.replace("{n}",xs.length-cut.length);});
Object.keys(tiles).forEach(function(id){if(!live[id]){tiles[id].remove();delete tiles[id];}});
Object.keys(was).forEach(function(id){var li=tiles[id];if(!li||!li.animate)return;var n=li.getBoundingClientRect(),x=was[id].left-n.left,y=was[id].top-n.top;if(n.width&&was[id].width&&(x||y))li.animate([{transform:"translate("+x+"px,"+y+"px)"},{transform:"none"}],{duration:240,easing:"cubic-bezier(.2,.9,.3,1.15)"});});}
function move(it,to){var from=it.column;if(!can(it,to))return;busy[it.id]=true;it.column=to;draw();
Promise.resolve().then(function(){return o.onMove(it,to,from);}).then(function(r){delete busy[it.id];if(r===false)back(it,from,to);else draw();},function(){delete busy[it.id];back(it,from,to);});}
function back(it,from,to){var now=items.filter(function(x){return x.id===it.id;})[0];if(now&&now.column===to)now.column=from;draw();}
function grab(e,li){if(e.button||held||!li.hasAttribute("data-move")||e.target.closest(".k-tile-more"))return;var x0=e.clientX,y0=e.clientY,touch=e.pointerType!=="mouse",id=e.pointerId,hold=0,slot,over=null,px=x0,py=y0,raf=0,box;li.kDragged=false;
function lift(){held=li;box=li.getBoundingClientRect();slot=kEl("li","k-slot");slot.style.height=box.height+"px";li.after(slot);li.setAttribute("data-held","");li.style.width=box.width+"px";el.setAttribute("data-dragging","");
cols.forEach(function(c){if(can(li.kItem,c.id)||String(li.kItem.column)===c.id)c.el.setAttribute("data-can","");});place();roll();}
function place(){li.style.left=(box.left+px-x0)+"px";li.style.top=(box.top+py-y0)+"px";if(!kStill())li.style.transform="rotate(1.2deg) scale(1.02)";var u=document.elementFromPoint(px,py),c=u&&u.closest?u.closest(".k-col"):null;if(c&&(!el.contains(c)||!can(li.kItem,c.getAttribute("data-col"))))c=null;if(c!==over){if(over)over.removeAttribute("data-over");over=c;if(over)over.setAttribute("data-over","");}}
function roll(){if(!held)return;var m=64,d=py<m?py-m:py>innerHeight-m?py-innerHeight+m:0;if(d){scrollBy(0,d/5);place();}raf=requestAnimationFrame(roll);}
function mv(e){if(e.pointerId!==id)return;px=e.clientX;py=e.clientY;if(held)return place();var far=Math.hypot(px-x0,py-y0);if(touch){if(far>10)end();}else if(far>5)lift();}
function tm(e){if(held)e.preventDefault();}
function key(e){if(e.key==="Escape"&&held){e.preventDefault();e.stopPropagation();over=null;end();}}
function up(e){if(e.pointerId!==id)return;end();}
function no(e){if(e.pointerId!==id)return;over=null;end();}
function end(){clearTimeout(hold);cancelAnimationFrame(raf);document.removeEventListener("pointermove",mv);document.removeEventListener("pointerup",up);document.removeEventListener("pointercancel",no);document.removeEventListener("touchmove",tm);document.removeEventListener("keydown",key,true);if(!held)return;
var to=over&&over.getAttribute("data-col"),r=li.getBoundingClientRect();held=null;li.kDragged=true;setTimeout(function(){li.kDragged=false;},60);li.removeAttribute("data-held");li.style.cssText="";slot.replaceWith(li);el.removeAttribute("data-dragging");cols.forEach(function(c){c.el.removeAttribute("data-can");c.el.removeAttribute("data-over");});later=null;
if(to)move(li.kItem,to);else draw();var n=li.getBoundingClientRect();if(li.isConnected&&li.animate&&!kStill()&&n.width)li.animate([{transform:"translate("+(r.left-n.left)+"px,"+(r.top-n.top)+"px)"},{transform:"none"}],{duration:220,easing:"cubic-bezier(.2,.9,.3,1.1)"});}
document.addEventListener("pointermove",mv);document.addEventListener("pointerup",up);document.addEventListener("pointercancel",no);document.addEventListener("touchmove",tm,{passive:false});document.addEventListener("keydown",key,true);
if(touch){li.addEventListener("contextmenu",function(e){e.preventDefault();},{once:true});hold=setTimeout(lift,320);}}
draw();return {set:function(xs){items=(xs||[]).map(function(x){var h=busy[x.id]&&items.filter(function(y){return y.id===x.id;})[0];return h?Object.assign({},x,{column:h.column}):x;});draw();},say:kSay};}
function kitTaskBoard(el,o){el=typeof el==="string"?document.querySelector(el):el;if(!el)throw new Error("ducter.taskBoard: no such element");o=o||{};var name=o.read||"tasks",all=[],pick="",known=false;
el.textContent="";var head=kEl("div","k-board-head"),chips=kEl("div","k-chips"),note=kEl("p","k-board-note"),body=kEl("div");el.style.display="flex";el.style.flexDirection="column";el.style.gap="14px";
var add=kEl("button","k-btn primary",KW.fresh);add.type="button";add.onclick=function(){ducter.open({newTask:{text:""}});};head.appendChild(chips);head.appendChild(add);el.appendChild(head);el.appendChild(note);el.appendChild(body);note.setAttribute("role","status");
var ACT={working:"continue",going:"keep_going",done:"finish"};
function act(t,a){return ducter.act({act:a,task:t.id}).then(function(r){r=r||{};var said=KW.said[r.later?"later":a].replace("{t}",t.title.length>18?t.title.slice(0,17)+"…":t.title);kSay(said,r.undo?function(){ducter.act({undo:r.undo}).then(function(){kSay(KW.back);},function(e){kSay(e.why==="failed"?KW.late:KW.fail);});}:null);return r;},
function(e){kSay(e.why==="waiting"?KW.wait:e.why==="limit"?KW.limit:KW.fail);throw e;});}
function quiet(p){p.then(function(){},function(){});}
var b=kitBoard(body,{columns:[{id:"needs",title:KW.needs,state:"needs"},{id:"working",title:KW.working,state:"working"},{id:"going",title:KW.going,state:"waiting"},{id:"done",title:KW.done,state:"done",max:o.finished>0?o.finished:12,fold:innerWidth<720}],
canMove:function(i,to){var t=i.task;if(t.ending)return false;if(to==="needs")return false;if(to==="working")return i.column==="going"||i.column==="done"||(i.column==="needs"&&t.state!=="needs_you");if(to==="going")return i.column==="done";return to==="done";},
onMove:function(i,to){return act(i.task,ACT[to]).then(function(r){return !r.later;});},onOpen:function(i){ducter.open({taskId:i.id});},
menu:function(i){var t=i.task,m=[{label:KW.open,run:function(){ducter.open({taskId:i.id});}}];if(t.state==="working")m.push({label:KW.pause,run:function(){quiet(act(t,"pause"));}});m.push({label:t.pinned?KW.unpin:KW.pin,run:function(){quiet(act(t,t.pinned?"unpin":"pin"));}});if(i.column!=="done")m.push({label:KW.down,run:function(){quiet(act(t,"put_down"));}});return m;}});
function short(ps){var last={};ps.forEach(function(p){var k=p.split("/").pop();last[k]=(last[k]||0)+1;});var out={};ps.forEach(function(p){var k=p.split("/").pop();out[p]=last[k]>1?p:k;});return out;}
function draw(){var xs=o.filter?all.filter(o.filter):all,ps={};xs.forEach(function(t){if(t.project)ps[t.project]=(ps[t.project]||0)+1;});var brief=short(Object.keys(ps)),names=Object.keys(ps).sort(function(a,z){return ps[z]-ps[a];}).slice(0,5);if(pick&&names.indexOf(pick)<0)pick="";
chips.textContent="";if(names.length>1)[""].concat(names).forEach(function(p){var c=kEl("button","k-chip",p?brief[p]:KW.all);c.type="button";c.setAttribute("aria-pressed",String(p===pick));c.onclick=function(){pick=p;draw();};chips.appendChild(c);});
var show=pick?xs.filter(function(t){return t.project===pick;}):xs;show=show.slice().sort(function(a,z){return (z.pinned?1:0)-(a.pinned?1:0);});
b.set(show.map(function(t){var s=t.ending?KW.last:t.state==="failed"?KW.dead:t.state==="dropped"?KW.dropped:"";return {id:t.id,column:t.stage,title:t.title,line:t.stage==="done"?"":t.line,stateText:s,state:t.state==="failed"?"failed":"waiting",facts:[t.pinned?KZ?"已置顶":"Pinned":"",pick?"":brief[t.project],t.agent,ago(t.updatedAt)],task:t};}));
var n=function(s){return xs.filter(function(t){return t.stage===s;}).length;},say=[];if(n("needs"))say.push(KW.sum[0].replace("{n}",n("needs")));if(n("working"))say.push(KW.sum[1].replace("{n}",n("working")));if(known)ducter.summary(say.length?say.join(KW.sum[2]):KW.nothing);}
note.hidden=true;ducter.watch(name,function(v){known=true;all=Array.isArray(v)?v:[];note.hidden=all.length>0;note.textContent=KW.nothing;draw();},function(e){if(known&&e.why!=="waiting")return;note.hidden=false;note.textContent=e.why==="waiting"?KW.waitread:KW.unread;});
setInterval(function(){if(known)draw();},60000);return {draw:draw};}
`;
