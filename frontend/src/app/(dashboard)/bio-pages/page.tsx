"use client";
import { useEffect, useState } from 'react';
import { toast } from 'react-hot-toast';
import { useFieldArray, useForm } from 'react-hook-form';
import { Eye, GripVertical, Link2, Plus, Save } from 'lucide-react';
import api from '@/lib/api';
import { useAuthStore } from '@/lib/store';

export default function BioPagesPage() {
  const { user } = useAuthStore();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const { register, handleSubmit, control, reset, watch } = useForm({
    defaultValues: {
      title: '',
      description: '',
      profileImage: '',
      links: [{ title: '', url: '', icon: '', order: 0 }]
    }
  });
  const { fields, append, remove, move } = useFieldArray({ control, name: 'links' });
  const preview = watch();

  useEffect(() => {
    const fetchBioPage = async () => {
      try {
        const res = await api.get('/bio/me');
        if (res.data.bioPage) {
          reset({
            title: res.data.bioPage.title || '',
            description: res.data.bioPage.description || '',
            profileImage: res.data.bioPage.profileImage || '',
            links: res.data.bioPage.links?.length ? res.data.bioPage.links : [{ title: '', url: '', icon: '', order: 0 }]
          });
        }
      } catch {
        toast.error('Failed to load bio page');
      } finally {
        setLoading(false);
      }
    };

    fetchBioPage();
  }, [reset]);

  const onSubmit = async (data: any) => {
    try {
      setSaving(true);
      const links = data.links
        .filter((entry: any) => entry.title && entry.url)
        .map((entry: any, index: number) => ({ ...entry, order: index }));
      await api.put('/bio/me', { ...data, links });
      toast.success('Bio page saved');
    } catch {
      toast.error('Failed to save bio page');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <div className="flex h-full items-center justify-center"><div className="w-8 h-8 border-4 border-primary border-t-transparent rounded-full animate-spin"></div></div>;
  }

  const publicUrl = user?.username
    ? `${typeof window !== 'undefined' ? window.location.origin : ''}/u/${user.username}`
    : '';

  return (
    <div className="space-y-6 pb-10">
      <div>
        <h1 className="text-3xl font-bold text-foreground">Bio Pages</h1>
        <p className="text-muted-foreground mt-1">Build a mobile-friendly link hub using the same visual system as the rest of the app.</p>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <form onSubmit={handleSubmit(onSubmit)} className="bg-card border border-border rounded-2xl p-6 space-y-5">
          <div>
            <label className="block text-sm font-medium mb-2">Title</label>
            <input {...register('title')} className="w-full bg-input border border-border rounded-xl px-4 py-3 focus:outline-none focus:ring-2 focus:ring-primary" placeholder="Your creator page" />
          </div>

          <div>
            <label className="block text-sm font-medium mb-2">Description</label>
            <textarea {...register('description')} className="w-full min-h-28 bg-input border border-border rounded-xl px-4 py-3 focus:outline-none focus:ring-2 focus:ring-primary" placeholder="Short intro for your visitors" />
          </div>

          <div>
            <label className="block text-sm font-medium mb-2">Profile Image URL</label>
            <input {...register('profileImage')} className="w-full bg-input border border-border rounded-xl px-4 py-3 focus:outline-none focus:ring-2 focus:ring-primary" placeholder="https://example.com/avatar.jpg" />
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold">Links</h3>
              <button type="button" onClick={() => append({ title: '', url: '', icon: '', order: fields.length })} className="text-sm text-primary font-medium hover:underline">
                + Add Link
              </button>
            </div>

            {fields.map((field, index) => (
              <div key={field.id} className="rounded-xl border border-border bg-secondary/20 p-4 space-y-3">
                <div className="flex items-center justify-between text-muted-foreground">
                  <div className="flex items-center gap-2 text-sm">
                    <GripVertical size={16} />
                    Link {index + 1}
                  </div>
                  <div className="flex items-center gap-3 text-xs">
                    <button type="button" onClick={() => index > 0 && move(index, index - 1)}>Up</button>
                    <button type="button" onClick={() => index < fields.length - 1 && move(index, index + 1)}>Down</button>
                    <button type="button" onClick={() => remove(index)} className="text-destructive">Remove</button>
                  </div>
                </div>
                <input {...register(`links.${index}.title`)} className="w-full bg-input border border-border rounded-lg px-3 py-2 text-sm" placeholder="Link title" />
                <input {...register(`links.${index}.url`)} className="w-full bg-input border border-border rounded-lg px-3 py-2 text-sm" placeholder="https://example.com" />
                <input {...register(`links.${index}.icon`)} className="w-full bg-input border border-border rounded-lg px-3 py-2 text-sm" placeholder="Optional icon label, e.g. video" />
              </div>
            ))}
          </div>

          <div className="flex items-center justify-between gap-3 border-t border-border pt-4">
            <div className="text-sm text-muted-foreground break-all">{publicUrl || 'Public URL will appear after login resolves.'}</div>
            <button type="submit" disabled={saving} className="bg-primary hover:bg-primary/90 text-primary-foreground px-5 py-2.5 rounded-xl font-medium flex items-center gap-2 shadow-lg shadow-primary/20 transition-all disabled:opacity-70">
              <Save size={16} />
              {saving ? 'Saving...' : 'Save Bio Page'}
            </button>
          </div>
        </form>

        <div className="bg-card border border-border rounded-2xl p-6">
          <div className="flex items-center gap-2 mb-5">
            <Eye size={18} className="text-primary" />
            <h3 className="font-semibold">Preview</h3>
          </div>
          <div className="mx-auto max-w-sm rounded-[2rem] border border-border bg-background p-5 shadow-2xl">
            <div className="flex flex-col items-center text-center">
              {preview.profileImage ? (
                <img src={preview.profileImage} alt={preview.title || 'Profile'} className="w-20 h-20 rounded-full object-cover border border-border" />
              ) : (
                <div className="w-20 h-20 rounded-full border border-border bg-secondary/30 flex items-center justify-center text-muted-foreground">
                  <Link2 size={22} />
                </div>
              )}
              <h2 className="text-xl font-bold mt-4">{preview.title || 'Your bio page title'}</h2>
              <p className="text-sm text-muted-foreground mt-2">{preview.description || 'A short description for your audience appears here.'}</p>
            </div>

            <div className="mt-6 space-y-3">
              {(preview.links || []).filter((entry: any) => entry.title && entry.url).map((entry: any, index: number) => (
                <div key={`${entry.title}-${index}`} className="w-full rounded-2xl border border-border bg-secondary/20 px-4 py-3 flex items-center justify-between">
                  <div>
                    <div className="font-medium">{entry.title}</div>
                    <div className="text-xs text-muted-foreground">{entry.icon || 'Link'}</div>
                  </div>
                  <Link2 size={16} className="text-primary" />
                </div>
              ))}
              {(preview.links || []).filter((entry: any) => entry.title && entry.url).length === 0 && (
                <div className="rounded-2xl border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">
                  Add links to populate the page preview.
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
