const test = require("node:test");
const assert = require("node:assert/strict");
const { loadSourceModule } = require("./helpers/load-source-module.cjs");
const endpoint = new Request("https://example.test/account", {headers:{authorization:"Bearer token"}});
function gate(provider, isVerified) {
  const adminAuth = { verifyIdToken: async ()=>({uid:"test-auth", email_verified:isVerified, firebase:{sign_in_provider:provider}}) };
  const adminDb = { collection:()=>({doc:()=>({get:async()=>({exists:false})})}) };
  return loadSourceModule("src/lib/auth-utils.js",["getRequestUser"],{stripImports:true,sandbox:{adminAuth,adminDb}}).getRequestUser;
}
test("password sessions require proof of email ownership for account APIs",async()=>{
  assert.equal(await gate("password",false)(endpoint),null);
  assert.equal(await gate("password",undefined)(endpoint),null);
  assert.equal((await gate("password",true)(endpoint)).uid,"test-auth");
});
test("verification resend stays available and other sign-in providers are unaffected",async()=>{
  assert.equal((await gate("password",false)(endpoint,{allowUnverifiedPassword:true})).uid,"test-auth");
  for(const provider of ["google.com","github.com","phone","anonymous"]) {
    assert.equal((await gate(provider,false)(endpoint)).uid,"test-auth");
  }
});