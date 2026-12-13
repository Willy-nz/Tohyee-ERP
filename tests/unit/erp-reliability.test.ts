import { expect, test } from "vitest";
import { revenueCode } from "@/lib/crm/revenue";
import { bankPosition } from "@/lib/ai/bank-position";
import { collectPages, matchesInScope } from "@/lib/bank/review";
import { orderedPool } from "@/lib/sales-platforms/ordered-pool";

test("a customer mapping beats Sales, and ambiguous alternatives need a decision", () => {
  const sales = {code:"4000", name:"Sales", preferred:false};
  const printing = {code:"4200", name:"Printing", preferred:true};
  expect(revenueCode([sales,printing])).toBe("4200");
  expect(revenueCode([sales])).toBe("4000");
  expect(() => revenueCode([{...sales,name:"Fees"}, {...printing,preferred:false}])).toThrow(/default sales account/);
});

test("bank cursors retain the date and full bigint ID after the previous page is posted", () => {
  expect(bankPosition("2026-12-01:9007199254740993")).toEqual({after:{date:"2026-12-01",id:"9007199254740993"},offset:0});
  expect(bankPosition("50").offset).toBe(50);
  expect(() => bankPosition("2026-02-31:1")).toThrow();
});

test("a ticked or visible batch cannot include off-page lines", () => {
  const rows = ["1","2","3"].map(lineId => ({lineId,suggestion:{key:lineId}}));
  expect(matchesInScope(rows,["1","2"],["2","3"]).map(x=>x.lineId)).toEqual(["2"]);
  expect(matchesInScope(rows,["1","2"],[])).toHaveLength(2);
});

test("all outstanding pages are read before currency filtering", async () => {
  const docs = await collectPages(async cursor => cursor ? {rows:["USD"],nextBeforeId:null} : {rows:Array(200).fill("NZD"),nextBeforeId:"2"});
  expect(docs[200]).toBe("USD");
  await expect(collectPages(async () => ({rows:[],nextBeforeId:"2"}))).rejects.toThrow();
});

test("Shopify concurrency stays bounded and output follows input order", async () => {
  let running=0, peak=0;
  const result=await orderedPool([1,2,3,4,5],2,async id=>{
    peak=Math.max(peak,++running);
    await new Promise(resolve=>setTimeout(resolve,6-id));
    running--;
    return id;
  });
  expect(peak).toBe(2);
  expect(result).toEqual([1,2,3,4,5]);
});
