import {WeightEnergyReview} from '../components/WeightEnergyReview';
import {WellnessScoreSection} from '../components/WellnessScoreSection';
import {PageHeader} from '../components/PageHeader';

export default function Wellness() {
  return (
    <div className="wellness-review-page">
      <PageHeader title="Wellness" />
      <WeightEnergyReview />
      <WellnessScoreSection />
    </div>
  );
}
