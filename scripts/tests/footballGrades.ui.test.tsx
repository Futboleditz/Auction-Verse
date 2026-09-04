import React from 'react';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { GradeCard, PowerRankings } from '../../src/components/FootballGrades';
import { evaluateFootballLeague, GradeInput } from '../../src/lib/footballGrades';

import { uiFixture } from './footballGrades.fixture';
test('share card renders the calculated grade and all component scores without a public link',()=>{
  const report=evaluateFootballLeague(uiFixture());const grade=report.grades[0];const html=renderToStaticMarkup(<GradeCard grade={grade}/>);
  assert.ok(html.includes(grade.letter));assert.ok(html.includes(`${grade.overall}<span`));
  for(const label of ['Squad Strength','Value','Balance','Star Power','Depth']) assert.ok(html.includes(label));
  assert.ok(html.includes('Live Grade'));assert.ok(html.includes('Power Rank #1'));assert.ok(!html.includes('href='));
});
test('team names are escaped in share card and ranking rows',()=>{
  const x=uiFixture();x.teams[0].name='<img src=x onerror=alert(1)>';const report=evaluateFootballLeague(x);
  const html=renderToStaticMarkup(<PowerRankings report={report}/>)+renderToStaticMarkup(<GradeCard grade={report.grades.find(g=>g.teamId==='a')!}/>);
  assert.ok(!html.includes('<img'));assert.ok(html.includes('&lt;img'));assert.ok(!html.includes('undefined'));
});
test('missing value renders Unavailable and stays out of weighted overall',()=>{
  const x=uiFixture();x.roster.forEach(p=>{p.pick=null;});const grade=evaluateFootballLeague(x).grades[0];
  assert.equal(grade.weights.value,0);assert.ok(renderToStaticMarkup(<GradeCard grade={grade}/>).includes('Unavailable'));
});
