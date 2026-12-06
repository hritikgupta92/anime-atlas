import {it,expect} from 'vitest';
import {readFileSync} from 'node:fs';
import {franchiseHits,answerCheck} from '../../web/src/evaluation.js';
const report=JSON.parse(readFileSync(new URL('../../evals/results/2026-12-05T22-38-27-821Z.json',import.meta.url)));
it('excludes unlabeled questions from retrieval denominators',()=>expect(franchiseHits(report,'Naruto','hybrid')).toEqual({hits:4,total:5}));
it('excludes non-applicable answer checks',()=>expect(answerCheck(report,'expectedTermsPresent')).toEqual({hits:18,total:20}));
it('counts citation consistency independently of valid IDs',()=>expect(answerCheck(report,'citationsConsistent')).toEqual({hits:23,total:24}));
