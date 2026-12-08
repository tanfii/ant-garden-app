import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
test('release label and service-worker cache agree',()=>{
const html=readFileSync(new URL('../dist/index.html',import.meta.url),'utf8'),sw=readFileSync(new URL('../dist/sw.js',import.meta.url),'utf8');
const header=html.match(/<small>ТИХИЙ САД · (\d+\.\d+\.\d+)<\/small>/)?.[1],footer=html.match(/<footer>[\s\S]*?<span>(\d+\.\d+\.\d+)<\/span><\/footer>/)?.[1],cache=sw.match(/const CACHE='ant-garden-(\d+\.\d+\.\d+)'/)?.[1];assert(header);assert.equal(header,footer);assert.equal(header,cache);
});
