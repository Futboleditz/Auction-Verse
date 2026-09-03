import { runCricketScoringTests } from './cricketScoring.test';
import { runBgmiScoringTests } from './bgmiScoring.test';
import { runFreeFireScoringTests } from './freeFireScoring.test';
import { runFootballH2HTests } from './footballH2H.test';

runCricketScoringTests();
console.log('\n');
runBgmiScoringTests();
console.log('\n');
runFreeFireScoringTests();
console.log('\n');
runFootballH2HTests();
