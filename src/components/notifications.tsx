'use client';

// صندوق الإشعارات المتكامل: جرس بعدّاد غير المقروء، وارد منظم بالقراءة،
// ومؤلف إشعارات للإدارة: معلم محدد / كل المعلمين / كل الموظفين / أولياء الأمور + جدولة تذكير مستقبلي
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, BellRing, Megaphone, Timer } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api-client';
import { fromLocalInput } from '@/lib/dates';
import { useLang } from '@/lib/i18n';
import { hasPermission } from '@/lib/permissions';
import { useAuthStore } from '@/lib/store';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet';

interface NotifItem {
  id: string; title: string; body: string; kind: string; readAt: string | null;
  createdAt: string; senderName: string | null;
}

function timeAgo(iso: string, t: (k: string, vars?: Record<string, string | number>) => string): string {
  const mins = Math.floor((Date.now() - new Date(iso).getTime()) / 60_000);
  if (mins < 1) return t('notif.justNow');
  if (mins < 60) return t('notif.minAgo', { n: mins });
  if (mins < 1440) return t('notif.hourAgo', { n: Math.floor(mins / 60) });
  return t('notif.dayAgo', { n: Math.floor(mins / 1440) });
}

export function NotificationsBell() {
  const { t, dir } = useLang();
  const session = useAuthStore((s) => s.session);
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [compose, setCompose] = useState(false);

  // استطلاع خفيف كل دقيقة: يغذي العدّاد ويشغّل محرك التذكيرات الآلية من جهة الخادم
  const { data } = useQuery({
    queryKey: ['notifs'],
    queryFn: () => api('/api/notifications'),
    refetchInterval: 60_000,
    staleTime: 30_000,
  });
  const inbox = (data ?? {}) as { items?: NotifItem[]; unread?: number; scheduled?: number };
  const items: NotifItem[] = inbox.items ?? [];
  const unread: number = inbox.unread ?? 0;
  const scheduled: number = inbox.scheduled ?? 0;
  // الإرسال للإدارة فقط: من يرى المستخدمين يرى زر التأليف
  const canCompose = Boolean(session && hasPermission(session.permissions, 'users:read'));

  // الجسم كائن لا نصاً: api() يسلسله مرة واحدة — JSON.stringify هنا كانت تُرسل نصاً داخل نص
  // فيرفضه الخادم (422) فلا يُعلَّم شيء مقروءاً ولا يُرسل إشعار
  const markOne = useMutation({
    mutationFn: (id: string) => api('/api/notifications', { method: 'PATCH', body: { id } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['notifs'] }),
    onError: (e: Error) => toast.error(e.message),
  });
  const markAll = useMutation({
    mutationFn: () => api('/api/notifications', { method: 'PATCH', body: { all: true } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['notifs'] }),
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <>
      <Button variant="outline" size="sm" className="relative min-w-10" onClick={() => setOpen(true)} aria-label={unread > 0 ? `${t('notif.inbox')} — ${unread}` : t('notif.inbox')}>
        <Bell className="size-4" aria-hidden />
        {unread > 0 ? (
          <span className="absolute -top-1 -end-1 min-w-4 h-4 rounded-full bg-destructive px-1 text-[11px] font-bold text-white inline-flex items-center justify-center">
            {unread > 9 ? '9+' : unread}
          </span>
        ) : null}
      </Button>

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="right" dir={dir} className="glass-panel w-full sm:w-96 overflow-y-auto flex flex-col">
          <div className="flex items-center justify-between gap-2 px-4 pt-4 pb-2 border-b">
            <SheetTitle className="flex items-center gap-2">
              <BellRing className="size-4 text-brand" aria-hidden />
              {t('notif.inbox')}
              {unread > 0 ? <span className="rounded-full bg-destructive px-2 py-0.5 text-[11px] font-bold text-white">{unread}</span> : null}
            </SheetTitle>
            {canCompose ? (
              <Button size="sm" variant="outline" className="gap-1.5" onClick={() => setCompose(true)}>
                <Megaphone className="size-4" aria-hidden />
                <span className="hidden sm:inline">{t('notif.compose')}</span>
              </Button>
            ) : null}
          </div>

          {scheduled > 0 ? (
            <p className="mx-3 mt-2 flex items-center gap-1.5 rounded-md border border-warn-line bg-warn-soft px-3 py-1.5 text-xs text-warn-ink">
              <Timer className="size-3.5" aria-hidden /> {scheduled} {t('notif.scheduledCount')}
            </p>
          ) : null}

          {items.length === 0 ? (
            <p className="px-4 py-10 text-center text-sm text-muted-foreground">{t('notif.empty')}</p>
          ) : (
            <ul className="flex-1 px-2 py-2 space-y-1">
              {items.map((n) => (
                <li key={n.id}>
                  <button
                    onClick={() => { if (!n.readAt && !markOne.isPending) markOne.mutate(n.id); }}
                    className={`w-full text-start rounded-lg border p-3 transition-colors ${
                      n.readAt ? 'border-transparent hover:bg-muted/60' : 'border-brand/30 bg-brand/5 hover:bg-brand/10'
                    }`}>
                    <div className="flex items-center gap-2 flex-wrap">
                      {!n.readAt ? <span className="size-2 rounded-full bg-brand shrink-0" aria-hidden /> : null}
                      <span className={`text-sm ${n.readAt ? 'font-medium' : 'font-bold'}`}>{n.title}</span>
                      {n.kind !== 'NOTICE' ? (
                        <span className="rounded-full border px-1.5 py-0.5 text-[11px] text-muted-foreground">
                          {n.kind === 'AUTO' ? t('notif.auto') : t('notif.reminder')}
                        </span>
                      ) : null}
                      <span className="ms-auto text-[11px] text-muted-foreground">{timeAgo(n.createdAt, t)}</span>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{n.body}</p>
                    {n.senderName ? <p className="mt-1 text-[11px] text-muted-foreground/80">{n.senderName}</p> : null}
                  </button>
                </li>
              ))}
            </ul>
          )}

          {unread > 0 ? (
            <div className="border-t p-3">
              <Button variant="ghost" size="sm" className="w-full" onClick={() => markAll.mutate()} disabled={markAll.isPending}>
                {t('notif.markAll')}
              </Button>
            </div>
          ) : null}
        </SheetContent>
      </Sheet>

      {canCompose ? <ComposeDialog open={compose} onOpenChange={setCompose} /> : null}
    </>
  );
}

/** مؤلف الإشعارات للإدارة: هدف محدد أو بث واسع + تذكير مجدول مستقبلي */
function ComposeDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const { t, dir } = useLang();
  const qc = useQueryClient();
  const [targetType, setTargetType] = useState<'user' | 'teachers' | 'staff' | 'guardians'>('teachers');
  const [targetUserId, setTargetUserId] = useState('');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [remindAt, setRemindAt] = useState('');

  const teachersQuery = useQuery({
    queryKey: ['compose-teachers'],
    enabled: open && targetType === 'user',
    staleTime: 30_000,
    queryFn: () => api('/api/teachers?page=1&pageSize=100'),
  });
  const teachers: { userId: string; name: string }[] =
    ((teachersQuery.data as { items?: { userId: string | null; name: string }[] } | undefined)?.items ?? [])
      .filter((x): x is { userId: string; name: string } => Boolean(x.userId));

  // قيمة datetime-local بلا منطقة زمنية: تُحوَّل إلى لحظة ISO بتوقيت المتصفح وإلا فُسِّرت بتوقيت الخادم
  const send = useMutation({
    mutationFn: () => api('/api/notifications', {
      method: 'POST',
      body: { title, body, targetType, targetUserId: targetType === 'user' ? targetUserId : undefined, remindAt: remindAt ? fromLocalInput(remindAt) : undefined },
    }),
    onSuccess: (res) => {
      const r = res as { sent: number; scheduled: boolean };
      // الإرسال لا يغيّر صندوق المرسل، لكن الاستطلاع الدوري وحده كان يحدّث «المجدولة» — إبطال فوري هنا
      qc.invalidateQueries({ queryKey: ['notifs'] });
      toast.success(r.scheduled ? t('notif.scheduled') : t('notif.sentTo', { n: r.sent }));
      setTitle(''); setBody(''); setRemindAt(''); setTargetUserId('');
      onOpenChange(false);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const ready = title.trim().length >= 2 && body.trim().length >= 1 && (targetType !== 'user' || Boolean(targetUserId))
    // تذكير في الماضي لا معنى له: الخادم يرفضه برسالة عامة فنمنعه هنا برسالة واضحة
    && (!remindAt || new Date(remindAt).getTime() > Date.now());

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent dir={dir} className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><Megaphone className="size-4 text-brand" aria-hidden />{t('notif.compose')}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <label className="block space-y-1.5">
            <span className="text-sm font-medium">{t('notif.to')}</span>
            <select value={targetType} onChange={(e) => setTargetType(e.target.value as typeof targetType)}
              className="h-10 w-full rounded-md border bg-transparent px-3 text-sm">
              <option value="teachers">{t('notif.targetTeachers')}</option>
              <option value="user">{t('notif.targetUser')}</option>
              <option value="staff">{t('notif.targetStaff')}</option>
              <option value="guardians">{t('notif.targetGuardians')}</option>
            </select>
          </label>
          {targetType === 'user' ? (
            <select value={targetUserId} onChange={(e) => setTargetUserId(e.target.value)}
              className="h-10 w-full rounded-md border bg-transparent px-3 text-sm" aria-label={t('notif.pickUser')}>
              <option value="">{t('notif.pickUser')}</option>
              {teachers.map((x) => <option key={x.userId} value={x.userId}>{x.name}</option>)}
            </select>
          ) : null}
          <label className="block space-y-1.5">
            <span className="text-sm font-medium">{t('notif.title')}</span>
            <Input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} />
          </label>
          <label className="block space-y-1.5">
            <span className="text-sm font-medium">{t('notif.body')}</span>
            <textarea value={body} onChange={(e) => setBody(e.target.value)} rows={4} maxLength={2000}
              className="min-h-20 w-full rounded-md border bg-transparent px-3 py-2 text-sm" />
          </label>
          <label className="block space-y-1.5">
            <span className="text-sm font-medium">{t('notif.schedule')}</span>
            <Input type="datetime-local" value={remindAt} onChange={(e) => setRemindAt(e.target.value)} />
          </label>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>{t('palette.close', )}</Button>
          <Button onClick={() => send.mutate()} disabled={!ready || send.isPending}>
            {send.isPending ? '…' : t('notif.send')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
