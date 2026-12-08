import test from "node:test";
import assert from "node:assert/strict";
import {emptyCashFlowPlan,computeCashFlow,computeCashPositionTable} from "../cashflow-model.js";
import {createCashflowForecastUI} from "../cashflow-forecast-ui.js";

const card=(id,name)=>({id,name,openingDebt:0,active:true,minPct:40,
  interestPct:0,interestMode:"manual"});
const monthLabel=month=>({
  "2026-11":"Kasım 2026","2026-12":"Aralık 2026",
  "2027-01":"Ocak 2027"
}[month]||month);
const money=value=>Number(value).toFixed(2)+" TL";
const saved=(id,cardId,dueMonth,balance,minimum)=>({
  id:"snapshot_"+id,cardId,dueMonth,statementDate:"2026-11-28",
  balance,minimum,sourceStatementId:id
});
const statement=(id,name,balance,dueMonth="2026-12")=>({
  id,cardLabel:name,bank:name,balance,minimum:balance*.4,
  dueMonth,dueDate:dueMonth+"-09",planned:true
});

test("November income is visibly paired with December bank due month, not a false November bill",()=>{
  const plan=emptyCashFlowPlan();
  plan.startMonth="2026-11";
  plan.recurringExpenses=[];
  plan.cards=[card("a","Garanti"),card("b","YKB")];
  plan.statementSnapshots=[saved("bank_a","a","2026-12",10000,4000)];
  const rows=computeCashFlow(plan,2);
  const ui=createCashflowForecastUI({money,monthLabel});
  const overview={loading:false,error:"",count:2,statements:[
    statement("bank_a","Garanti",10000),
    statement("bank_b","YKB",5000)
  ]};
  const before=structuredClone(plan);
  const html=ui.render(rows,plan,rows,overview);
  assert.match(html,/Gelir \/ harcama ayı/);
  assert.match(html,/Kasım 2026/);
  assert.match(html,/Kart vadesi: Aralık 2026/);
  assert.match(html,/Ekstre ↔ Nakit planı mutabakatı/);
  assert.match(html,/15000\.00 TL/);
  assert.match(html,/1 ekstre henüz eşleşmedi/);
  assert.match(html,/Kart bazında kontrol \(2\)/);
  assert.match(html,/Aktarım \/ eşleştirme bekliyor/);
  assert.deepEqual(plan,before,"Read-only reconciliation must not rewrite financial records");
});

test("Reconciled bank bills match only their linked card, not additional card estimates",()=>{
  const plan=emptyCashFlowPlan();
  plan.startMonth="2026-11";
  plan.recurringExpenses=[];
  plan.cards=[card("a","Garanti"),card("b","YKB"),card("extra","Other card")];
  plan.statementSnapshots=[
    saved("bank_a","a","2026-12",10000,4000),
    saved("bank_b","b","2026-12",5000,2000)
  ];
  const rows=computeCashFlow(plan,2);
  const overview={loading:false,error:"",count:2,statements:[
    statement("bank_a","Garanti",10000),
    statement("bank_b","YKB",5000)
  ]};
  const ui=createCashflowForecastUI({money,monthLabel});
  const html=ui.render(rows,plan,rows,overview);
  assert.match(html,/Eşleşen ekstreler tutarlı/);
  assert.doesNotMatch(html,/ekstre henüz eşleşmedi/);
  assert.match(html,/15000\.00 TL/);
});

test("A finalized future bank statement is used even when prior forecast had zero debt",()=>{
  const plan=emptyCashFlowPlan();
  plan.startMonth="2026-11";
  plan.recurringExpenses=[];
  plan.cards=[card("a","Garanti")];
  plan.statementSnapshots=[saved("bank_jan","a","2027-01",8000,3200)];
  const raw=[
    {month:"2026-11",income:10000,loanPayments:0,fixedCash:0,otherCash:0,
      openingCash:0,openingOverdraft:0,cards:[{id:"a",name:"Garanti",closing:0,newSpending:0}]},
    {month:"2026-12",income:10000,loanPayments:0,fixedCash:0,otherCash:0,
      openingCash:0,openingOverdraft:0,cards:[{id:"a",name:"Garanti",closing:0,newSpending:0}]}
  ];
  const result=computeCashPositionTable(plan,raw);
  assert.equal(result[0].dueMonth,"2026-12");
  assert.equal(result[1].dueMonth,"2027-01");
  assert.equal(result[1].card.hasVerified,true);
  assert.equal(result[1].card.statementTotal,8000);
  assert.equal(result[1].minimum,3200);
});
