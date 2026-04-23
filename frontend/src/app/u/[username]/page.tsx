import { redirect } from 'next/navigation';

export default async function UserBioAliasPage({ params }: { params: Promise<{ username: string }> }) {
  const { username } = await params;
  redirect(`/bio/${username}`);
}
