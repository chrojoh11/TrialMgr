export type LinkableTrial = {
  id: string;
  name: string;
  status: string;
  owner_id: string;
  sdda_trial_days: Array<{ trial_date: string; sdda_trial_number: string | null }>;
};

export function findLinkableTrials(source: LinkableTrial, candidates: LinkableTrial[], number: string) {
  const sourceDay = source.sdda_trial_days[0];
  const target = number.trim();
  if (source.sdda_trial_days.length !== 1 || !sourceDay?.sdda_trial_number?.trim()
      || !/^[0-9]{1,10}$/.test(target) || target === sourceDay.sdda_trial_number.trim()) return [];
  return candidates.filter((trial) => {
    const day = trial.sdda_trial_days[0];
    return trial.id !== source.id && trial.owner_id === source.owner_id
      && !['completed', 'cancelled'].includes(trial.status)
      && trial.sdda_trial_days.length === 1 && day?.trial_date === sourceDay.trial_date
      && day.sdda_trial_number?.trim() === target;
  }).sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
}
