/**
 * Read-only finance forecast presentation. Does not write to Firestore.
 * The month-end cash model is the sole source of financial numbers.
 */
import {computeCashPositionTable} from "./cashflow-model.js?v=21";

export function createCashflowForecastUI({money,monthLabel}){
  const metricDefs=[
    {key:"income",label:"Gelir",color:"#4285e9"},
    {key:"totalExpenses",label:"Toplam harcama",color:"#eb667c"},
    {key:"monthlyNet",label:"Aylık net fark",color:"#12a681"},
    {key:"closingSavings",label:"Toplam birikim",color:"#9a70e9"},
    {key:"closingOverdraft",label:"Ek Hesap borcu",color:"#e59b41"},
    {key:"closingCardDebt",label:"Ödenmemiş kart borcu",color:"#e35f78"},
    {key:"cardPayments",label:"Kart ödemesi (plan)",color:"#248de4"},
    {key:"overdraftRepaid",label:"Ek Hesap geri ödemesi",color:"#db9137"},
    {key:"statementTotal",label:"Sonraki vade kart borcu",color:"#17aab3"},
    {key:"minimum",label:"Sonraki vade kart asgarisi",color:"#8b99af"},
    {key:"cashExpenses",label:"Nakit gider",color:"#cd6fa8"},
    {key:"loans",label:"Krediler",color:"#7a8b3a"}
  ];
  const available=new Map(metricDefs.map(m=>[m.key,m]));
  const visible=new Set(["income","totalExpenses","monthlyNet","closingSavings"]);
  const compactNumber=new Intl.NumberFormat("tr-TR",{notation:"compact",maximumFractionDigits:1});
  let data=[],futureData=[],modal=null,previousFocus=null;
  let chartRange={start:null,end:null};
  const chartData=()=>futureData.filter(r=>
    (!chartRange.start||r.month>=chartRange.start)&&
    (!chartRange.end||r.month<=chartRange.end));

  const numeric=x=>Number.isFinite(Number(x))?Number(x):0;
  const signed=x=>(x<0?"−":"")+money(Math.abs(x));
  const colorClass=x=>x<0?"cf-month-delta-negative":x>0?"cf-month-delta-positive":"";
  const period=x=>monthLabel(x);
  const shortMonth=x=>{
    const parts=String(x).split("-");
    const names=["Oca","Şub","Mar","Nis","May","Haz","Tem","Ağu","Eyl","Eki","Kas","Ara"];
    return names[Number(parts[1])-1]||"–";
  };
  const metricValue=(r,key)=>{
    if(key==="statementTotal")return r.card.statementTotal;
    return numeric(r[key]);
  };
  const detail=(label,value,css="",source="plan",month="")=>
    '<div class="cf-mobile-metric" data-source="'+source+'" data-source-month="'+month+
    '" title="Kaynağı açmak için çift tıkla"><span>'+label+'</span><strong class="'+css+'">'+value+'</strong></div>';

  function table(){
    return '<div class="cf-forecast-scroll cf-forecast-desktop" role="region" tabindex="0" aria-label="12 aylık detaylı nakit tablosu, yatay kaydırılabilir">'+
      '<p class="cf-muted" style="margin:8px 0">Bilgi: sütun değerlerine çift tıklayarak verinin geldiği sayfaya gidebilirsin.</p>'+
      '<table class="cf-table cf-compact-forecast"><thead><tr>'+
      '<th>Gelir / harcama ayı</th><th>Gelir</th><th>Krediler</th>'+
      '<th>Faizli devreden kart borcu</th><th>Ay içi kart harcaması</th>'+
      '<th>Gelecek taksitler</th><th>Kart ödeme hedefi</th><th>Gelecek ay asgari</th>'+
      '<th>Planlanan kart ödemesi</th><th>Ödenmeden kalan kart</th><th>Nakit gider</th>'+
      '<th>Devreden Ek Hesap</th><th>Ek Hesap geri ödemesi</th><th>Toplam nakit çıkışı</th>'+
      '<th>Sonraki aya Ek Hesap</th><th>Aylık net (Gelir − Harcama)</th>'+
      '<th>Toplam birikim</th></tr></thead><tbody>'+
      data.map(r=>{
        const paidMonth=period(r.dueMonth);
        const verified=r.card.hasVerified?" · Banka ekstresi":"";
        return '<tr data-forecast-month="'+r.month+'" class="'+(r.closingOverdraft>0?"cf-overdraft-month":r.closingSavings>0?"cf-savings-month":"")+'">'+
          '<td><strong>'+period(r.month)+'</strong><small>Kart vadesi: '+paidMonth+'</small></td>'+
          '<td>'+money(r.income)+'</td><td>'+money(r.loans)+'</td>'+
          '<td>'+money(r.card.carryover)+'</td>'+
          '<td>'+money(r.card.purchases)+'</td>'+
          '<td>'+money(r.card.installments)+'</td>'+
          '<td><strong>'+money(r.card.statementTotal)+'</strong><small>'+verified+'</small></td>'+
          '<td>'+money(r.minimum)+'</td>'+
          '<td>'+money(r.cardPayments)+'</td>'+
          '<td class="'+(r.closingCardDebt>0?"cf-bad":"") +'"><strong>'+money(r.closingCardDebt)+'</strong></td>'+
          '<td>'+money(r.cashExpenses)+'</td>'+
          '<td>'+(r.netOpening<0?signed(r.netOpening):money(0))+'</td>'+
          '<td>'+money(r.overdraftRepaid)+'</td>'+
          '<td><strong>'+money(r.totalExpenses)+'</strong></td>'+
          '<td class="'+(r.closingOverdraft>0?"cf-bad":"")+'">'+
            (r.closingOverdraft>0?signed(-r.closingOverdraft):money(0))+'</td>'+
          '<td class="'+colorClass(r.monthlyNet)+'"><strong>'+signed(r.monthlyNet)+'</strong></td>'+
          '<td class="'+(r.closingSavings>0?"cf-good":"")+'"><strong>'+money(r.closingSavings)+'</strong></td></tr>';
      }).join('')+'</tbody></table></div>';
  }

  function mobileCards(){
    return '<div class="cf-mobile-forecast" aria-label="Ay bazında özet">'+
      data.map((r,index)=>{
        const card=r.card;
        const fields=[
          ["Gelir",money(r.income)],
          ["Krediler",money(r.loans)],
          ["Faizli devreden kart borcu",money(card.carryover)],
          ["Ay içi kart harcaması",money(card.purchases)],
          ["Gelecek taksitler",money(card.installments)],
          ["Sonraki vade kart ödeme hedefi",money(card.statementTotal)],
          ["Gelecek ay asgari",money(r.minimum)],
          ["Planlanan kart ödemesi",money(r.cardPayments)],
          ["Ödenmeden kalan kart",money(r.closingCardDebt)],
          ["Nakit gider",money(r.cashExpenses)],
          ["Devreden Ek Hesap",r.netOpening<0?signed(r.netOpening):money(0)],
          ["Ek Hesap geri ödemesi",money(r.overdraftRepaid)],
          ["Toplam nakit çıkışı",money(r.totalExpenses)],
          ["Sonraki aya Ek Hesap",r.closingOverdraft>0?signed(-r.closingOverdraft):money(0)],
          ["Aylık net fark",signed(r.monthlyNet)],
          ["Toplam birikim",money(r.closingSavings)]
        ];
        return '<details class="cf-mobile-month"><summary>'+
          '<span class="cf-month-headline"><strong>'+period(r.month)+'</strong>'+
          '<span class="cf-muted">Gelir/harcama dönemi · Kart vadesi: '+period(r.dueMonth)+'</span></span>'+
          '<span class="cf-month-delta-card"><span>Aylık net</span>'+
          '<strong class="'+colorClass(r.monthlyNet)+'">'+signed(r.monthlyNet)+'</strong>'+
          '<span>Toplam birikim: '+money(r.closingSavings)+'</span></span>'+
          '</summary><div class="cf-month-metrics">'+
          fields.map(([label,value],i)=>detail(label,value,
            label==="Aylık net fark"?colorClass(r.monthlyNet):"",
            ["budget","loans","card","budget","installments","statements","statements",
             "plan","plan","budget","overdraft","overdraft","plan","overdraft","plan","plan"][i],
            r.month)).join('')+
          '</div></details>';
      }).join('')+'</div>';
  }


  // Only compare a bank statement to the SAME card and SAME payment month.
  // The full forecast target may also include cards with no uploaded bank bill.
  // This is strictly read-only: never turn archived transactions into expenses.
  function statementReconciliation(overview,plan){
    if(!overview||overview.loading||overview.error||
      !Array.isArray(overview.statements)||!overview.statements.length)return "";
    const escape=value=>String(value??"").replace(/[&<>"']/g,ch=>
      ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));
    const round=value=>Math.round((Number(value)+Number.EPSILON)*100)/100;
    const byDue=new Map(data.map(r=>[r.dueMonth,r]));
    const grouped=new Map();
    for(const st of overview.statements){
      const key=st.dueMonth||"undated";
      if(!grouped.has(key))grouped.set(key,[]);
      grouped.get(key).push(st);
    }
    const snapshotBySource=new Map((plan.statementSnapshots||[])
      .filter(s=>s.sourceStatementId).map(s=>[s.sourceStatementId,s]));
    const lines=[...grouped].sort(([a],[b])=>b.localeCompare(a)).map(([dueMonth,items])=>{
      const row=byDue.get(dueMonth);
      const bankTotal=round(items.reduce((sum,st)=>sum+numeric(st.balance),0));
      const matched=items.map(st=>{
        const snapshot=snapshotBySource.get(st.id);
        const linked=!!row&&snapshot?.dueMonth===dueMonth;
        const card=linked?row.card.cards.find(c=>c.id===snapshot.cardId&&c.verified):null;
        return {st,card};
      });
      const ready=matched.filter(m=>m.card);
      const pending=matched.length-ready.length;
      const linkedBank=round(ready.reduce((sum,m)=>sum+numeric(m.st.balance),0));
      const linkedModel=round(ready.reduce((sum,m)=>sum+numeric(m.card.statementTotal),0));
      const delta=round(linkedModel-linkedBank);
      const forecastTotal=row?round(row.card.statementTotal):null;
      const outside=!row;
      const status=outside?"Plan aralığı dışında":
        pending?pending+" ekstre henüz eşleşmedi":
        Math.abs(delta)>0.01?"Eşleşen kartlarda "+signed(delta)+" fark":"Eşleşen ekstreler tutarlı";
      const statusClass=!outside&&!pending&&Math.abs(delta)<=0.01?"cf-good":"cf-bad";
      const other=forecastTotal===null?null:round(forecastTotal-linkedModel);
      const additional=other!==null&&Math.abs(other)>0.01?
        " · Diğer kart / tahmin: "+signed(other):"";
      const details='<details class="cf-more-info"><summary>Kart bazında kontrol ('+items.length+')</summary>'+
        '<div class="cf-scroll"><table class="cf-table cf-compact-table"><thead><tr>'+
        '<th>Kart / banka</th><th>Banka ekstresi</th><th>Eşleşen plan</th><th>Durum</th>'+
        '</tr></thead><tbody>'+matched.map(m=>
          '<tr><td>'+escape(m.st.cardLabel||m.st.bank||"Kart")+'</td>'+
          '<td>'+money(numeric(m.st.balance))+'</td>'+
          '<td>'+(m.card?money(m.card.statementTotal):"—")+'</td>'+
          '<td>'+(m.card?(Math.abs(round(m.card.statementTotal-numeric(m.st.balance)))<=0.01?
            "Eşleşti":"Tutar farkı"):"Aktarım / eşleştirme bekliyor")+'</td></tr>').join("")+
        '</tbody></table></div></details>';
      return '<tr><td><strong>'+escape(dueMonth==="undated"?"Ödeme tarihi eksik":period(dueMonth))+
        '</strong><small>'+(row?"Gelir/harcama: "+escape(period(row.month)):"Eşleşen plan dönemi yok")+'</small></td>'+
        '<td><strong>'+money(bankTotal)+'</strong></td>'+
        '<td>'+(forecastTotal===null?"—":money(forecastTotal))+'</td>'+
        '<td>'+(ready.length?money(linkedModel):"—")+'<small>'+
           ready.length+'/'+items.length+' kart eşleşti'+escape(additional)+'</small></td>'+
        '<td class="'+statusClass+'">'+escape(status)+details+'</td></tr>';
    }).join("");
    return '<section class="cf-statement-reconciliation" aria-label="Ekstre ve nakit planı mutabakatı">'+
      '<h4>Ekstre ↔ Nakit planı mutabakatı</h4>'+
      '<p class="cf-muted">Ekstreler ödeme ayına; gelir, krediler ve harcamalar ait oldukları aya göre gösterilir. '+
      'Örneğin Kasım geliri ile Aralık vadeli kart ekstresi aynı nakit tahsis satırındadır. '+
      'Kart hedefi başka kart tahminlerini de içerebilir: tüm hedef ile banka toplamının farkı tek başına eksik borç değildir. '+
      'Mutabakat yalnızca aynı ekstreye bağlanan kartlarda yapılır.</p>'+
      '<div class="cf-forecast-scroll" style="overflow-x:auto"><table class="cf-table cf-compact-table">'+
      '<thead><tr><th>Ekstre ödeme ayı</th><th>Banka ekstreleri</th>'+
      '<th>Plan kart hedefi (tüm kartlar)</th><th>Eşleşen kartların plan karşılığı</th>'+
      '<th>Kontrol / kart detayları</th></tr></thead><tbody>'+lines+'</tbody></table></div></section>';
  }

  function chartSvg(){
    const plot=chartData();
    const metrics=metricDefs.filter(m=>visible.has(m.key));
    if(!metrics.length)return '<p class="cf-muted" style="padding:24px 10px">Grafikte göstermek istediğin verileri aşağıdan seç.</p>';
    if(!plot.length)return '<p class="cf-muted">Seçili dönemde tahmin yok.</p>';
    const width=960,height=310,left=78,right=22,top=20,bottom=50;
    const pw=width-left-right,ph=height-top-bottom;
    const all=metrics.flatMap(m=>plot.map(r=>metricValue(r,m.key)));
    const low=Math.min(0,...all),high=Math.max(0,...all);
    const extent=high-low||1;
    const pad=extent*.07,min=low-pad,max=high+pad;
    const sx=i=>left+(plot.length<=1?pw/2:pw*i/(plot.length-1));
    const sy=value=>top+(max-numeric(value))/(max-min)*ph;
    const zero=sy(0);
    const grid=Array.from({length:5},(_,i)=>{
      const value=min+(max-min)*(4-i)/4,y=sy(value);
      return '<line x1="'+left+'" y1="'+y.toFixed(2)+'" x2="'+(width-right)+'" y2="'+y.toFixed(2)+
        '" stroke="currentColor" stroke-opacity=".13"/>'+
        '<text x="'+(left-12)+'" y="'+(y+4).toFixed(2)+'" text-anchor="end" font-size="12" fill="currentColor" fill-opacity=".72">'+
        compactNumber.format(value)+'</text>';
    }).join('');
    const every=Math.max(1,Math.ceil(plot.length/14));
    const xLabels=plot.map((r,i)=>i%every!==0&&i!==plot.length-1?"": 
      '<text x="'+sx(i).toFixed(1)+'" y="'+(height-19)+'" text-anchor="middle" font-size="11" fill="currentColor" fill-opacity=".78">'+
      shortMonth(r.month)+(r.month.endsWith("-01")?" '"+r.month.slice(2,4):"")+'</text>').join('');
    const lines=metrics.map(m=>{
      const points=plot.map((r,i)=>({x:sx(i),y:sy(metricValue(r,m.key)),v:metricValue(r,m.key),month:r.month}));
      const path=points.map((p,i)=>(i?"L":"M")+p.x.toFixed(2)+" "+p.y.toFixed(2)).join(" ");
      return '<path d="'+path+'" fill="none" stroke="'+m.color+'" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>'+
        points.map(p=>'<circle cx="'+p.x.toFixed(2)+'" cy="'+p.y.toFixed(2)+'" r="4" fill="'+m.color+
          '" stroke="var(--bg3)" stroke-width="1.3"><title>'+period(p.month)+' · '+m.label+': '+signed(p.v)+'</title></circle>').join('');
    }).join('');
    return '<svg role="img" aria-label="12 aylık seçili finansal göstergelerin çizgi grafiği" viewBox="0 0 '+width+' '+height+
      '" preserveAspectRatio="xMidYMid meet" xmlns="http://www.w3.org/2000/svg">'+
      '<line x1="'+left+'" x2="'+(width-right)+'" y1="'+zero.toFixed(2)+'" y2="'+zero.toFixed(2)+'" stroke="currentColor" stroke-opacity=".36" stroke-dasharray="4 4"/>'+
      grid+xLabels+lines+'</svg>';
  }

  function chart(scope){
    const chartId="cf-trend-graph-"+scope;
    const filters=metricDefs.map(m=>
      '<label><input type="checkbox" data-cf-chart-key="'+m.key+'" '+
      (visible.has(m.key)?"checked ":"")+'onchange="cfChartToggle(\''+m.key+'\',this.checked)">'+
      '<span class="cf-chart-dot" style="background:'+m.color+'"></span>'+m.label+'</label>').join('');
    const monthOptions=(selected)=>futureData.map(r=>'<option value="'+r.month+'"'+
      (r.month===selected?' selected':'')+'>'+period(r.month)+'</option>').join('');
    const periodControls='<div class="cf-chart-range"><label>Başlangıç ayı'+
      '<select data-cf-range="start" aria-label="Grafik başlangıç ayı" onchange="cfChartRangeChange(\'start\',this.value)">'+
      monthOptions(chartRange.start)+'</select></label>'+
      '<label>Bitiş ayı<select data-cf-range="end" aria-label="Grafik bitiş ayı" onchange="cfChartRangeChange(\'end\',this.value)">'+
      monthOptions(chartRange.end)+'</select></label>'+
      '<span class="cf-muted">Desteklenen dönem: '+(futureData.length?period(futureData[0].month)+' – '+period(futureData[futureData.length-1].month):'—')+'</span></div>';
    return '<section class="cf-trend" aria-label="Nakit akışı grafiği">'+
      '<div class="cf-trend-title">Seçilen dönem için finansal görünüm</div>'+
      periodControls+
      '<p class="cf-muted">Başlangıç ve bitiş ayını bağımsız seçebilirsin. Veriler seçili dönem boyunca hesaplanır; sıfırın altı eksi değerdir.</p>'+
      '<div class="cf-trend-chart" id="'+chartId+'">'+chartSvg()+'</div>'+
      '<div class="cf-chart-quick-actions" role="group" aria-label="Grafik veri seçimleri">'+
      '<button type="button" class="btn btn-ghost btn-sm" onclick="cfChartPreset(\'all\')">✓ Hepsini seç</button>'+
      '<button type="button" class="btn btn-ghost btn-sm" onclick="cfChartPreset(\'none\')">✕ Tümünü kaldır</button>'+
      '<button type="button" class="btn btn-ghost btn-sm" onclick="cfChartPreset(\'default\')">Temel 4 gösterge</button>'+
      '<span class="cf-muted cf-chart-selection-count" role="status" aria-live="polite">'+visible.size+' / '+metricDefs.length+' gösterge</span></div>'+
      '<fieldset class="cf-chart-controls"><legend>Grafikte görünmesini istediğin verileri seç</legend>'+filters+'</fieldset>'+
      '</section>';
  }

  function syncCharts(){
    if(typeof document==="undefined")return;
    document.querySelectorAll('[id^="cf-trend-graph-"]').forEach(el=>{el.innerHTML=chartSvg();});
    document.querySelectorAll("input[data-cf-chart-key]").forEach(el=>{
      el.checked=visible.has(el.dataset.cfChartKey);
    });
    document.querySelectorAll(".cf-chart-selection-count").forEach(el=>{
      el.textContent=visible.size+" / "+metricDefs.length+" gösterge";
    });
    document.querySelectorAll("select[data-cf-range]").forEach(el=>{
      const value=chartRange[el.dataset.cfRange];
      if(value&&el.value!==value)el.value=value;
    });
  }

  function toggle(key,checked){
    if(!available.has(key))return;
    if(checked)visible.add(key);else visible.delete(key);
    syncCharts();
  }
  function preset(kind){
    visible.clear();
    const keys=kind==="all"?metricDefs.map(m=>m.key):kind==="none"?[]:
      ["income","totalExpenses","closingCardDebt","closingSavings"];
    keys.forEach(key=>visible.add(key));
    syncCharts();
  }

  function setRange(edge,month){
    if(!["start","end"].includes(edge)||!futureData.some(r=>r.month===month))return;
    chartRange[edge]=month;
    if(chartRange.start>chartRange.end){
      // Adjust the other boundary, never generate an invalid time interval.
      chartRange[edge==="start"?"end":"start"]=month;
    }
    syncCharts();
  }
  function render(rows,plan,extendedRows=rows,statementOverview=null){
    data=computeCashPositionTable(plan,rows);
    futureData=computeCashPositionTable(plan,extendedRows);
    const available=new Set(futureData.map(r=>r.month));
    if(!available.has(chartRange.start))chartRange.start=futureData[0]?.month||null;
    if(!available.has(chartRange.end)||chartRange.end<chartRange.start)
      chartRange.end=futureData[Math.min(11,futureData.length-1)]?.month||null;
    // KMH actual balance is edited manually under Nakit Planı > KMH.
    // No separate upload banner is shown in the forecast.
    const note="";
    const helper='<p class="cf-muted"><strong>Dönem eşleştirmesi:</strong> Her satırın ayı, maaş ve harcamaların ait olduğu aydır; kart ödeme hedefi ile asgari ise bir sonraki ayın banka ödeme vadesine aittir. Örneğin Kasım geliri Aralık kart vadesi için planlanır. Bu tutarlar fiili banka çıkışı değil, gelecek ödeme için nakit tahsis tahminidir.</p>'+ 
      '<p class="cf-muted"><strong>Ödeme sırası:</strong> Krediler ve nakit giderler → kart asgarileri → varsa Ek Hesap borcunu kapatma → kartlara tüm fazla nakdi aktarma → ancak tüm borçlar ödendiyse birikim. '+
      '<strong>Aylık net = gelir − gerçekleşebilir nakit çıkışı</strong> (kartlara ödenen tutar ve Ek Hesap geri ödemesi dahil). '+
      'Kart tamamen kapanmadan birikim yazılmaz. Ödenemeyen kart borcu, faiz ve vergi tahminiyle sonraki aya devredilir.</p>'+
      (data.some(r=>r.unfundedMandatory>0)?
        '<div class="cf-sync-alert"><strong>⚠️ Ek Hesap limiti yetersiz</strong><span>Zorunlu ödemelerin tamamı karşılanamıyor. Lütfen kırmızı satırları kontrol et.</span></div>':'')+
      '<p class="cf-muted">Kart ödeme hedefi ayın yeni harcamaları ve ilgili taksit tahminini de içerir; bankanın kesinleşmiş son ödeme tarihleri farklı olabilir. KMH faizi yaklaşık hesaplanıp sonraki aya eklenir.</p>';
    const sourceDetails='<details class="cf-forecast-sources"><summary>ⓘ Tablo verilerinin kaynakları · Çift tıklayarak aç</summary>'+
      '<div class="cf-source-grid">'+
      '<div><strong>Gelir / Nakit gider</strong><span>Bütçe / Gerçekleşen → Aylık bütçe kategorileri ve ödeme türü</span></div>'+
      '<div><strong>Krediler / Ek Hesap</strong><span>Nakit Planı → Kredi ödeme planı, Ekpara ayarları ve borç devri</span></div>'+
      '<div><strong>Kart hedefi / Asgari</strong><span>Ekstreler → Banka dönemi; kesinleşmemiş aylar Nakit Planı faiz ve asgari varsayımları</span></div>'+
      '<div><strong>Gelecek taksitler</strong><span>Taksitler → Başlangıç ayı ve kalan ödeme sayısı; mevcut ekstre taksitleri ayrıca görüntülenir</span></div>'+
      '<div><strong>Aylık net / Birikim</strong><span>Nakit akışı ödeme önceliği modeli: zorunlu giderler, Ekpara, kart ödemeleri, kalan borç</span></div>'+
      '</div></details>';
    const toolbar='<div class="cf-forecast-actions">'+
      '<span class="cf-muted">12 aylık tablo · grafikte ileri tarih aralığı seçilebilir · TL</span>'+
      '<button type="button" class="btn btn-p btn-sm" onclick="cfForecastFullscreen()">⛶ Geniş ekranda aç</button></div>';
    return note+helper+statementReconciliation(statementOverview,plan)+toolbar+table()+mobileCards()+sourceDetails+chart("dash");
  }

  function open(){
    if(!data.length||typeof document==="undefined")return;
    close();
    previousFocus=document.activeElement;
    modal=document.createElement("div");
    modal.className="cf-forecast-modal";
    modal.id="cf-fullscreen-forecast";
    modal.setAttribute("role","dialog");
    modal.setAttribute("aria-modal","true");
    modal.setAttribute("aria-label","12 aylık geniş nakit akışı görünümü");
    modal.innerHTML='<div class="cf-forecast-modal-shell">'+
      '<div class="cf-forecast-modal-head"><strong>12 Aylık Nakit Akışı · Geniş görünüm</strong>'+
      '<button type="button" class="btn btn-p btn-sm" id="cf-forecast-close" onclick="cfForecastClose()">✕ Kapat</button></div>'+
      '<div class="cf-forecast-modal-content"><p class="cf-muted">Tablo yatay kaydırılabilir. Telefon dik tutulduğunda görünüm yatay çevrilir.</p>'+
      table().replace('cf-forecast-desktop','cf-forecast-wide-table')+chart("expanded")+
      '</div></div>';
    modal.addEventListener("click",e=>{if(e.target===modal)close();});
    document.body.appendChild(modal);
    document.body.classList.add("cf-forecast-overlay-open");
    document.getElementById("cf-forecast-close")?.focus();
  }
  function close(){
    if(modal){
      modal.remove();
      modal=null;
      document.body.classList.remove("cf-forecast-overlay-open");
      previousFocus?.focus?.();
    }
  }
  function onKeydown(e){
    if(e.key==="Escape"&&modal){close();}
  }
  if(typeof document!=="undefined")document.addEventListener("keydown",onKeydown);
  return {render,open,close,toggle,preset,setRange};
}
