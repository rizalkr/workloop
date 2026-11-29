import { PublicProjectShare } from '@/components/public-project-share';

export default async function PublicProjectSharePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  return <PublicProjectShare token={token} />;
}
