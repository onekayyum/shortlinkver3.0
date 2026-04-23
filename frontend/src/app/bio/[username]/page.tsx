import { Link2 } from 'lucide-react';
import { normalizeApiBaseUrl } from '@/lib/url';

const getApiBase = () => {
  return normalizeApiBaseUrl(process.env.NEXT_PUBLIC_API_URL);
};

async function getBioPage(username: string) {
  const res = await fetch(`${getApiBase()}/bio/public/${username}`, { cache: 'no-store' });
  if (!res.ok) return null;
  const payload = await res.json();
  return payload.bioPage;
}

export default async function BioPublicPage({ params }: { params: Promise<{ username: string }> }) {
  const { username } = await params;
  const bioPage = await getBioPage(username);

  if (!bioPage) {
    return (
      <div className="min-h-screen bg-background text-foreground flex items-center justify-center px-4">
        <div className="max-w-md text-center rounded-3xl border border-border bg-card px-8 py-10">
          <h1 className="text-2xl font-bold">Bio page not found</h1>
          <p className="mt-3 text-muted-foreground">The creator page for @{username} is not available.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background text-foreground px-4 py-10">
      <div className="mx-auto max-w-md">
        <div className="rounded-[2rem] border border-border bg-card/90 backdrop-blur p-6 shadow-2xl">
          <div className="flex flex-col items-center text-center">
            {bioPage.profileImage ? (
              <img src={bioPage.profileImage} alt={bioPage.title} className="w-24 h-24 rounded-full object-cover border border-border" />
            ) : (
              <div className="w-24 h-24 rounded-full border border-border bg-secondary/30 flex items-center justify-center text-muted-foreground">
                <Link2 size={24} />
              </div>
            )}
            <h1 className="text-2xl font-bold mt-4">{bioPage.title}</h1>
            <p className="text-muted-foreground mt-2">{bioPage.description}</p>
          </div>

          <div className="mt-8 space-y-3">
            {(bioPage.links || []).map((link: any) => (
              <a key={link.id} href={link.url} target="_blank" rel="noreferrer" className="w-full rounded-2xl border border-border bg-secondary/20 px-4 py-4 flex items-center justify-between hover:border-primary/50 transition-colors">
                <div>
                  <div className="font-medium">{link.title}</div>
                  <div className="text-xs text-muted-foreground">{link.icon || `@${username}`}</div>
                </div>
                <Link2 size={16} className="text-primary" />
              </a>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
