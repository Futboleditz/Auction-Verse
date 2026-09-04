import type { GradeInput } from '../../src/lib/footballGrades';
// Test-only synthetic observations. Never imported by the application entry point.
export function uiFixture(): GradeInput {
  const positions=['GK','DEF','DEF','DEF','MID','MID','MID','MID','FWD','FWD','FWD','GK','DEF','MID','FWD'];
  return {
    league:{id:'test',sport:'FOOTBALL',mode:'DRAFT',status:'LIVE_AUCTION',maxSquadSize:15,budget:100,acquisitionComplete:false},
    teams:[{id:'a',leagueId:'test',name:'Test Team Alpha'},{id:'b',leagueId:'test',name:'Test Team Beta'}],
    roster:['a','b'].flatMap((teamId,t)=>positions.map((position,i)=>({teamId,leagueId:'test',playerId:`${teamId}-${i}`,position,price:null,pick:i*2+t+1,performance:t===0?8:3,appearances:3}))),
    results:[],h2h:[],
  };
}
