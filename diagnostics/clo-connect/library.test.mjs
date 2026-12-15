import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { useMemoryStore } from '../../netlify/functions/mcp/store.js';
import library from '../../netlify/functions/clo-library.js';

test('library approval is read-only, short-lived, scoped and rechecked on every request', async t => {
  process.env.SUPABASE_ANON_KEY = 'public-test';
  process.env.MCP_ENCRYPTION_KEY = randomBytes(32).toString('base64');
  const store = useMemoryStore();
  const site = 'https://deploy-preview-572--venia-creator.netlify.app';
  const secret = randomBytes(32).toString('hex');
  const device = createHash('sha256').update(secret).digest('hex');
  const revision = '11111111-2222-3333-4444-555555555555';
  let allowed = true;

  t.mock.method(globalThis, 'fetch', async (url, opts) => {

    assert.equal(opts.headers.Authorization, 'Bearer browser-token');
    if (url.endsWith('/venia_clo_workspaces')) return Response.json(allowed ? [{id:'studio',name:'Studio'}] : []);
    if (url.includes('/storage/v1/object/sign/')) return Response.json({ signedURL:'/object/sign/venia-clo-connect/revisions/studio/abc.zip?token=temp' });
    assert.match(url, /workspace_id=eq.studio/);
    if (url.includes('/venia_module_data')) return Response.json([{styles:[{id:'s1',styleId:'T01',name:'Tee',cost:29}]}]);
    if (url.includes('style_id=eq.s1')) return Response.json([{id:revision}]);
    if (url.includes('style_id=not.is.null') && url.includes('id=eq.' + revision)) {
      return Response.json([{object_path:'revisions/studio/abc.zip',bytes:10}]);
    }
    return Response.json([]);
  });
  const call = (body, headers = {'X-CLO-Library': secret}, origin = site) => library(new Request(origin + '/.netlify/functions/clo-library',
    { method:'POST', headers, body:JSON.stringify(body) }));
  const approve = workspace => call({action:'approve',workspace,device},{ authorization:'Bearer browser-token',origin:site });
  assert.equal((await call({action:'styles'})).status,403);
  assert.equal((await approve('elsewhere')).status,403);
  assert.equal((await approve('studio')).status,200);
  assert.equal((await approve('studio')).status,403);
  assert.equal((await call({action:'styles'},{'X-CLO-Library':device})).status,403);
  assert.equal((await call({action:'styles'},undefined,'https://creator.veniacollection.com')).status,403);
  assert.ok(![...store._map.values()].join('').includes('browser-token'));
  assert.deepEqual(await (await call({action:'styles',workspace:'other'})).json(),
    {workspace:'Studio',styles:[{id:'s1',name:'Tee',code:'T01'}]});
  assert.deepEqual((await (await call({action:'styles',query:'missing'})).json()).styles, []);
  assert.equal((await (await call({action:'styles',query:'t01'})).json()).styles[0].id,'s1');
  assert.deepEqual(await (await call({action:'revisions',style:'s1'})).json(),{revisions:[{id:revision}]});
  assert.equal((await call({action:'publish'})).status,403);
  assert.match((await (await call({action:'download',revision})).json()).url,/token=temp/);
  assert.equal((await call({action:'download',revision:'22222222-2222-2222-2222-222222222222'})).status,403);
  allowed=false;
  assert.equal((await call({action:'styles'})).status,403);
  allowed=true;
  const now=Date.now();
  t.mock.method(Date,'now',()=>now+1800001);
  assert.equal((await call({action:'styles'})).status,403);
  assert.equal(store._map.size,0);
});
