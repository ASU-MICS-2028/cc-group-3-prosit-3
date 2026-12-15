// The three cards along the bottom of the Overview map, in one row. Everything follows selectedLocation.
import type { Alert } from '../api';
import type { Weather } from '../weather';
import { AirOverviewCard } from './AirOverviewCard';
import type { AllLive } from './cardData';
import { FloodOverviewCard } from './FloodOverviewCard';
import type { CardProps } from './OverviewCard';
import type { BinPlanState } from './useBinPlan';
import { WasteOverviewCard } from './WasteOverviewCard';

export function OverviewCards(props: CardProps & { liveData: AllLive; openAlerts: Alert[]; weather: Weather | null; plan: BinPlanState }) {
  return (
    <div className="ov-cards">
      <AirOverviewCard {...props} />
      <FloodOverviewCard {...props} />
      <WasteOverviewCard {...props} />
    </div>
  );
}
