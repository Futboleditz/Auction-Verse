import React from 'react';
import { AuctionTeamRoster } from './AuctionTeamRoster';
import { FootballSelectionReadiness } from './FootballSelectionReadiness';

type Props = React.ComponentProps<typeof AuctionTeamRoster>;

export const TeamRoster: React.FC<Props> = (props) => (
  <>
    <FootballSelectionReadiness activeLeague={props.activeLeague} user={props.user} />
    <AuctionTeamRoster {...props} />
  </>
);
