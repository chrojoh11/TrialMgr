import { redirect } from 'next/navigation';

export default async function RetiredTitleWatchPage({
  params,
}: {
  params: Promise<{ trialId: string }>;
}) {
  const { trialId } = await params;
  redirect(`/dashboard/trials/${trialId}/results`);
}
