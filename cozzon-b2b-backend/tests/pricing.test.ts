import { describe,it,expect } from "vitest";
import { colourRule,validateSlabs,priceFor,tax,validateQuantity,roundRatio } from "../src/modules/pricing.js";
describe("pricing",()=>{
 const slabs=[{minimum:10,maximum:19,unitPrice:30000},{minimum:20,maximum:null,unitPrice:29000}];
 it("qualifies the entire quantity at slab boundaries",()=>{expect(priceFor(slabs,19).unitPrice).toBe(30000);expect(priceFor(slabs,20).unitPrice).toBe(29000);});
 it("rejects overlaps and gaps",()=>{expect(()=>validateSlabs([{...slabs[0]!,maximum:20},slabs[1]!],10)).toThrow();expect(()=>validateSlabs([{...slabs[0]!,maximum:18},slabs[1]!],10)).toThrow();});
 it("rejects invalid MOQ and increments",()=>{expect(()=>validateQuantity(9,10,null,1)).toThrow();expect(()=>validateQuantity(11,10,null,2)).toThrow();});
 it("reconciles odd tax and inclusive tax",()=>{const result=tax(101,500,false,true);expect(result.cgst+result.sgst).toBe(result.tax);expect(result.total).toBe(106);expect(tax(11800,1800,true,false)).toMatchObject({net:10000,tax:1800,igst:1800,total:11800});});
 it("rounds exact minor units",()=>expect(roundRatio(5,5000,10000)).toBe(3));
});


describe("buyer colour rules",()=>{
 it("uses one rate for all sizes and an editable extra for mixed colours",()=>{
 const attrs={minPerColour:20,mixedExtra:1500}
 expect(colourRule(attrs,new Map([["black",500]]))).toBe(0)
 expect(colourRule(attrs,new Map([["black",300],["white",200]]))).toBe(1500)
 expect(()=>colourRule(attrs,new Map([["black",481],["white",19]]))).toThrow()
 expect(colourRule({},new Map([["black",40],["white",10]]))).toBe(0)
 })
})
