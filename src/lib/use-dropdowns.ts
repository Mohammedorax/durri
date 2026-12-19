'use client';

// قوائم منسدلة مقيّدة بالنطاق (مجمعات، مساجد، حلقات، مستويات)
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api-client';

export interface Dropdowns {
  complexes: { id: string; name: string; code: string }[];
  mosques: { id: string; name: string; complexId: string; complex: { name: string } }[];
  levels: { id: string; name: string; complexId: string | null }[];
  halaqat: { id: string; name: string; mosqueId: string; capacity: number | null; teacherId: string | null }[];
}

export function useDropdowns() {
  const { data, isLoading, error, refetch } = useQuery<Dropdowns>({
    queryKey: ['dropdowns'],
    queryFn: () => api('/api/dropdowns'),
    staleTime: 60_000,
  });
  return { dropdowns: data, loading: isLoading, error, reload: refetch };
}
