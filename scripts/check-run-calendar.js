const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const src=fs.readFileSync('venia-control-panel-v1.html','utf8');
const cut=(a,b)=>{const i=src.indexOf(a),j=src.indexOf(b,i);assert.ok(i>=0 && j>i,a);return src.slice(i,j);};
const line=prefix=>src.split('\n').find(l=>l.startsWith(prefix));
const d={id:'run',ms:{proto:{date:'2027-03-10'},extra_qa:{label:'Final QC',date:'2027-03-18',spanDays:2}},msBase:{proto:'2027-03-09'}};
const dateInput={value:d.ms.proto.date};
const c={window:{},Date,RS_DRAFT:d,document:{getElementById:()=>dateInput},rsMsDone:()=>false,rsStepOn:()=>true,
  rsDerivedDone:(_,k)=>k==='fit' ? 'From the sample log' : '',veniaDate:v=>v,
  rsStepLabel:(d,k)=>d.ms[k]?.label || k,slEsc:s=>String(s).replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;'),
  rsReadForm:()=>{d.ms.proto.date=dateInput.value;},rsRender:()=>{},showToast:s=>{throw Error(s);}};
const fn=vm.runInNewContext([
  line('function rsIso('),line('function rsBack('),line('function rsDaysBetween('),line('function rsCustomStep('),
  cut('function rsCalendarIso(', 'window.rsStage = function'),
  '({rsBarStart,rsBarDates,rsGanttDates,rsGanttHTML})'
].join('\n'),c);
const dates=(...args)=>Array.from(fn.rsBarDates(...args));
assert.deepEqual(dates('2027-03-12','2027-03-16','move',2),['2027-03-14','2027-03-18']);
assert.deepEqual(dates('2027-03-12','2027-03-16','left',8),['2027-03-16','2027-03-16']);
assert.deepEqual(dates('2027-03-12','2027-03-16','right',-8),['2027-03-12','2027-03-12']);
assert.equal(fn.rsBarStart(d.ms.extra_qa,'2027-03-10'),'2027-03-16');
fn.rsGanttDates('proto','2027-03-10','2027-03-14');
assert.equal(d.ms.proto.date,'2027-03-14');
assert.equal(d.ms.proto.spanDays,4);
assert.equal(d.ms.extra_qa.date,'2027-03-18');
assert.equal(d.msBase.proto,'2027-03-09');
const html=fn.rsGanttHTML(d,[['proto'],['extra_qa']],([k])=>'<input id="control-'+k+'">');
assert.equal((html.match(/id="control-proto"/g)||[]).length,1);
assert.match(html,/First plan: 2027-03-09/);
assert.match(html,/Start date for Final QC/);
assert.match(html,/data-edge="left".*data-edge="right"/);
assert.match(html,/id="rs-g-edit-proto"[^>]*aria-expanded="false"/);
assert.ok(html.indexOf('data-k="proto"') < html.indexOf('id="rs-g-editor-proto"'));
const editing = fn.rsGanttHTML(d,[['proto']],() => '',new Set(['proto']));
assert.match(editing,/id="rs-g-edit-proto"[^>]*aria-expanded="true"/);
const blank = fn.rsGanttHTML({ ms: {} }, [['proto']], () => '<input id="finish">');
assert.match(blank, /id="finish"/);
assert.match(blank, /class="rs-gantt is-undated"/);
assert.doesNotMatch(blank, /class="rs-g-(?:track|today|ticks)\b/);
const partlyDated = fn.rsGanttHTML(
  { ms: { proto: { date: '2027-03-14' }, fit: {} } },
  [['proto'], ['fit']],
  ([key]) => '<input id="finish-' + key + '">'
);
assert.match(partlyDated, /class="rs-g-track" data-k="proto"/);
assert.match(partlyDated, /id="finish-fit"/);
assert.doesNotMatch(partlyDated, /class="rs-g-track" data-k="fit"/);
assert.match(partlyDated, /<time datetime="2027-03-09" style="left:0%">Mar 9<\/time>/);
assert.match(partlyDated, /<time datetime="2027-03-17" style="left:100%">Mar 17<\/time>/);
assert.match(partlyDated, /class="rs-g-months"[^\n]*Mar 2027/);
assert.match(partlyDated, /class="rs-g-grid"/);
assert.match(partlyDated, /id="rs-msd-proto"[^>]*aria-label="Done: proto"/);
assert.match(partlyDated, /id="rs-msd-fit"[^>]*checked disabled/);
assert.ok(partlyDated.indexOf('id="rs-msd-proto"') < partlyDated.indexOf('id="rs-g-editor-proto"'));
console.log('PASS run calendar: move, both resize edges, DST, exact dates, baseline and shared milestone rows');
console.log('PASS undated rows remain editable, a single bar gets labeled ticks, and completion is available in the main rows');

const productionContext = {
  ...c,
  STATE: { styles: [{id:'coat',name:'Coat'},{id:'shirt',name:'Shirt'},{id:'closed',name:'Closed style'}] },
  PO_STATUSES: { draft:'Draft', placed:'Placed' },
  poOpen: p => !['received','cancelled'].includes(p.status),
  rsIsRun: p => p.kind==='restock',
  rsSteps: p => Object.keys(p.ms||{}).filter(k => p.stepSet?.[k] !== false),
  tlPlainLane: p => p.exFactory ? [{to:p.exFactory}] : []
};
const overview = vm.runInNewContext([
  line('function rsIso('),line('function rsBack('),line('function rsDaysBetween('),line('function rsCustomStep('),
  cut('function rsCalendarIso(', 'window.rsStage = function'),
  cut('function productionStyleOrder(', 'function renderProduction('),
  'productionStylesHTML'
].join('\n'),productionContext);
const orders = [
  {id:'run-1',kind:'restock',styleId:'coat',season:'SS27',status:'draft'},
  {id:'run-2',kind:'restock',styleId:'coat',season:'SS27',status:'placed',inStockBy:'2099-04-12',
    ms:{cut:{date:'2099-04-02',spanDays:2},fit:{date:'2099-01-01'}},stepSet:{fit:false}},
  {id:'garment-po',season:'FW27',status:'placed',exFactory:'2099-04-03',items:[{styleId:'coat'},{styleId:'shirt'},{styleId:'shirt'}]},
  {id:'closed-po',status:'received',styleId:'closed'},
  {id:'fabric-po',type:'fabric',status:'placed',styleId:'closed'}
];
const overviewHTML = overview(orders);
assert.equal((overviewHTML.match(/<strong>Coat<\/strong>/g)||[]).length,1);
assert.equal((overviewHTML.match(/data-order="garment-po"/g)||[]).length,2);
assert.match(overviewHTML,/data-order="run-1" data-start="" data-end=""/);
assert.match(overviewHTML,/data-order="run-2" data-start="2099-03-31" data-end="2099-04-12"/);
assert.match(overviewHTML,/data-order="garment-po" data-start="2099-04-03" data-end="2099-04-03"/);
assert.match(overviewHTML,/rsOpen\(this.dataset.order\)/);
assert.match(overviewHTML,/poOpenModal\(this.dataset.order\)/);
assert.doesNotMatch(overviewHTML,/Closed style|closed-po|fabric-po/);
assert.doesNotMatch(overview(orders,'SS27'),/Shirt|garment-po/);
console.log('PASS Production timeline groups runs and garment POs by style, uses recorded dates, and includes undated work');
