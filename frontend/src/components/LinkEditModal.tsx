"use client";
import { useState } from 'react';
import { motion } from 'framer-motion';
import {
  X,
  Loader2,
  Settings2,
  Link as LinkIcon,
  Globe,
  Smartphone,
  Lock,
  Calendar,
  Eye,
  Shield,
  Sparkles
} from 'lucide-react';
import { useFieldArray, useForm } from 'react-hook-form';
import api from '@/lib/api';
import { toast } from 'react-hot-toast';
import { COUNTRY_OPTIONS } from '@/lib/countries';
import { getPublicBaseUrl } from '@/lib/url';

interface LinkEditModalProps {
  link: any;
  onClose: () => void;
  onUpdated: () => void;
}

const dayOptions = [
  { value: 0, label: 'Sun' },
  { value: 1, label: 'Mon' },
  { value: 2, label: 'Tue' },
  { value: 3, label: 'Wed' },
  { value: 4, label: 'Thu' },
  { value: 5, label: 'Fri' },
  { value: 6, label: 'Sat' }
];

export default function LinkEditModal({ link, onClose, onUpdated }: LinkEditModalProps) {
  const [activeTab, setActiveTab] = useState<'basic' | 'advanced'>('basic');
  const [loading, setLoading] = useState(false);
  const publicHost = getPublicBaseUrl().replace(/^https?:\/\//, '');

  const { register, handleSubmit, control } = useForm({
    defaultValues: {
      originalUrl: link.originalUrl || '',
      customSlug: link.slug || '',
      password: '',
      expiry: link.settings?.expiry ? String(link.settings.expiry).slice(0, 16) : '',
      maxClicks: link.settings?.maxClicks || '',
      geoTargeting: Array.isArray(link.settings?.geoTargeting) && link.settings.geoTargeting.length > 0 ? link.settings.geoTargeting : [{ country: '', url: '' }],
      deviceTargeting: {
        mobile: link.settings?.deviceTargeting?.mobile || '',
        desktop: link.settings?.deviceTargeting?.desktop || '',
        tablet: link.settings?.deviceTargeting?.tablet || ''
      },
      preview: {
        title: link.settings?.preview?.title || '',
        description: link.settings?.preview?.description || '',
        imageUrl: link.settings?.preview?.imageUrl || ''
      },
      smartRules: Array.isArray(link.settings?.smartRules) && link.settings.smartRules.length > 0
        ? link.settings.smartRules.map((rule: any) => ({
            ...rule,
            conditions: {
              ...rule.conditions,
              countries: Array.isArray(rule.conditions?.countries) ? rule.conditions.countries.join(', ') : '',
              devices: Array.isArray(rule.conditions?.devices) ? rule.conditions.devices : [],
              daysOfWeek: Array.isArray(rule.conditions?.daysOfWeek) ? rule.conditions.daysOfWeek : []
            }
          }))
        : [{
            type: 'country',
            priority: 0,
            destinationUrl: '',
            conditions: { countries: '', devices: [], startDate: '', endDate: '', startHour: 0, endHour: 23, daysOfWeek: [] as number[] }
          }]
    }
  });

  const { fields: geoFields, append: appendGeo, remove: removeGeo } = useFieldArray({ control, name: 'geoTargeting' });
  const { fields: ruleFields, append: appendRule, remove: removeRule } = useFieldArray({ control, name: 'smartRules' });

  const onSubmit = async (data: any) => {
    try {
      setLoading(true);
      data.geoTargeting = data.geoTargeting.filter((entry: any) => entry.country && entry.url);
      data.smartRules = data.smartRules
        .map((rule: any, index: number) => ({
          ...rule,
          priority: Number(rule.priority ?? index),
          conditions: {
            ...rule.conditions,
            countries: String(rule.conditions?.countries || '')
              .split(',')
              .map((item: string) => item.trim().toUpperCase())
              .filter(Boolean)
          }
        }))
        .filter((rule: any) => rule.destinationUrl && rule.type);
      await api.put(`/links/${link.id}`, data);
      toast.success('Link updated');
      onUpdated();
      onClose();
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to update link');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-background/80 backdrop-blur-sm">
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.95 }}
        className="bg-card w-full max-w-3xl rounded-2xl border border-border shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
      >
        <div className="flex items-center justify-between p-6 border-b border-border">
          <h2 className="text-xl font-bold flex items-center gap-2">
            <LinkIcon className="text-primary" />
            Edit Link
          </h2>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground transition-colors p-1 rounded-md hover:bg-secondary">
            <X size={20} />
          </button>
        </div>

        <div className="flex px-6 pt-4 border-b border-border">
          <button className={`pb-3 px-4 font-medium border-b-2 transition-colors ${activeTab === 'basic' ? 'border-primary text-primary' : 'border-transparent text-muted-foreground hover:text-foreground'}`} onClick={() => setActiveTab('basic')}>
            Basic Details
          </button>
          <button className={`pb-3 px-4 font-medium border-b-2 transition-colors flex items-center gap-2 ${activeTab === 'advanced' ? 'border-primary text-primary' : 'border-transparent text-muted-foreground hover:text-foreground'}`} onClick={() => setActiveTab('advanced')}>
            <Settings2 size={16} />
            Advanced
          </button>
        </div>

        <form onSubmit={handleSubmit(onSubmit)} className="flex-1 overflow-y-auto p-6 space-y-6">
          {activeTab === 'basic' ? (
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium mb-1">Destination URL *</label>
                <input {...register('originalUrl', { required: true })} className="w-full bg-input border border-border rounded-xl px-4 py-3 focus:outline-none focus:ring-2 focus:ring-primary" />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Custom Slug (Optional)</label>
                <input {...register('customSlug')} className="w-full bg-input border border-border rounded-xl px-4 py-3 focus:outline-none focus:ring-2 focus:ring-primary" />
                <p className="text-xs text-muted-foreground mt-2">Final short URL format: {publicHost}/your-slug/-/uniqueId</p>
              </div>
              <div className="p-4 rounded-xl border border-border bg-secondary/20">
                <div className="flex items-center gap-2 mb-3">
                  <Eye size={18} className="text-primary" />
                  <h4 className="font-medium">Preview Customization</h4>
                </div>
                <div className="space-y-3">
                  <input {...register('preview.title')} className="w-full bg-input border border-border rounded-lg px-3 py-2 text-sm" placeholder="Preview title" />
                  <textarea {...register('preview.description')} className="w-full min-h-24 bg-input border border-border rounded-lg px-3 py-2 text-sm" placeholder="Preview description" />
                  <input {...register('preview.imageUrl')} className="w-full bg-input border border-border rounded-lg px-3 py-2 text-sm" placeholder="https://example.com/preview-image.jpg" />
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 rounded-xl border border-border bg-secondary/20">
                  <div className="flex items-center gap-2 mb-3">
                    <Lock size={18} className="text-primary" />
                    <h4 className="font-medium">Password Protection</h4>
                  </div>
                  <input type="password" {...register('password')} className="w-full bg-input border border-border rounded-lg px-3 py-2 text-sm" placeholder="Leave blank to keep or remove password" />
                </div>

                <div className="p-4 rounded-xl border border-border bg-secondary/20">
                  <div className="flex items-center gap-2 mb-3">
                    <Calendar size={18} className="text-primary" />
                    <h4 className="font-medium">Expiry Controls</h4>
                  </div>
                  <div className="space-y-2">
                    <input type="datetime-local" {...register('expiry')} className="w-full bg-input border border-border rounded-lg px-3 py-2 text-sm text-foreground" />
                    <input type="number" min="0" {...register('maxClicks')} className="w-full bg-input border border-border rounded-lg px-3 py-2 text-sm" placeholder="Expire after X clicks" />
                  </div>
                </div>
              </div>

              <div className="p-4 rounded-xl border border-border bg-secondary/20">
                <div className="flex items-center gap-2 mb-3">
                  <Globe size={18} className="text-primary" />
                  <h4 className="font-medium">Geo Targeting</h4>
                </div>
                {geoFields.map((field, index) => (
                  <div key={field.id} className="flex gap-2 mb-2">
                    <select {...register(`geoTargeting.${index}.country`)} className="w-64 bg-input border border-border rounded-lg px-3 py-2 text-sm">
                      <option value="">Select country</option>
                      {COUNTRY_OPTIONS.map((country) => (
                        <option key={country.code} value={country.code}>
                          {country.flag} {country.name} ({country.code})
                        </option>
                      ))}
                    </select>
                    <input {...register(`geoTargeting.${index}.url`)} placeholder="Redirect URL" className="flex-1 bg-input border border-border rounded-lg px-3 py-2 text-sm" />
                    <button type="button" onClick={() => removeGeo(index)} className="p-2 text-muted-foreground hover:text-destructive">
                      <X size={16} />
                    </button>
                  </div>
                ))}
                <button type="button" onClick={() => appendGeo({ country: '', url: '' })} className="text-xs text-primary font-medium hover:underline mt-1">
                  + Add Geo Rule
                </button>
              </div>

              <div className="p-4 rounded-xl border border-border bg-secondary/20">
                <div className="flex items-center gap-2 mb-3">
                  <Smartphone size={18} className="text-primary" />
                  <h4 className="font-medium">Device Targeting</h4>
                </div>
                <div className="space-y-2">
                  <input {...register('deviceTargeting.mobile')} placeholder="Mobile URL Redirect" className="w-full bg-input border border-border rounded-lg px-3 py-2 text-sm" />
                  <input {...register('deviceTargeting.desktop')} placeholder="Desktop URL Redirect" className="w-full bg-input border border-border rounded-lg px-3 py-2 text-sm" />
                  <input {...register('deviceTargeting.tablet')} placeholder="Tablet URL Redirect" className="w-full bg-input border border-border rounded-lg px-3 py-2 text-sm" />
                </div>
              </div>

              <div className="p-4 rounded-xl border border-border bg-secondary/20 space-y-4">
                <div className="flex items-center gap-2">
                  <Sparkles size={18} className="text-primary" />
                  <h4 className="font-medium">Smart Rules</h4>
                </div>
                {ruleFields.map((field, index) => (
                  <div key={field.id} className="rounded-xl border border-border bg-card/50 p-4 space-y-3">
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                      <select {...register(`smartRules.${index}.type`)} className="bg-input border border-border rounded-lg px-3 py-2 text-sm">
                        <option value="country">Country</option>
                        <option value="device">Device</option>
                        <option value="time">Time</option>
                      </select>
                      <input type="number" {...register(`smartRules.${index}.priority`)} className="bg-input border border-border rounded-lg px-3 py-2 text-sm" placeholder="Priority" />
                      <input {...register(`smartRules.${index}.destinationUrl`)} className="bg-input border border-border rounded-lg px-3 py-2 text-sm" placeholder="Destination URL" />
                    </div>
                    <input {...register(`smartRules.${index}.conditions.countries`)} className="w-full bg-input border border-border rounded-lg px-3 py-2 text-sm" placeholder="Country codes, comma separated" />

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div className="grid grid-cols-2 gap-2">
                        <label className="flex items-center gap-2 text-sm text-muted-foreground rounded-lg border border-border px-3 py-2">
                          <input type="checkbox" value="mobile" {...register(`smartRules.${index}.conditions.devices`)} />
                          Mobile
                        </label>
                        <label className="flex items-center gap-2 text-sm text-muted-foreground rounded-lg border border-border px-3 py-2">
                          <input type="checkbox" value="desktop" {...register(`smartRules.${index}.conditions.devices`)} />
                          Desktop
                        </label>
                        <label className="flex items-center gap-2 text-sm text-muted-foreground rounded-lg border border-border px-3 py-2">
                          <input type="checkbox" value="tablet" {...register(`smartRules.${index}.conditions.devices`)} />
                          Tablet
                        </label>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <input type="date" {...register(`smartRules.${index}.conditions.startDate`)} className="bg-input border border-border rounded-lg px-3 py-2 text-sm" />
                        <input type="date" {...register(`smartRules.${index}.conditions.endDate`)} className="bg-input border border-border rounded-lg px-3 py-2 text-sm" />
                        <input type="number" min="0" max="23" {...register(`smartRules.${index}.conditions.startHour`)} className="bg-input border border-border rounded-lg px-3 py-2 text-sm" placeholder="Start hour" />
                        <input type="number" min="0" max="23" {...register(`smartRules.${index}.conditions.endHour`)} className="bg-input border border-border rounded-lg px-3 py-2 text-sm" placeholder="End hour" />
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {dayOptions.map((day) => (
                        <label key={day.value} className="flex items-center gap-2 text-xs text-muted-foreground rounded-lg border border-border px-3 py-2">
                          <input type="checkbox" value={day.value} {...register(`smartRules.${index}.conditions.daysOfWeek`)} />
                          {day.label}
                        </label>
                      ))}
                    </div>

                    <button type="button" onClick={() => removeRule(index)} className="text-xs text-destructive hover:underline">
                      Remove Rule
                    </button>
                  </div>
                ))}
                <button type="button" onClick={() => appendRule({ type: 'country', priority: ruleFields.length, destinationUrl: '', conditions: { countries: '', devices: [], startDate: '', endDate: '', startHour: 0, endHour: 23, daysOfWeek: [] } })} className="text-sm text-primary font-medium hover:underline">
                  + Add Rule
                </button>
              </div>

              <div className="p-4 rounded-xl border border-border bg-secondary/20">
                <div className="flex items-center gap-2 mb-3">
                  <Shield size={18} className="text-primary" />
                  <h4 className="font-medium">Security</h4>
                </div>
                <p className="text-sm text-muted-foreground">Analytics stay intact on edits, bot clicks are filtered, and expired links stop redirecting.</p>
              </div>
            </div>
          )}

          <div className="pt-4 mt-6 border-t border-border flex justify-end gap-3">
            <button type="button" onClick={onClose} className="px-5 py-2.5 rounded-xl font-medium text-muted-foreground hover:bg-secondary transition-colors">
              Cancel
            </button>
            <button type="submit" disabled={loading} className="bg-primary hover:bg-primary/90 text-primary-foreground px-5 py-2.5 rounded-xl font-medium flex items-center gap-2 shadow-lg shadow-primary/20 transition-all disabled:opacity-70">
              {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : 'Update Link'}
            </button>
          </div>
        </form>
      </motion.div>
    </div>
  );
}
