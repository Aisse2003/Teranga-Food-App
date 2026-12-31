import assert from 'node:assert/strict';
import { test } from 'node:test';
import { adresseVisiteur } from '../src/visiteur.ts';

const adresse = (ip: string, annoncee?: string) => adresseVisiteur({ ip, headers: { 'cf-connecting-ip': annoncee } } as any);

test('La vraie adresse du visiteur est lue derrière Cloudflare, et seulement là', () => {
  assert.equal(adresse('172.68.1.1', '41.82.1.1'), '41.82.1.1');
  assert.equal(adresse('2606:4700::1', '41.82.1.1'), '41.82.1.1');
  assert.equal(adresse('6.6.6.6', '41.82.1.1'), '6.6.6.6');
  assert.equal(adresse('172.68.1.1'), '172.68.1.1');
});
