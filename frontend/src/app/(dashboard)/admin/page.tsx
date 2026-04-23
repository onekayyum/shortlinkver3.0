"use client";
import { useEffect, useMemo, useState } from 'react';
import api from '@/lib/api';
import { motion } from 'framer-motion';
import { Users, Link2, ShieldAlert, Mail, Activity, Trash2, Ban, BarChart3, Power, RefreshCcw } from 'lucide-react';
import { toast } from 'react-hot-toast';
import { useAuthStore } from '@/lib/store';
import { useRouter } from 'next/navigation';
import { Area, AreaChart, Bar, BarChart, Cell, Pie, PieChart, ResponsiveContainer, Tooltip as RechartsTooltip, XAxis, YAxis } from 'recharts';
import { getShortUrl } from '@/lib/url';

const COLORS = ['#3b82f6', '#22c55e', '#f97316', '#a855f7', '#14b8a6', '#facc15'];

export default function AdminPanel() {
  const { user } = useAuthStore();
  const router = useRouter();
  const [stats, setStats] = useState<any>(null);
  const [users, setUsers] = useState<any[]>([]);
  const [links, setLinks] = useState<any[]>([]);
  const [settings, setSettings] = useState<any>(null);
  const [logs, setLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [linkSortBy, setLinkSortBy] = useState<'newest' | 'clicks'>('newest');

  const fetchAdminData = async (nextSortBy = linkSortBy) => {
    try {
      const [statsRes, usersRes, settingsRes, linksRes, logsRes] = await Promise.all([
        api.get('/admin/stats'),
        api.get('/admin/users'),
        api.get('/admin/settings'),
        api.get(`/admin/links?sortBy=${nextSortBy}&order=desc`),
        api.get('/admin/logs')
      ]);
      setStats(statsRes.data);
      setUsers(usersRes.data.users || []);
      setSettings(settingsRes.data.settings);
      setLinks(linksRes.data.links || []);
      setLogs(logsRes.data.logs || []);
    } catch (err) {
      toast.error('Failed to load admin data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user && user.role !== 'admin') {
      router.push('/dashboard');
      return;
    }
    if (user) fetchAdminData();
  }, [user, router]);

  useEffect(() => {
    if (!user) return;
    fetchAdminData(linkSortBy);
  }, [linkSortBy]);

  const toggleBan = async (userId: string, currentStatus: string) => {
    try {
      const endpoint = currentStatus === 'banned' ? `/admin/users/${userId}/unban` : `/admin/users/${userId}/ban`;
      await api.post(endpoint);
      await fetchAdminData();
      toast.success(`User ${currentStatus === 'banned' ? 'unbanned' : 'banned'} successfully`);
    } catch (err) {
      toast.error('Action failed');
    }
  };

  const deleteUser = async (userId: string) => {
    if (!confirm('Are you sure you want to delete this user and all their links?')) return;
    try {
      await api.delete(`/admin/users/${userId}`);
      await fetchAdminData();
      toast.success('User deleted');
    } catch (err) {
      toast.error('Failed to delete user');
    }
  };

  const updateSettings = async () => {
    try {
      await api.put('/admin/settings', settings);
      await fetchAdminData();
      toast.success('Settings updated successfully');
    } catch (err) {
      toast.error('Failed to update settings');
    }
  };

  const toggleLink = async (linkId: string, currentStatus: string) => {
    try {
      const endpoint = currentStatus === 'disabled' ? `/admin/links/${linkId}/enable` : `/admin/links/${linkId}/disable`;
      await api.post(endpoint);
      await fetchAdminData(linkSortBy);
      toast.success(currentStatus === 'disabled' ? 'Link enabled' : 'Link disabled');
    } catch (err) {
      toast.error('Failed to update link');
    }
  };

  const deleteLink = async (linkId: string) => {
    if (!confirm('Delete this link permanently?')) return;
    try {
      await api.delete(`/admin/links/${linkId}`);
      await fetchAdminData(linkSortBy);
      toast.success('Link deleted');
    } catch (err) {
      toast.error('Failed to delete link');
    }
  };

  const topLinks = useMemo(() => stats?.topLinks || [], [stats]);
  const topUsers = useMemo(() => stats?.topUsers || [], [stats]);

  if (loading) {
    return <div className="flex h-full items-center justify-center"><div className="w-8 h-8 border-4 border-primary border-t-transparent rounded-full animate-spin"></div></div>;
  }

  const statCards = [
    { title: 'Total Users', value: stats?.totalUsers || 0, icon: Users, color: 'text-blue-500', bg: 'bg-blue-500/10' },
    { title: 'Total Links', value: stats?.totalLinks || 0, icon: Link2, color: 'text-purple-500', bg: 'bg-purple-500/10' },
    { title: 'Total Clicks', value: stats?.totalClicks || 0, icon: Activity, color: 'text-green-500', bg: 'bg-green-500/10' },
  ];

  return (
    <div className="space-y-8 pb-10">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-foreground">Admin Control Center</h1>
          <p className="text-muted-foreground mt-1">System-wide analytics, user controls, link moderation, and platform settings.</p>
        </div>
        <button onClick={() => fetchAdminData(linkSortBy)} className="bg-secondary hover:bg-secondary/80 px-4 py-2 rounded-xl text-sm font-medium flex items-center gap-2">
          <RefreshCcw size={14} /> Refresh
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {statCards.map((stat, index) => (
          <motion.div key={index} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="bg-card border border-border p-6 rounded-2xl flex items-center gap-4">
            <div className={`w-14 h-14 rounded-2xl flex items-center justify-center ${stat.bg} ${stat.color}`}>
              <stat.icon size={28} />
            </div>
            <div>
              <p className="text-muted-foreground text-sm font-medium">{stat.title}</p>
              <h3 className="text-3xl font-bold mt-1">{stat.value}</h3>
            </div>
          </motion.div>
        ))}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="bg-card border border-border rounded-2xl p-6 xl:col-span-2">
          <div className="flex items-center gap-2 mb-4">
            <BarChart3 className="text-primary" size={18} />
            <h3 className="text-lg font-bold">Growth Trend (30 days)</h3>
          </div>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={stats?.growthTrends || []} margin={{ top: 10, right: 12, left: -24, bottom: 0 }}>
                <defs>
                  <linearGradient id="adminGrowth" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <XAxis dataKey="name" stroke="#52525b" fontSize={12} tickLine={false} axisLine={false} />
                <YAxis stroke="#52525b" fontSize={12} tickLine={false} axisLine={false} />
                <RechartsTooltip />
                <Area type="monotone" dataKey="clicks" stroke="#3b82f6" strokeWidth={2} fill="url(#adminGrowth)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-card border border-border rounded-2xl p-6">
          <h3 className="text-lg font-bold mb-4">Traffic Sources</h3>
          <div className="space-y-2 max-h-72 overflow-auto pr-1">
            {(stats?.trafficSources || []).map((source: any) => (
              <div key={source.name} className="rounded-xl bg-secondary/20 px-4 py-3 flex justify-between text-sm">
                <span>{source.name}</span>
                <span className="text-muted-foreground">{source.value}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <div className="bg-card border border-border rounded-2xl p-6">
          <h3 className="text-lg font-bold mb-4">Device Distribution</h3>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={stats?.deviceDistribution || []} dataKey="value" nameKey="name" outerRadius={90}>
                  {(stats?.deviceDistribution || []).map((_: any, index: number) => (
                    <Cell key={index} fill={COLORS[index % COLORS.length]} />
                  ))}
                </Pie>
                <RechartsTooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
        <div className="bg-card border border-border rounded-2xl p-6">
          <h3 className="text-lg font-bold mb-4">Country Distribution</h3>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={(stats?.countryDistribution || []).slice(0, 12)}>
                <XAxis dataKey="name" hide />
                <YAxis />
                <RechartsTooltip />
                <Bar dataKey="value" fill="#22c55e" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <div className="bg-card border border-border rounded-2xl p-6">
          <h3 className="text-lg font-bold mb-4">Top Performing Links</h3>
          <div className="space-y-2 max-h-72 overflow-auto pr-1">
            {topLinks.map((item: any) => (
              <div key={item.id} className="rounded-xl bg-secondary/20 px-4 py-3 text-sm">
                <div className="font-medium truncate">{getShortUrl(item)}</div>
                <div className="text-muted-foreground mt-1">{item.clicks || 0} clicks</div>
              </div>
            ))}
          </div>
        </div>
        <div className="bg-card border border-border rounded-2xl p-6">
          <h3 className="text-lg font-bold mb-4">Top Users</h3>
          <div className="space-y-2 max-h-72 overflow-auto pr-1">
            {topUsers.map((item: any) => (
              <div key={item.id} className="rounded-xl bg-secondary/20 px-4 py-3 text-sm flex justify-between">
                <div>
                  <div className="font-medium">{item.username}</div>
                  <div className="text-muted-foreground">{item.linksCreated} links</div>
                </div>
                <div className="text-muted-foreground">{item.totalClicksGenerated} clicks</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="bg-card border border-border rounded-2xl overflow-hidden">
        <div className="p-6 border-b border-border flex items-center gap-2">
          <ShieldAlert className="text-primary" />
          <h3 className="text-lg font-bold">User Management</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-secondary/30 text-muted-foreground text-sm">
                <th className="p-4 font-medium">Username</th>
                <th className="p-4 font-medium">Role</th>
                <th className="p-4 font-medium">Status</th>
                <th className="p-4 font-medium">Links</th>
                <th className="p-4 font-medium">Clicks</th>
                <th className="p-4 font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {users.map((u) => (
                <tr key={u.id} className="hover:bg-secondary/10 transition-colors">
                  <td className="p-4 font-medium">{u.username}</td>
                  <td className="p-4">{u.role}</td>
                  <td className="p-4">
                    <span className={`px-2.5 py-1 text-xs font-medium rounded-full ${u.status === 'banned' ? 'bg-destructive/20 text-destructive' : 'bg-green-500/10 text-green-500'}`}>
                      {u.status}
                    </span>
                  </td>
                  <td className="p-4">{u.linksCreated || 0}</td>
                  <td className="p-4">{u.totalClicksGenerated || 0}</td>
                  <td className="p-4">
                    {u.role !== 'admin' && (
                      <div className="flex items-center gap-2">
                        <button onClick={() => toggleBan(u.id, u.status)} className="p-2 hover:bg-secondary rounded-lg text-muted-foreground hover:text-foreground" title={u.status === 'banned' ? 'Unban' : 'Ban'}>
                          <Ban size={16} />
                        </button>
                        <button onClick={() => deleteUser(u.id)} className="p-2 hover:bg-destructive/20 rounded-lg text-destructive" title="Delete User">
                          <Trash2 size={16} />
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="bg-card border border-border rounded-2xl overflow-hidden">
        <div className="p-6 border-b border-border flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Link2 className="text-primary" />
            <h3 className="text-lg font-bold">Global Link Management</h3>
          </div>
          <select value={linkSortBy} onChange={(e) => setLinkSortBy(e.target.value as 'newest' | 'clicks')} className="bg-input border border-border rounded-lg px-3 py-2 text-sm">
            <option value="newest">Sort by newest</option>
            <option value="clicks">Sort by clicks</option>
          </select>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-secondary/30 text-muted-foreground text-sm">
                <th className="p-4 font-medium">Short URL</th>
                <th className="p-4 font-medium">Owner</th>
                <th className="p-4 font-medium">Clicks</th>
                <th className="p-4 font-medium">Status</th>
                <th className="p-4 font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {links.map((link) => (
                <tr key={link.id} className="hover:bg-secondary/10 transition-colors">
                  <td className="p-4 text-primary max-w-[360px] truncate">{getShortUrl(link)}</td>
                  <td className="p-4">{link.userId}</td>
                  <td className="p-4">{link.clicks || 0}</td>
                  <td className="p-4">{link.status || 'active'}</td>
                  <td className="p-4">
                    <div className="flex items-center gap-2">
                      <button onClick={() => toggleLink(link.id, link.status || 'active')} className="p-2 hover:bg-secondary rounded-lg text-muted-foreground hover:text-foreground" title="Toggle status">
                        <Power size={16} />
                      </button>
                      <button onClick={() => deleteLink(link.id)} className="p-2 hover:bg-destructive/20 rounded-lg text-destructive" title="Delete link">
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <div className="bg-card border border-border rounded-2xl overflow-hidden h-fit">
          <div className="p-6 border-b border-border flex items-center gap-2">
            <Mail className="text-primary" />
            <h3 className="text-lg font-bold">System Controls</h3>
          </div>
          <div className="p-6 space-y-4">
            <div className="flex items-center justify-between">
              <label className="text-sm font-medium">Enable SMTP</label>
              <input
                type="checkbox"
                checked={settings?.smtp?.enabled || false}
                onChange={(e) => setSettings({ ...settings, smtp: { ...settings.smtp, enabled: e.target.checked } })}
                className="w-5 h-5 rounded accent-primary"
              />
            </div>
            {settings?.smtp?.enabled && (
              <>
                <input type="text" value={settings.smtp.host || ''} onChange={(e) => setSettings({ ...settings, smtp: { ...settings.smtp, host: e.target.value } })} placeholder="SMTP host" className="w-full bg-input border border-border rounded-lg px-3 py-2 text-sm" />
                <input type="number" value={settings.smtp.port || 587} onChange={(e) => setSettings({ ...settings, smtp: { ...settings.smtp, port: Number(e.target.value) } })} placeholder="SMTP port" className="w-full bg-input border border-border rounded-lg px-3 py-2 text-sm" />
                <input type="text" value={settings.smtp.email || ''} onChange={(e) => setSettings({ ...settings, smtp: { ...settings.smtp, email: e.target.value } })} placeholder="SMTP email" className="w-full bg-input border border-border rounded-lg px-3 py-2 text-sm" />
                <input type="password" value={settings.smtp.password || ''} onChange={(e) => setSettings({ ...settings, smtp: { ...settings.smtp, password: e.target.value } })} placeholder="SMTP password" className="w-full bg-input border border-border rounded-lg px-3 py-2 text-sm" />
              </>
            )}
            <textarea
              value={(settings?.domainBlacklist || []).join('\n')}
              onChange={(e) => setSettings({ ...settings, domainBlacklist: e.target.value.split('\n').map((line: string) => line.trim()).filter(Boolean) })}
              placeholder="Domain blacklist (one domain per line)"
              className="w-full min-h-24 bg-input border border-border rounded-lg px-3 py-2 text-sm"
            />
            <div className="grid grid-cols-2 gap-3">
              <input type="number" value={settings?.rateLimits?.generalPer15Min || 100} onChange={(e) => setSettings({ ...settings, rateLimits: { ...settings.rateLimits, generalPer15Min: Number(e.target.value) } })} placeholder="General rate limit" className="w-full bg-input border border-border rounded-lg px-3 py-2 text-sm" />
              <input type="number" value={settings?.rateLimits?.authPer15Min || 10} onChange={(e) => setSettings({ ...settings, rateLimits: { ...settings.rateLimits, authPer15Min: Number(e.target.value) } })} placeholder="Auth rate limit" className="w-full bg-input border border-border rounded-lg px-3 py-2 text-sm" />
            </div>
            <div className="grid grid-cols-2 gap-2">
              {Object.entries(settings?.features || {}).map(([name, enabled]) => (
                <label key={name} className="flex items-center gap-2 text-sm rounded-lg border border-border px-3 py-2">
                  <input
                    type="checkbox"
                    checked={!!enabled}
                    onChange={(e) => setSettings({ ...settings, features: { ...settings.features, [name]: e.target.checked } })}
                  />
                  {name}
                </label>
              ))}
            </div>
            <button
              onClick={updateSettings}
              className="w-full bg-primary hover:bg-primary/90 text-primary-foreground font-semibold py-2.5 rounded-xl transition-all mt-2"
            >
              Save Settings
            </button>
          </div>
        </div>

        <div className="bg-card border border-border rounded-2xl overflow-hidden">
          <div className="p-6 border-b border-border flex items-center gap-2">
            <Activity className="text-primary" />
            <h3 className="text-lg font-bold">System Logs</h3>
          </div>
          <div className="max-h-[460px] overflow-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-secondary/30 text-muted-foreground text-sm">
                  <th className="p-4 font-medium">Time</th>
                  <th className="p-4 font-medium">Type</th>
                  <th className="p-4 font-medium">Message</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {logs.map((entry) => (
                  <tr key={entry.id} className="hover:bg-secondary/10 transition-colors">
                    <td className="p-4 text-sm text-muted-foreground whitespace-nowrap">{new Date(entry.timestamp).toLocaleString()}</td>
                    <td className="p-4 text-sm">{entry.type}</td>
                    <td className="p-4 text-sm">{entry.message}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
