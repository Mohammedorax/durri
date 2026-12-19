'use client';
import { tr } from '@/lib/i18n';

// منتقي طالب بالبحث الخادمي: ينهي القوائم المنسدلة ذات المئة خيار الثابتة
// (pageSize=100 كانت تقص الطلاب بعد المئة وتُبطئ الشاشة) — بحث من حرف واحد، ولوحة منفولة تتجاوز قصّ الحوار
import { useEffect, useId, useState, type KeyboardEvent, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ChevronDown, Search, X } from 'lucide-react';
import { api } from '@/lib/api-client';
import { useDebounced } from '@/lib/hooks';
import { ColorDot } from '@/components/shared';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Popover, PopoverAnchor, PopoverContent } from '@/components/ui/popover';

export interface StudentOption {
  id: string;
  name: string;
  studentCode: string;
  halaqahName: string | null;
  halaqahColor?: string | null;
}

const PAGE = 20;

export function StudentPicker({
  id, label, value, onChange, placeholder, disabled, required, halaqahId, mosqueId, excludeIds,
}: {
  id: string;
  label?: ReactNode;
  value: string;
  onChange: (id: string, student?: StudentOption) => void;
  placeholder?: string;
  disabled?: boolean;
  required?: boolean;
  /** تضييق النتائج على حلقة أو مسجد محدد */
  halaqahId?: string | null;
  mosqueId?: string | null;
  /** طلاب مخفون من النتائج (المختارون سابقاً) */
  excludeIds?: readonly string[];
}) {
  const autoId = useId();
  const inputId = id || `student-picker-${autoId}`;
  const listId = `${inputId}-list`;
  const [text, setText] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  // خريطة الطلاب الذين مروّوا بالمنتقي: تسمية المختار بلا جلب إضافي
  const [known, setKnown] = useState<Record<string, StudentOption>>({});
  const debounced = useDebounced(text.trim(), 250);

  // تسمية الطالب المختار من الخارج (تعديل سجل موجود): تُجلب مرة من تفاصيله
  const detail = useQuery({
    queryKey: ['student-detail', value || null],
    queryFn: () => api<StudentOption>(`/api/students/${value}`),
    enabled: !!value && !known[value],
    staleTime: 5 * 60_000,
  });
  const results = useQuery({
    queryKey: ['students-options', debounced, halaqahId ?? null, mosqueId ?? null],
    queryFn: () => api<{ items: StudentOption[] }>(
      `/api/students?q=${encodeURIComponent(debounced)}&page=1&pageSize=${PAGE}` +
      (halaqahId ? `&halaqahId=${halaqahId}` : '') + (mosqueId ? `&mosqueId=${mosqueId}` : ''),
    ),
    enabled: open && !disabled && debounced.length >= 1,
    staleTime: 30_000,
  });
  const items = (results.data?.items ?? []).filter((s) => s.id !== value && !excludeIds?.includes(s.id));

  // تصحيح الحالة أثناء الرسم عند تغيّر مصدرها (نمط React الموصى به بدل أثر يضبط الحالة):
  // نتائج جديدة تُحفظ في الخريطة فقط عند وجود مجهول، وكل بحث جديد يعيد المؤشر إلى النتيجة الأولى
  const [mergedData, setMergedData] = useState(results.data);
  if (mergedData !== results.data) {
    setMergedData(results.data);
    const list = results.data?.items ?? [];
    setKnown((k) => {
      let changed = false;
      const next = { ...k };
      for (const s of list) if (!next[s.id]) { next[s.id] = s; changed = true; }
      return changed ? next : k;
    });
  }
  const [seenQuery, setSeenQuery] = useState(debounced);
  if (seenQuery !== debounced) { setSeenQuery(debounced); setActive(0); }

  const selected = value ? known[value] ?? (detail.data as StudentOption | undefined) ?? null : null;

  const pick = (s: StudentOption) => {
    setKnown((k) => ({ ...k, [s.id]: s }));
    setText('');
    setOpen(false);
    onChange(s.id, s);
  };
  const clear = () => { setText(''); setOpen(false); onChange(''); };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') { setOpen(false); return; }
    if (!open || items.length === 0) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => (a + 1) % items.length); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => (a - 1 + items.length) % items.length); }
    else if (e.key === 'Enter') { e.preventDefault(); pick(items[Math.min(active, items.length - 1)]); }
  };

  return (
    <div className="space-y-1.5">
      {label ? <Label htmlFor={inputId}>{label}</Label> : null}
      <Popover open={open && !disabled} onOpenChange={setOpen}>
        <PopoverAnchor asChild>
          <div className="relative">
            <Search className="pointer-events-none absolute inset-y-0 start-3 size-4 text-muted-foreground opacity-50" aria-hidden />
            <Input
              id={inputId}
              role="combobox"
              aria-expanded={open}
              aria-controls={listId}
              aria-autocomplete="list"
              autoComplete="off"
              value={text || selected?.name || ''}
              disabled={disabled}
              required={required}
              placeholder={placeholder ?? tr('ابحث بالاسم أو الرقم…')}
              className="ps-9 pe-10"
              onFocus={(e) => { setOpen(true); if (selected && !text) e.currentTarget.select(); }}
              onChange={(e) => {
                const v = e.target.value;
                setText(v);
                setOpen(true);
                // حقل فارغ = لا اختيار (كقائمة «—»): يُلغى الاختيار السابق فوراً
                if (!v && value) onChange('');
              }}
              onKeyDown={onKeyDown}
            />
            {selected && !disabled ? (
              <button
                type="button"
                aria-label={tr("إزالة الاختيار: {v0}", { v0: selected.name })}
                onClick={clear}
                className="absolute inset-y-0 end-0 flex w-10 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <X className="size-4" aria-hidden />
              </button>
            ) : (
              <ChevronDown className="pointer-events-none absolute inset-y-0 end-3 my-auto size-4 text-muted-foreground opacity-50" aria-hidden />
            )}
          </div>
        </PopoverAnchor>
        <PopoverContent
          align="start"
          onOpenAutoFocus={(e) => e.preventDefault()}
          className="w-80 p-0"
        >
          {debounced.length < 1 ? (
            <p className="px-3 py-6 text-center text-sm text-muted-foreground">{tr("اكتب حرفاً واحداً على الأقل للبحث")}</p>
          ) : results.isFetching && items.length === 0 ? (
            <p className="px-3 py-6 text-center text-sm text-muted-foreground">{tr("جارٍ البحث…")}</p>
          ) : items.length === 0 ? (
            <p className="px-3 py-6 text-center text-sm text-muted-foreground">{tr("لا نتائج مطابقة")}</p>
          ) : (
            <ul id={listId} role="listbox" aria-label={tr("نتائج الطلاب")} className="max-h-64 overflow-y-auto p-1">
              {items.map((s, i) => (
                <li
                  key={s.id}
                  role="option"
                  aria-selected={i === active}
                  onMouseEnter={() => setActive(i)}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => pick(s)}
                  className={`flex cursor-pointer items-center gap-2 rounded-md px-3 py-2 text-sm ${
                    i === active ? 'bg-brand/10 text-brand-strong' : 'hover:bg-muted'
                  }`}
                >
                  <span className="truncate font-medium">{s.name}</span>
                  <span dir="ltr" className="ms-auto font-mono text-xs text-muted-foreground">{s.studentCode}</span>
                  {s.halaqahName ? <span className="inline-flex items-center gap-1 text-xs text-muted-foreground"><ColorDot color={s.halaqahColor} />{s.halaqahName}</span> : null}
                </li>
              ))}
            </ul>
          )}
        </PopoverContent>
      </Popover>
    </div>
  );
}
