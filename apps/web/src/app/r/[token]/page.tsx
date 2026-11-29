import { PublicReviewShare } from '@/components/public-review-share';

export default async function PublicReviewSharePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  return <PublicReviewShare token={token} />;
}
