import test from "node:test"
import assert from "node:assert/strict"
import {reconcile} from "../src/shift.ts"
test("opening float plus signed cash movements compared with count",()=>{
  assert.deepEqual(reconcile(500,[3500,-300,-100],3450),{expected:3600,counted:3450,difference:-150})
  assert.equal(reconcile(0,[],23).difference,23)
  assert.equal(reconcile(0,[-1],0).expected,-1)
})
test("reject unsafe centimes even for intermediate balances",()=>{
  for(const n of [-1,0.1,NaN,Infinity,2**53]){
    assert.throws(()=>reconcile(n,[],0))
    assert.throws(()=>reconcile(0,[],n))
  }
  assert.throws(()=>reconcile(Number.MAX_SAFE_INTEGER,[1,-1],0))
  assert.throws(()=>reconcile(0,[-1],Number.MAX_SAFE_INTEGER))
  assert.throws(()=>reconcile(0,[-0.5],0))
})
